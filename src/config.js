require('dotenv').config();

const config = {
    discord: {
        token: process.env.DISCORD_TOKEN,
    },
    twitch: {
        clientId: process.env.TWITCH_CLIENT_ID,
        clientSecret: process.env.TWITCH_CLIENT_SECRET,
    },
    bot: {
        syncIntervalMinutes: parseInt(process.env.SYNC_INTERVAL_MINUTES) || 15,
        logLevel: process.env.LOG_LEVEL || 'info',
    },
    // Multiple guild-channel pairs
    guildChannelPairs: []
};

// Parse guild-channel pairs from environment variables
function parseGuildChannelPairs() {
    const pairs = [];
    let index = 1;
    
    // Support both single pair (backward compatibility) and multiple pairs
    if (process.env.DISCORD_GUILD_ID && process.env.TWITCH_CHANNEL_NAME) {
        pairs.push({
            guildId: process.env.DISCORD_GUILD_ID,
            channelName: process.env.TWITCH_CHANNEL_NAME,
            name: `Default (${process.env.TWITCH_CHANNEL_NAME})`
        });
    }
    
    // Parse multiple pairs: GUILD_CHANNEL_PAIR_1, GUILD_CHANNEL_PAIR_2, etc.
    while (process.env[`GUILD_CHANNEL_PAIR_${index}`]) {
        const pairString = process.env[`GUILD_CHANNEL_PAIR_${index}`];
        const [guildId, channelName] = pairString.split(':');
        
        if (guildId && channelName) {
            pairs.push({
                guildId: guildId.trim(),
                channelName: channelName.trim(),
                name: `Pair ${index} (${channelName.trim()})`
            });
        }
        index++;
    }
    
    return pairs;
}

config.guildChannelPairs = parseGuildChannelPairs();

// Validate required configuration
function validateConfig() {
    const required = [
        'discord.token',
        'twitch.clientId',
        'twitch.clientSecret'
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
    
    // Validate we have at least one guild-channel pair
    if (config.guildChannelPairs.length === 0) {
        throw new Error('No guild-channel pairs configured. Please set DISCORD_GUILD_ID + TWITCH_CHANNEL_NAME or GUILD_CHANNEL_PAIR_1, etc.');
    }
    
    // Validate each pair
    config.guildChannelPairs.forEach((pair, index) => {
        if (!pair.guildId || !pair.channelName) {
            throw new Error(`Invalid guild-channel pair ${index + 1}: missing guildId or channelName`);
        }
    });
}

module.exports = { config, validateConfig };