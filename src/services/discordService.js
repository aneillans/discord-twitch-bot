const { Client, GatewayIntentBits } = require('discord.js');
const logger = require('../utils/logger');
const { config } = require('../config');

class DiscordService {
    constructor() {
        this.client = new Client({
            intents: [
                GatewayIntentBits.Guilds,
                GatewayIntentBits.GuildScheduledEvents
            ]
        });
        
        this.guilds = new Map(); // guildId -> guild object
        this.setupEventHandlers();
    }

    setupEventHandlers() {
        this.client.once('ready', () => {
            logger.info(`Discord bot logged in as ${this.client.user.tag}`);
            this.initializeGuilds();
        });

        this.client.on('error', (error) => {
            logger.error('Discord client error:', error);
        });

        this.client.on('warn', (warning) => {
            logger.warn('Discord client warning:', warning);
        });
    }

    async initializeGuilds() {
        for (const pair of config.guildChannelPairs) {
            const guild = this.client.guilds.cache.get(pair.guildId);
            if (!guild) {
                logger.error(`Guild with ID ${pair.guildId} not found for channel ${pair.channelName}`);
                continue;
            }
            
            this.guilds.set(pair.guildId, guild);
            logger.info(`Connected to guild: ${guild.name} (${pair.guildId}) for Twitch channel: ${pair.channelName}`);
        }
        
        if (this.guilds.size === 0) {
            throw new Error('No valid guilds found. Please check your guild IDs and bot permissions.');
        }
    }

    async login() {
        try {
            await this.client.login(config.discord.token);
            logger.info('Discord bot logged in successfully');
        } catch (error) {
            logger.error('Failed to login to Discord:', error);
            throw error;
        }
    }

    async getScheduledEvents(guildId) {
        try {
            const guild = this.guilds.get(guildId);
            if (!guild) {
                throw new Error(`Guild ${guildId} not available`);
            }
            
            const events = await guild.scheduledEvents.fetch();
            return events;
        } catch (error) {
            logger.error(`Failed to fetch scheduled events for guild ${guildId}:`, error);
            throw error;
        }
    }

    // Get only bot-created events (events with our bot signature)
    async getBotCreatedEvents(guildId) {
        try {
            const allEvents = await this.getScheduledEvents(guildId);
            const botEvents = new Map();
            
            for (const [eventId, event] of allEvents) {
                if (this.isBotCreatedEvent(event)) {
                    botEvents.set(eventId, event);
                }
            }
            
            logger.info(`Found ${botEvents.size} bot-created events out of ${allEvents.size} total events in guild ${guildId}`);
            return botEvents;
        } catch (error) {
            logger.error(`Failed to get bot-created events for guild ${guildId}:`, error);
            throw error;
        }
    }

    // Check if an event was created by our bot
    isBotCreatedEvent(event) {
        const description = event.description || '';
        // Check for our bot signature: "Twitch ID: " in the description
        return description.includes('Twitch ID: ') || 
               description.includes('📺 Live stream on Twitch!');
    }

    async createScheduledEvent(guildId, eventData) {
        try {
            const guild = this.guilds.get(guildId);
            if (!guild) {
                throw new Error(`Guild ${guildId} not available`);
            }

            const event = await guild.scheduledEvents.create({
                name: eventData.name,
                description: eventData.description || '',
                scheduledStartTime: eventData.scheduledStartTime,
                scheduledEndTime: eventData.scheduledEndTime,
                privacyLevel: 2, // GUILD_ONLY
                entityType: 3, // EXTERNAL
                entityMetadata: {
                    location: eventData.location || 'Twitch Stream'
                }
            });

            logger.info(`Created Discord event in guild ${guild.name}: ${event.name}`);
            return event;
        } catch (error) {
            logger.error(`Failed to create scheduled event in guild ${guildId}:`, error);
            throw error;
        }
    }

    async updateScheduledEvent(guildId, eventId, eventData) {
        try {
            const guild = this.guilds.get(guildId);
            if (!guild) {
                throw new Error(`Guild ${guildId} not available`);
            }

            const event = await guild.scheduledEvents.fetch(eventId);
            
            // Safety check: only update bot-created events
            if (!this.isBotCreatedEvent(event)) {
                logger.warn(`Attempted to update non-bot event ${eventId} in guild ${guildId}. Skipping for safety.`);
                return null;
            }

            const updatedEvent = await event.edit({
                name: eventData.name,
                description: eventData.description || '',
                scheduledStartTime: eventData.scheduledStartTime,
                scheduledEndTime: eventData.scheduledEndTime,
                entityMetadata: {
                    location: eventData.location || 'Twitch Stream'
                }
            });

            logger.info(`Updated Discord event in guild ${guild.name}: ${updatedEvent.name}`);
            return updatedEvent;
        } catch (error) {
            logger.error(`Failed to update scheduled event ${eventId} in guild ${guildId}:`, error);
            throw error;
        }
    }

    async deleteScheduledEvent(guildId, eventId) {
        try {
            const guild = this.guilds.get(guildId);
            if (!guild) {
                throw new Error(`Guild ${guildId} not available`);
            }

            const event = await guild.scheduledEvents.fetch(eventId);
            
            // Safety check: only delete bot-created events
            if (!this.isBotCreatedEvent(event)) {
                logger.warn(`Attempted to delete non-bot event ${eventId} in guild ${guildId}. Skipping for safety.`);
                return false;
            }

            await event.delete();
            logger.info(`Deleted Discord event in guild ${guild.name}: ${event.name}`);
            return true;
        } catch (error) {
            logger.error(`Failed to delete scheduled event ${eventId} in guild ${guildId}:`, error);
            throw error;
        }
    }

    async shutdown() {
        logger.info('Shutting down Discord bot...');
        this.client.destroy();
    }
}

module.exports = DiscordService;