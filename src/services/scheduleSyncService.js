const logger = require('../utils/logger');
const { config } = require('../config');

class ScheduleSyncService {
    constructor(discordService, twitchService) {
        this.discordService = discordService;
        this.twitchService = twitchService;
        this.eventMapping = new Map(); // Maps Twitch segment IDs to Discord event IDs
    }

    async syncSchedule() {
        try {
            logger.info('Starting schedule sync...');
            
            // Get current data from both services
            const [twitchSchedule, discordEvents] = await Promise.all([
                this.twitchService.getFormattedSchedule(),
                this.discordService.getScheduledEvents()
            ]);

            logger.info(`Found ${twitchSchedule.length} Twitch schedule segments and ${discordEvents.size} Discord events`);

            // Filter out cancelled events and events in the past
            const activeTwitchEvents = twitchSchedule.filter(segment => {
                const now = new Date();
                return !segment.canceledUntil && segment.startTime > now;
            });

            // Build mapping of existing events
            await this.buildEventMapping(discordEvents);

            // Process each Twitch schedule segment
            for (const twitchEvent of activeTwitchEvents) {
                await this.processTwitchEvent(twitchEvent, discordEvents);
            }

            // Remove Discord events that no longer exist in Twitch schedule
            await this.removeObsoleteEvents(activeTwitchEvents, discordEvents);

            logger.info('Schedule sync completed successfully');
        } catch (error) {
            logger.error('Schedule sync failed:', error);
            throw error;
        }
    }

    async buildEventMapping(discordEvents) {
        for (const [eventId, discordEvent] of discordEvents) {
            // Look for Twitch segment ID in the event description
            const description = discordEvent.description || '';
            const twitchIdMatch = description.match(/Twitch ID: (\w+={0,2})/);
            if (twitchIdMatch) {
                const normalizedTwitchId = this.normalizeTwitchId(twitchIdMatch[1]);
                this.eventMapping.set(normalizedTwitchId, eventId);
                logger.info(`Found mapping: Twitch ID ${normalizedTwitchId} -> Discord Event ${eventId}`);
            }
        }
        
        logger.info(`Built ${this.eventMapping.size} event mappings`);
    }

    normalizeTwitchId(id) {
        // Remove trailing = padding and ensure consistent format
        return id.replace(/=+$/, '');
    }

    async processTwitchEvent(twitchEvent, discordEvents) {
        try {
            const normalizedTwitchId = this.normalizeTwitchId(twitchEvent.id);
            let existingEventId = this.eventMapping.get(normalizedTwitchId);

            // If no mapping found by Twitch ID, try to find by title and time (fallback for existing events)
            if (!existingEventId) {
                existingEventId = this.findEventByTitleAndTime(twitchEvent, discordEvents);
                if (existingEventId) {
                    logger.info(`Found existing event by title/time matching: ${twitchEvent.title}`);
                    // Store this mapping for future use
                    this.eventMapping.set(normalizedTwitchId, existingEventId);
                }
            }

            if (existingEventId && discordEvents.has(existingEventId)) {
                // Update existing event
                await this.updateExistingEvent(existingEventId, twitchEvent, discordEvents.get(existingEventId));
            } else {
                // Create new event
                await this.createNewEvent(twitchEvent);
            }
        } catch (error) {
            logger.error(`Failed to process Twitch event ${twitchEvent.id}:`, error);
        }
    }

    findEventByTitleAndTime(twitchEvent, discordEvents) {
        const expectedTitle = this.formatEventTitle(twitchEvent);
        const twitchStartTime = twitchEvent.startTime.getTime();

        for (const [eventId, discordEvent] of discordEvents) {
            // Skip events that already have a Twitch ID mapping
            if (Array.from(this.eventMapping.values()).includes(eventId)) {
                continue;
            }

            const discordStartTime = new Date(discordEvent.scheduledStartTimestamp).getTime();
            const timeDiff = Math.abs(twitchStartTime - discordStartTime);

            // Match if title is similar and start time is within 5 minutes
            if (discordEvent.name === expectedTitle && timeDiff <= 5 * 60 * 1000) {
                return eventId;
            }
        }

        return null;
    }

    async createNewEvent(twitchEvent) {
        try {
            const eventData = this.createEventData(twitchEvent);
            const discordEvent = await this.discordService.createScheduledEvent(eventData);
            
            // Store the mapping with normalized ID
            const normalizedTwitchId = this.normalizeTwitchId(twitchEvent.id);
            this.eventMapping.set(normalizedTwitchId, discordEvent.id);
            
            logger.info(`Created new Discord event for Twitch segment: ${twitchEvent.title}`);
        } catch (error) {
            logger.error(`Failed to create Discord event for ${twitchEvent.title}:`, error);
        }
    }

    async updateExistingEvent(discordEventId, twitchEvent, discordEvent) {
        try {
            const eventData = this.createEventData(twitchEvent);
            
            // Check if update is needed
            if (this.needsUpdate(twitchEvent, discordEvent)) {
                await this.discordService.updateScheduledEvent(discordEventId, eventData);
                logger.info(`Updated Discord event for Twitch segment: ${twitchEvent.title}`);
            }
        } catch (error) {
            logger.error(`Failed to update Discord event ${discordEventId}:`, error);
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

    async removeObsoleteEvents(activeTwitchEvents, discordEvents) {
        // Normalize all active Twitch IDs for comparison
        const activeTwitchIds = new Set(activeTwitchEvents.map(event => this.normalizeTwitchId(event.id)));

        for (const [twitchId, discordEventId] of this.eventMapping) {
            if (!activeTwitchIds.has(twitchId) && discordEvents.has(discordEventId)) {
                try {
                    logger.info(`Removing obsolete event: Twitch stream no longer exists`);
                    await this.discordService.deleteScheduledEvent(discordEventId);
                    this.eventMapping.delete(twitchId);
                    logger.info(`Removed obsolete Discord event: ${discordEvents.get(discordEventId).name}`);
                } catch (error) {
                    logger.error(`Failed to remove Discord event ${discordEventId}:`, error);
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
            location: `https://twitch.tv/${config.twitch.channelName}`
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
        
        description += `\n🔗 **Watch:** https://twitch.tv/${config.twitch.channelName}\n`;
        description += `\n*Twitch ID: ${this.normalizeTwitchId(twitchEvent.id)}*`;
        
        return description;
    }
}

module.exports = ScheduleSyncService;