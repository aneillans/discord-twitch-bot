const axios = require('axios');
const logger = require('../utils/logger');
const { config } = require('../config');

class TwitchService {
    constructor() {
        this.accessToken = null;
        this.tokenExpiresAt = null;
        this.userId = null;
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

    async getUserId() {
        if (this.userId) {
            return this.userId;
        }

        try {
            await this.ensureValidToken();
            
            const response = await axios.get('https://api.twitch.tv/helix/users', {
                params: {
                    login: config.twitch.channelName
                },
                headers: {
                    'Client-ID': config.twitch.clientId,
                    'Authorization': `Bearer ${this.accessToken}`
                }
            });

            if (response.data.data.length === 0) {
                throw new Error(`User not found: ${config.twitch.channelName}`);
            }

            this.userId = response.data.data[0].id;
            logger.info(`Found Twitch user ID: ${this.userId} for ${config.twitch.channelName}`);
            return this.userId;
        } catch (error) {
            logger.error('Failed to get Twitch user ID:', error.response?.data || error.message);
            throw error;
        }
    }

    async getSchedule() {
        try {
            await this.ensureValidToken();
            const userId = await this.getUserId();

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
            logger.info(`Retrieved ${schedule.segments?.length || 0} scheduled streams from Twitch`);
            
            return {
                segments: schedule.segments || [],
                broadcaster_id: schedule.broadcaster_id,
                broadcaster_name: schedule.broadcaster_name,
                broadcaster_login: schedule.broadcaster_login
            };
        } catch (error) {
            if (error.response?.status === 404) {
                logger.info('No schedule found for this Twitch channel');
                return { segments: [] };
            }
            logger.error('Failed to get Twitch schedule:', error.response?.data || error.message);
            throw error;
        }
    }

    formatScheduleSegment(segment) {
        return {
            id: segment.id,
            title: segment.title || 'Twitch Stream',
            category: segment.category?.name || 'Just Chatting',
            startTime: new Date(segment.start_time),
            endTime: segment.end_time ? new Date(segment.end_time) : null,
            isRecurring: segment.is_recurring,
            canceledUntil: segment.canceled_until ? new Date(segment.canceled_until) : null
        };
    }

    async getFormattedSchedule() {
        try {
            const schedule = await this.getSchedule();
            return schedule.segments.map(segment => this.formatScheduleSegment(segment));
        } catch (error) {
            logger.error('Failed to get formatted schedule:', error);
            throw error;
        }
    }
}

module.exports = TwitchService;