const axios = require('axios');
const logger = require('../utils/logger');
const { config } = require('../config');

class TwitchService {
    constructor() {
        this.accessToken = null;
        this.tokenExpiresAt = null;
        this.userIds = new Map(); // channelName -> userId
    }

    async authenticate() {
        try {
            const response = await axios.post('https://id.twitch.tv/oauth2/token', {
                client_id: config.twitch.clientId,
                client_secret: config.twitch.clientSecret,
                grant_type: 'client_credentials'
            });

            this.accessToken = response.data.access_token;
            this.tokenExpiresAt = Date.now() + (response.data.expires_in * 1000);
            
            logger.info('Twitch authentication successful');
            return this.accessToken;
        } catch (error) {
            logger.error('Twitch authentication failed:', error.response?.data || error.message);
            throw error;
        }
    }

    async ensureValidToken() {
        if (!this.accessToken || Date.now() >= this.tokenExpiresAt - 60000) {
            await this.authenticate();
        }
    }

    async getUserId(channelName) {
        if (this.userIds.has(channelName)) {
            return this.userIds.get(channelName);
        }

        try {
            await this.ensureValidToken();
            
            const response = await axios.get('https://api.twitch.tv/helix/users', {
                params: {
                    login: channelName
                },
                headers: {
                    'Client-ID': config.twitch.clientId,
                    'Authorization': `Bearer ${this.accessToken}`
                }
            });

            if (response.data.data.length === 0) {
                throw new Error(`User not found: ${channelName}`);
            }

            const userId = response.data.data[0].id;
            this.userIds.set(channelName, userId);
            logger.info(`Found Twitch user ID: ${userId} for ${channelName}`);
            return userId;
        } catch (error) {
            logger.error(`Failed to get Twitch user ID for ${channelName}:`, error.response?.data || error.message);
            throw error;
        }
    }

    async getSchedule(channelName) {
        try {
            await this.ensureValidToken();
            const userId = await this.getUserId(channelName);

            const response = await axios.get('https://api.twitch.tv/helix/schedule', {
                params: {
                    broadcaster_id: userId,
                    first: 20 // Get next 20 scheduled streams
                },
                headers: {
                    'Client-ID': config.twitch.clientId,
                    'Authorization': `Bearer ${this.accessToken}`
                }
            });

            const schedule = response.data.data;
            logger.info(`Retrieved ${schedule.segments?.length || 0} scheduled streams from Twitch for ${channelName}`);
            
            return {
                segments: schedule.segments || [],
                broadcaster_id: schedule.broadcaster_id,
                broadcaster_name: schedule.broadcaster_name,
                broadcaster_login: schedule.broadcaster_login,
                channelName: channelName
            };
        } catch (error) {
            if (error.response?.status === 404) {
                logger.info(`No schedule found for Twitch channel: ${channelName}`);
                return { segments: [], channelName: channelName };
            }
            logger.error(`Failed to get Twitch schedule for ${channelName}:`, error.response?.data || error.message);
            throw error;
        }
    }

    formatScheduleSegment(segment, channelName) {
        return {
            id: segment.id,
            title: segment.title || 'Twitch Stream',
            category: segment.category?.name || 'Just Chatting',
            startTime: new Date(segment.start_time),
            endTime: segment.end_time ? new Date(segment.end_time) : null,
            isRecurring: segment.is_recurring,
            canceledUntil: segment.canceled_until ? new Date(segment.canceled_until) : null,
            channelName: channelName
        };
    }

    async getFormattedSchedule(channelName) {
        try {
            const schedule = await this.getSchedule(channelName);
            return schedule.segments.map(segment => this.formatScheduleSegment(segment, channelName));
        } catch (error) {
            logger.error(`Failed to get formatted schedule for ${channelName}:`, error);
            throw error;
        }
    }

    // Get schedules for all configured channels
    async getAllSchedules() {
        const schedules = new Map(); // channelName -> formatted schedule
        
        for (const pair of config.guildChannelPairs) {
            try {
                const schedule = await this.getFormattedSchedule(pair.channelName);
                schedules.set(pair.channelName, schedule);
            } catch (error) {
                logger.error(`Failed to get schedule for ${pair.channelName}:`, error);
                // Continue with other channels even if one fails
                schedules.set(pair.channelName, []);
            }
        }
        
        return schedules;
    }
}

module.exports = TwitchService;