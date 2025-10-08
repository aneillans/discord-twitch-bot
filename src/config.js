require('dotenv').config();

const config = {
    discord: {
        token: process.env.DISCORD_TOKEN,
        guildId: process.env.DISCORD_GUILD_ID,
    },
    twitch: {
        clientId: process.env.TWITCH_CLIENT_ID,
        clientSecret: process.env.TWITCH_CLIENT_SECRET,
        channelName: process.env.TWITCH_CHANNEL_NAME,
    },
    bot: {
        syncIntervalMinutes: parseInt(process.env.SYNC_INTERVAL_MINUTES) || 15,
        logLevel: process.env.LOG_LEVEL || 'info',
    }
};

// Validate required configuration
function validateConfig() {
    const required = [
        'discord.token',
        'discord.guildId',
        'twitch.clientId',
        'twitch.clientSecret',
        'twitch.channelName'
    ];

    for (const path of required) {
        const keys = path.split('.');
        let value = config;
        for (const key of keys) {
            value = value[key];
        }
        if (!value) {
            throw new Error(`Missing required configuration: ${path}`);
        }
    }
}

module.exports = { config, validateConfig };