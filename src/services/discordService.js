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
        
        this.guild = null;
        this.setupEventHandlers();
    }

    setupEventHandlers() {
        this.client.once('ready', () => {
            logger.info(`Discord bot logged in as ${this.client.user.tag}`);
            this.guild = this.client.guilds.cache.get(config.discord.guildId);
            if (!this.guild) {
                throw new Error(`Guild with ID ${config.discord.guildId} not found`);
            }
            logger.info(`Connected to guild: ${this.guild.name}`);
        });

        this.client.on('error', (error) => {
            logger.error('Discord client error:', error);
        });

        this.client.on('warn', (warning) => {
            logger.warn('Discord client warning:', warning);
        });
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

    async getScheduledEvents() {
        try {
            if (!this.guild) {
                throw new Error('Guild not available');
            }
            
            const events = await this.guild.scheduledEvents.fetch();
            return events;
        } catch (error) {
            logger.error('Failed to fetch scheduled events:', error);
            throw error;
        }
    }

    async createScheduledEvent(eventData) {
        try {
            if (!this.guild) {
                throw new Error('Guild not available');
            }

            const event = await this.guild.scheduledEvents.create({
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

            logger.info(`Created Discord event: ${event.name}`);
            return event;
        } catch (error) {
            logger.error('Failed to create scheduled event:', error);
            throw error;
        }
    }

    async updateScheduledEvent(eventId, eventData) {
        try {
            if (!this.guild) {
                throw new Error('Guild not available');
            }

            const event = await this.guild.scheduledEvents.fetch(eventId);
            const updatedEvent = await event.edit({
                name: eventData.name,
                description: eventData.description || '',
                scheduledStartTime: eventData.scheduledStartTime,
                scheduledEndTime: eventData.scheduledEndTime,
                entityMetadata: {
                    location: eventData.location || 'Twitch Stream'
                }
            });

            logger.info(`Updated Discord event: ${updatedEvent.name}`);
            return updatedEvent;
        } catch (error) {
            logger.error('Failed to update scheduled event:', error);
            throw error;
        }
    }

    async deleteScheduledEvent(eventId) {
        try {
            if (!this.guild) {
                throw new Error('Guild not available');
            }

            const event = await this.guild.scheduledEvents.fetch(eventId);
            await event.delete();
            logger.info(`Deleted Discord event: ${event.name}`);
        } catch (error) {
            logger.error('Failed to delete scheduled event:', error);
            throw error;
        }
    }

    async shutdown() {
        logger.info('Shutting down Discord bot...');
        this.client.destroy();
    }
}

module.exports = DiscordService;