# Discord Twitch Schedule Bot

A Node.js Discord bot that automatically syncs Twitch channel schedules with Discord server events. The bot supports **multiple Discord servers and Twitch channels**, allowing you to manage schedule sync for different communities independently.

## Prerequisites

Before setting up the bot, you'll need:

1. **Discord Bot Token**
   - Go to [Discord Developer Portal](https://discord.com/developers/applications)
   - Create a new application and bot
   - Copy the bot token

2. **Twitch Application Credentials**
   - Go to [Twitch Developer Console](https://dev.twitch.tv/console)
   - Create a new application
   - Set OAuth Redirect URL to `https://` (not used but required)
   - Copy the Client ID and Client Secret

3. **Discord Server Setup**
   - Note your Discord server (guild) ID(s)
   - Invite your bot to each Discord server (see detailed steps below)

## Installation

1. **Clone or download this repository**

   ```bash
   git clone <repository-url>
   cd discord-stream-bot
   ```

2. **Install dependencies**

   ```bash
   npm install
   ```

3. **Set up environment variables**

   ```bash
   cp .env.example .env
   ```
   
   Edit the `.env` file with your credentials:

   ```env
   # Discord Bot Configuration
   DISCORD_TOKEN=your_discord_bot_token_here

   # Twitch API Configuration
   TWITCH_CLIENT_ID=your_twitch_client_id_here
   TWITCH_CLIENT_SECRET=your_twitch_client_secret_here

   # Guild-Channel Pair Configuration
   # Format: GUILD_CHANNEL_PAIR_X=discord_guild_id:twitch_channel_name
   GUILD_CHANNEL_PAIR_1=123456789012345678:your_twitch_channel_name
   GUILD_CHANNEL_PAIR_2=987654321098765432:another_twitch_channel
   # Add more pairs as needed (GUILD_CHANNEL_PAIR_3, etc.)

   # Bot Configuration
   SYNC_INTERVAL_MINUTES=15
   LOG_LEVEL=info
   ```

## Multi-Server Configuration

The bot uses a **guild-channel pair** system where each Discord server (guild) is paired with exactly one Twitch channel:

### Configuration Format

```env
GUILD_CHANNEL_PAIR_1=discord_guild_id:twitch_channel_name
GUILD_CHANNEL_PAIR_2=another_guild_id:different_twitch_channel
GUILD_CHANNEL_PAIR_3=third_guild_id:same_channel_as_pair1
```

### Key Benefits

- **Isolation**: Events from `twitch_channel_name` only appear in `discord_guild_id`
- **Flexibility**: Multiple Discord servers can use the same Twitch channel
- **Safety**: Only bot-created events are modified; existing server events remain untouched
- **Scalability**: Add unlimited guild-channel pairs

### Example Scenarios

1. **Multiple Communities, One Streamer**:
   ```env
   GUILD_CHANNEL_PAIR_1=123456789:my_gaming_channel
   GUILD_CHANNEL_PAIR_2=987654321:my_gaming_channel
   GUILD_CHANNEL_PAIR_3=456789123:my_gaming_channel
   ```

2. **One Community, Multiple Streamers**:
   ```env
   GUILD_CHANNEL_PAIR_1=123456789:streamer_one
   GUILD_CHANNEL_PAIR_2=123456789:streamer_two
   GUILD_CHANNEL_PAIR_3=123456789:streamer_three
   ```

3. **Mixed Setup**:
   ```env
   GUILD_CHANNEL_PAIR_1=123456789:main_streamer
   GUILD_CHANNEL_PAIR_2=987654321:community_streamer
   GUILD_CHANNEL_PAIR_3=456789123:guest_streamer
   ```

## Discord Bot Setup

### Step 1: Get Your Discord Server IDs

1. Enable Developer Mode in Discord:
   - Open Discord → User Settings (gear icon) → Advanced → Enable "Developer Mode"

2. For each Discord server you want to add:
   - Right-click on the server name
   - Click "Copy Server ID"
   - Note this ID for your `.env` configuration

### Step 2: Invite Bot to Your Discord Servers

1. **Generate Bot Invite URL:**
   - Go to [Discord Developer Portal](https://discord.com/developers/applications)
   - Select your bot application
   - Go to "OAuth2" → "URL Generator"
   - **Scopes**: Check `bot`
   - **Bot Permissions**: Check:
     - `View Channels`
     - `Manage Events`
   - Copy the generated URL

2. **Invite the Bot to Each Server:**
   - Open the generated URL in your browser
   - Select a Discord server from the dropdown
   - Click "Authorise"
   - Complete any CAPTCHA if prompted
   - **Repeat for each server** you want to add

3. **Verify Bot is in All Servers:**
   - Check that your bot appears in each server's member list
   - The bot should have the "Manage Events" permission in each server

**Important**: The bot must be invited to ALL configured servers BEFORE running `npm start`, otherwise you'll get "Guild not found" errors.

## Configuration

### Environment Variables

| Variable | Description | Required | Default |
|----------|-------------|----------|---------|
| `DISCORD_TOKEN` | Your Discord bot token | Yes | - |
| `GUILD_CHANNEL_PAIR_X` | Guild-channel pairs (see format below) | Yes | - |
| `TWITCH_CLIENT_ID` | Your Twitch application client ID | Yes | - |
| `TWITCH_CLIENT_SECRET` | Your Twitch application client secret | Yes | - |
| `SYNC_INTERVAL_MINUTES` | How often to sync (in minutes) | No | 15 |
| `LOG_LEVEL` | Logging level (error, warn, info, debug) | No | info |

### Guild-Channel Pair Format

```env
GUILD_CHANNEL_PAIR_X=discord_guild_id:twitch_channel_name
```

- **X**: Sequential number starting from 1 (1, 2, 3, etc.)
- **discord_guild_id**: The ID of your Discord server
- **twitch_channel_name**: The Twitch username (without @)
- **Separator**: Use a colon `:` between guild ID and channel name

### Discord Bot Permissions

Your Discord bot needs the following permissions in each server:

- **Manage Events**: To create, update, and delete scheduled events
- **View Channels**: To access the server

### Twitch Schedule Setup

Make sure each Twitch channel has a schedule set up:

1. Go to your Twitch Creator Dashboard
2. Navigate to Settings → Stream Schedule
3. Add your upcoming streams

### Discord Bot Permissions

Your Discord bot needs the following permissions:
- **Manage Events**: To create, update, and delete scheduled events
- **View Channels**: To access the server

### Twitch Schedule Setup

Make sure you have a schedule set up on your Twitch channel:
1. Go to your Twitch Creator Dashboard
2. Navigate to Settings → Stream Schedule
3. Add your upcoming streams

## Usage

### Running the Bot

```bash
npm start
```

### Bot Behavior

1. **Initial Sync**: When the bot starts, it performs an immediate sync for all configured guild-channel pairs
2. **Periodic Sync**: The bot checks for schedule changes every X minutes (configurable) across all pairs
3. **Event Management**:
   - Creates new Discord events for new Twitch schedule entries
   - Updates existing events if details change
   - Removes Discord events for cancelled or removed Twitch streams
   - **Only modifies events created by the bot** - existing server events are preserved

### Event Format

Discord events created by the bot include:

- **Title**: Stream title and game category
- **Description**: Detailed information including:
  - Game category
  - Whether it's a recurring stream
  - Start and end times (with Discord timestamps)
  - Direct link to the specific Twitch channel
  - Bot signature for tracking ownership
- **Time**: Accurate start and end times from Twitch schedule
- **Location**: Link to the corresponding Twitch channel

### Log Files (Daily Rotation)

- `logs/discord-bot-YYYY-MM-DD.log`: All log messages for each day
- `logs/error-YYYY-MM-DD.log`: Error messages only for each day

### Log Rotation Features

- **Daily Rotation**: New log file created each day
- **Automatic Compression**: Old logs are gzipped to save space
- **7-Day Retention**: Logs older than 7 days are automatically deleted
- **Size Limits**: Individual log files limited to 20MB before rotation

## Troubleshooting

### Common Issues

1. **"Guild with ID not found"**
   - **Solution**: Your bot hasn't been invited to one or more Discord servers yet!
   - Follow the "Discord Bot Setup" section above to invite your bot to ALL configured servers
   - Make sure the bot has "Manage Events" permission in each server
   - Verify each `GUILD_CHANNEL_PAIR_X` guild ID matches your server IDs exactly

2. **"Missing required configuration"**
   - Check that all required environment variables are set
   - Ensure you have at least one `GUILD_CHANNEL_PAIR_1` configured
   - Verify the guild-channel pair format: `guild_id:channel_name`
   - Ensure the `.env` file is in the project root

3. **"Twitch authentication failed"**
   - Verify your Twitch Client ID and Secret
   - Make sure your Twitch application is set up correctly
   - Check that OAuth Redirect URL is set (any https URL works)

4. **"User not found" (Twitch)**
   - Verify each `TWITCH_CHANNEL_NAME` in your pairs matches the Twitch username exactly
   - Make sure all channels exist and are public
   - Check for typos in channel names

5. **"No schedule found"**
   - Ensure each Twitch channel has streams scheduled
   - Check that Twitch schedules are public, not private
   - Some channels may have empty schedules - this is normal

6. **"Events appearing in wrong Discord server"**
   - Verify your guild-channel pair configuration
   - Check that guild IDs are correct for each server
   - Ensure the colon separator `:` is used correctly

7. **"Bot modifying existing events"**
   - The bot should only modify events it created (with its signature)
   - If this happens, restart the bot to rebuild its event tracking
   - Check logs for any error messages about event ownership

### Configuration Examples

**Single Server, Single Channel:**

```env
GUILD_CHANNEL_PAIR_1=123456789012345678:your_channel
```

**Multiple Servers, Same Channel:**

```env
GUILD_CHANNEL_PAIR_1=123456789012345678:your_channel
GUILD_CHANNEL_PAIR_2=987654321098765432:your_channel
```

**One Server, Multiple Channels:**

```env
GUILD_CHANNEL_PAIR_1=123456789012345678:channel_one
GUILD_CHANNEL_PAIR_2=123456789012345678:channel_two
```

## API Rate Limits

The bot is designed to respect API rate limits:

- **Discord**: Limited to reasonable event creation/update frequency
- **Twitch**: Uses OAuth client credentials flow with automatic token refresh

---

**Note**: This bot requires active Twitch schedules to function. Make sure to set up streaming schedules on all configured Twitch channels before running the bot.