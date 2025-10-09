const cron = require('node-cron');
const { config, validateConfig } = require('./config');
const logger = require('./utils/logger');
const DiscordService = require('./services/discordService');
const TwitchService = require('./services/twitchService');
const ScheduleSyncService = require('./services/scheduleSyncService');

class StreamBot {
    constructor() {
        this.discordService = new DiscordService();
        this.twitchService = new TwitchService();
        this.scheduleSyncService = new ScheduleSyncService(this.discordService, this.twitchService);
        this.syncTask = null;
        this.isShuttingDown = false;
    }

    async start() {
        try {
            logger.info('Starting Discord Stream Bot...');
            
            // Validate configuration
            validateConfig();
            logger.info('Configuration validated successfully');

            // Initialize services
            await this.discordService.login();
            await this.twitchService.authenticate();

            // Wait a bit for Discord client to be fully ready
            await new Promise(resolve => setTimeout(resolve, 2000));

            // Perform initial sync
            logger.info('Performing initial schedule sync for all configured guild-channel pairs...');
            await this.scheduleSyncService.syncAllSchedules();

            // Setup periodic sync
            this.setupPeriodicSync();

            // Setup graceful shutdown
            this.setupGracefulShutdown();

            logger.info(`Bot started successfully! Syncing ${config.guildChannelPairs.length} guild-channel pairs every ${config.bot.syncIntervalMinutes} minutes.`);
        } catch (error) {
            logger.error('Failed to start bot:', error);
            process.exit(1);
        }
    }

    setupPeriodicSync() {
        // Create cron expression for the sync interval
        const cronExpression = `*/${config.bot.syncIntervalMinutes} * * * *`;
        
        this.syncTask = cron.schedule(cronExpression, async () => {
            if (this.isShuttingDown) return;
            
            try {
                logger.info('Running scheduled sync for all guild-channel pairs...');
                await this.scheduleSyncService.syncAllSchedules();
            } catch (error) {
                logger.error('Scheduled sync failed:', error);
            }
        }, {
            scheduled: true,
            timezone: 'UTC'
        });

        logger.info(`Scheduled sync every ${config.bot.syncIntervalMinutes} minutes`);
    }

    setupGracefulShutdown() {
        const shutdown = async (signal) => {
            logger.info(`Received ${signal}. Starting graceful shutdown...`);
            this.isShuttingDown = true;

            try {
                // Stop the cron job
                if (this.syncTask) {
                    this.syncTask.stop();
                    logger.info('Stopped sync task');
                }

                // Shutdown Discord service
                await this.discordService.shutdown();

                logger.info('Graceful shutdown completed');
                process.exit(0);
            } catch (error) {
                logger.error('Error during shutdown:', error);
                process.exit(1);
            }
        };

        process.on('SIGINT', () => shutdown('SIGINT'));
        process.on('SIGTERM', () => shutdown('SIGTERM'));
        
        // Handle uncaught exceptions
        process.on('uncaughtException', (error) => {
            logger.error('Uncaught exception:', error);
            shutdown('uncaughtException');
        });

        process.on('unhandledRejection', (reason, promise) => {
            logger.error('Unhandled rejection at:', promise, 'reason:', reason);
            shutdown('unhandledRejection');
        });
    }

    async manualSync() {
        try {
            logger.info('Running manual sync for all guild-channel pairs...');
            await this.scheduleSyncService.syncAllSchedules();
            logger.info('Manual sync completed');
        } catch (error) {
            logger.error('Manual sync failed:', error);
            throw error;
        }
    }
}

// Create and start the bot if this file is run directly
if (require.main === module) {
    const bot = new StreamBot();
    bot.start().catch(error => {
        logger.error('Failed to start bot:', error);
        process.exit(1);
    });
}

module.exports = StreamBot;