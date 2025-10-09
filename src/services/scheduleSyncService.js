const logger = require('../utils/logger');
const { config } = require('../config');

class ScheduleSyncService {
    constructor(discordService, twitchService) {
        this.discordService = discordService;
        this.twitchService = twitchService;
        // Separate mapping for each guild-channel pair: guildId-channelName -> Map(twitchId -> discordEventId)
        this.eventMappings = new Map();
    }

    async syncAllSchedules() {
        try {
            logger.info('Starting multi-channel schedule sync...');
            
            // Get all Twitch schedules
            const allSchedules = await this.twitchService.getAllSchedules();
            
            // Process each guild-channel pair independently
            for (const pair of config.guildChannelPairs) {
                try {
                    await this.syncScheduleForPair(pair, allSchedules.get(pair.channelName) || []);
                } catch (error) {
                    logger.error(`Failed to sync schedule for ${pair.name}:`, error);
                    // Continue with other pairs even if one fails
                }
            }
            
            logger.info('Multi-channel schedule sync completed successfully');
        } catch (error) {
            logger.error('Multi-channel schedule sync failed:', error);
            throw error;
        }
    }

    async syncScheduleForPair(pair, twitchSchedule) {
        try {
            logger.info(`Syncing schedule for ${pair.name} (Guild: ${pair.guildId}, Channel: ${pair.channelName})`);
            
            // Get Discord events for this specific guild (bot-created only)
            const discordEvents = await this.discordService.getBotCreatedEvents(pair.guildId);
            
            logger.info(`Found ${twitchSchedule.length} Twitch schedule segments and ${discordEvents.size} bot-created Discord events for ${pair.name}`);

            // Filter out cancelled events and events in the past
            const activeTwitchEvents = twitchSchedule.filter(segment => {
                const now = new Date();
                return !segment.canceledUntil && segment.startTime > now;
            });

            // Build/get mapping for this pair
            const pairKey = `${pair.guildId}-${pair.channelName}`;
            await this.buildEventMappingForPair(pairKey, discordEvents);

            // Process each Twitch schedule segment for this pair
            for (const twitchEvent of activeTwitchEvents) {
                await this.processTwitchEventForPair(pair, twitchEvent, discordEvents);
            }

            // Remove Discord events that no longer exist in Twitch schedule for this pair
            await this.removeObsoleteEventsForPair(pair, activeTwitchEvents, discordEvents);

            logger.info(`Schedule sync completed successfully for ${pair.name}`);
        } catch (error) {
            logger.error(`Schedule sync failed for ${pair.name}:`, error);
            throw error;
        }
    }

    async buildEventMappingForPair(pairKey, discordEvents) {
        if (!this.eventMappings.has(pairKey)) {
            this.eventMappings.set(pairKey, new Map());
        }
        
        const mapping = this.eventMappings.get(pairKey);
        mapping.clear(); // Clear and rebuild each time
        
        for (const [eventId, discordEvent] of discordEvents) {
            // Look for Twitch segment ID in the event description
            const description = discordEvent.description || '';
            const twitchIdMatch = description.match(/Twitch ID: (\w+={0,2})/);
            if (twitchIdMatch) {
                const normalizedTwitchId = this.normalizeTwitchId(twitchIdMatch[1]);
                mapping.set(normalizedTwitchId, eventId);
                logger.info(`Found mapping for ${pairKey}: Twitch ID ${normalizedTwitchId} -> Discord Event ${eventId}`);
            }
        }
        
        logger.info(`Built ${mapping.size} event mappings for ${pairKey}`);
    }

    normalizeTwitchId(id) {
        // Remove trailing = padding and ensure consistent format
        return id.replace(/=+$/, '');
    }

    async processTwitchEventForPair(pair, twitchEvent, discordEvents) {
        try {
            const pairKey = `${pair.guildId}-${pair.channelName}`;
            const mapping = this.eventMappings.get(pairKey);
            const normalizedTwitchId = this.normalizeTwitchId(twitchEvent.id);
            
            let existingEventId = mapping.get(normalizedTwitchId);

            // If no mapping found by Twitch ID, try to find by title and time (fallback for existing events)
            if (!existingEventId) {
                existingEventId = this.findEventByTitleAndTime(twitchEvent, discordEvents);
                if (existingEventId) {
                    logger.info(`Found existing event by title/time matching for ${pair.name}: ${twitchEvent.title}`);
                    // Store this mapping for future use
                    mapping.set(normalizedTwitchId, existingEventId);
                }
            }

            if (existingEventId && discordEvents.has(existingEventId)) {
                // Update existing event
                await this.updateExistingEventForPair(pair, existingEventId, twitchEvent, discordEvents.get(existingEventId));
            } else {
                // Create new event
                await this.createNewEventForPair(pair, twitchEvent);
            }
        } catch (error) {
            logger.error(`Failed to process Twitch event ${twitchEvent.id} for ${pair.name}:`, error);
        }
    }

    findEventByTitleAndTime(twitchEvent, discordEvents) {
        const expectedTitle = this.formatEventTitle(twitchEvent);
        const twitchStartTime = twitchEvent.startTime.getTime();

        for (const [eventId, discordEvent] of discordEvents) {
            const discordStartTime = new Date(discordEvent.scheduledStartTimestamp).getTime();
            const timeDiff = Math.abs(twitchStartTime - discordStartTime);

            // Match if title is similar and start time is within 5 minutes
            if (discordEvent.name === expectedTitle && timeDiff <= 5 * 60 * 1000) {
                return eventId;
            }
        }

        return null;
    }

    async createNewEventForPair(pair, twitchEvent) {
        try {
            const eventData = this.createEventData(twitchEvent);
            const discordEvent = await this.discordService.createScheduledEvent(pair.guildId, eventData);
            
            // Store the mapping with normalized ID
            const pairKey = `${pair.guildId}-${pair.channelName}`;
            const mapping = this.eventMappings.get(pairKey);
            const normalizedTwitchId = this.normalizeTwitchId(twitchEvent.id);
            mapping.set(normalizedTwitchId, discordEvent.id);
            
            logger.info(`Created new Discord event for ${pair.name}: ${twitchEvent.title}`);
        } catch (error) {
            logger.error(`Failed to create Discord event for ${pair.name} - ${twitchEvent.title}:`, error);
        }
    }

    async updateExistingEventForPair(pair, discordEventId, twitchEvent, discordEvent) {
        try {
            const eventData = this.createEventData(twitchEvent);
            
            // Check if update is needed
            if (this.needsUpdate(twitchEvent, discordEvent)) {
                await this.discordService.updateScheduledEvent(pair.guildId, discordEventId, eventData);
                logger.info(`Updated Discord event for ${pair.name}: ${twitchEvent.title}`);
            }
        } catch (error) {
            logger.error(`Failed to update Discord event ${discordEventId} for ${pair.name}:`, error);
        }
    }

    needsUpdate(twitchEvent, discordEvent) {
        // Check if the event details have changed
        const currentStartTime = new Date(discordEvent.scheduledStartTimestamp).getTime();
        const newStartTime = twitchEvent.startTime.getTime();
        
        const currentEndTime = discordEvent.scheduledEndTimestamp ? 
            new Date(discordEvent.scheduledEndTimestamp).getTime() : null;
        const newEndTime = twitchEvent.endTime ? twitchEvent.endTime.getTime() : null;

        return (
            discordEvent.name !== this.formatEventTitle(twitchEvent) ||
            Math.abs(currentStartTime - newStartTime) > 60000 || // Allow 1 minute difference
            (currentEndTime !== newEndTime && Math.abs((currentEndTime || 0) - (newEndTime || 0)) > 60000)
        );
    }

    async removeObsoleteEventsForPair(pair, activeTwitchEvents, discordEvents) {
        // Normalize all active Twitch IDs for comparison
        const activeTwitchIds = new Set(activeTwitchEvents.map(event => this.normalizeTwitchId(event.id)));
        
        const pairKey = `${pair.guildId}-${pair.channelName}`;
        const mapping = this.eventMappings.get(pairKey);

        for (const [twitchId, discordEventId] of mapping) {
            if (!activeTwitchIds.has(twitchId) && discordEvents.has(discordEventId)) {
                try {
                    logger.info(`Removing obsolete event for ${pair.name}: Twitch stream no longer exists`);
                    const deleted = await this.discordService.deleteScheduledEvent(pair.guildId, discordEventId);
                    if (deleted) {
                        mapping.delete(twitchId);
                        logger.info(`Removed obsolete Discord event for ${pair.name}: ${discordEvents.get(discordEventId).name}`);
                    }
                } catch (error) {
                    logger.error(`Failed to remove Discord event ${discordEventId} for ${pair.name}:`, error);
                }
            }
        }
    }

    createEventData(twitchEvent) {
        const endTime = twitchEvent.endTime || new Date(twitchEvent.startTime.getTime() + (2 * 60 * 60 * 1000)); // Default 2 hours

        return {
            name: this.formatEventTitle(twitchEvent),
            description: this.formatEventDescription(twitchEvent),
            scheduledStartTime: twitchEvent.startTime,
            scheduledEndTime: endTime,
            location: `https://twitch.tv/${twitchEvent.channelName}`
        };
    }

    formatEventTitle(twitchEvent) {
        if (twitchEvent.category && twitchEvent.title !== twitchEvent.category) {
            return `🎮 ${twitchEvent.title} - ${twitchEvent.category}`;
        }
        return `🎮 ${twitchEvent.title}`;
    }

    formatEventDescription(twitchEvent) {
        let description = `📺 Live stream on Twitch!\n\n`;
        description += `🎮 **Category:** ${twitchEvent.category}\n`;
        
        if (twitchEvent.isRecurring) {
            description += `🔄 **Recurring Stream**\n`;
        }
        
        description += `\n⏰ **Start Time:** <t:${Math.floor(twitchEvent.startTime.getTime() / 1000)}:F>\n`;
        
        if (twitchEvent.endTime) {
            description += `⏰ **End Time:** <t:${Math.floor(twitchEvent.endTime.getTime() / 1000)}:F>\n`;
        }
        
        description += `\n🔗 **Watch:** https://twitch.tv/${twitchEvent.channelName}\n`;
        description += `\n*Twitch ID: ${this.normalizeTwitchId(twitchEvent.id)}*`;
        
        return description;
    }

    // Legacy method for backward compatibility - now delegates to the new multi-channel sync
    async syncSchedule() {
        return this.syncAllSchedules();
    }
}

module.exports = ScheduleSyncService;