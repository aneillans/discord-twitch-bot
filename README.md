# Discord Twitch Schedule Bot

A Node.js Discord bot that automatically syncs your Twitch channel schedule with Discord server events. When you update your stream schedule on Twitch, the bot will automatically create, update, or remove corresponding events in your Discord server.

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
   - Note your Discord server (guild) ID first
   - Then invite your bot to your Discord server (see detailed steps below)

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
   DISCORD_GUILD_ID=your_discord_server_id_here

   # Twitch API Configuration
   TWITCH_CLIENT_ID=your_twitch_client_id_here
   TWITCH_CLIENT_SECRET=your_twitch_client_secret_here
   TWITCH_CHANNEL_NAME=your_twitch_channel_name_here

   # Bot Configuration
   SYNC_INTERVAL_MINUTES=15
   LOG_LEVEL=info
   ```

## Discord Bot Setup

### Step 1: Get Your Discord Server ID

1. Enable Developer Mode in Discord:
   - Open Discord → User Settings (gear icon) → Advanced → Enable "Developer Mode"
2. Right-click on your Discord server name
3. Click "Copy Server ID"
4. Paste this ID as `DISCORD_GUILD_ID` in your `.env` file

### Step 2: Invite Bot to Your Discord Server

1. **Generate Bot Invite URL:**
   - Go to [Discord Developer Portal](https://discord.com/developers/applications)
   - Select your bot application
   - Go to "OAuth2" → "URL Generator"
   - **Scopes**: Check `bot`
   - **Bot Permissions**: Check:
     - `View Channels`
     - `Manage Events`
   - Copy the generated URL

2. **Invite the Bot:**
   - Open the generated URL in your browser
   - Select your Discord server from the dropdown
   - Click "Authorise"
   - Complete any CAPTCHA if prompted

3. **Verify Bot is in Server:**
   - Check that your bot appears in the member list
   - The bot should have the "Manage Events" permission

**Important**: The bot must be invited to your server BEFORE running `npm start`, otherwise you'll get a "Guild not found" error.

## Configuration

### Environment Variables

| Variable | Description | Required | Default |
|----------|-------------|----------|---------|
| `DISCORD_TOKEN` | Your Discord bot token | Yes | - |
| `DISCORD_GUILD_ID` | Your Discord server ID | Yes | - |
| `TWITCH_CLIENT_ID` | Your Twitch application client ID | Yes | - |
| `TWITCH_CLIENT_SECRET` | Your Twitch application client secret | Yes | - |
| `TWITCH_CHANNEL_NAME` | Your Twitch channel username | Yes | - |
| `SYNC_INTERVAL_MINUTES` | How often to sync (in minutes) | No | 15 |
| `LOG_LEVEL` | Logging level (error, warn, info, debug) | No | info |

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

### Bot Behavior

1. **Initial Sync**: When the bot starts, it performs an immediate sync of your Twitch schedule
2. **Periodic Sync**: The bot checks for schedule changes every X minutes (configurable)
3. **Event Management**: 
   - Creates new Discord events for new Twitch schedule entries
   - Updates existing events if details change
   - Removes Discord events for cancelled or removed Twitch streams

### Event Format

Discord events created by the bot include:
- **Title**: Stream title and game category
- **Description**: Detailed information including:
  - Game category
  - Whether it's a recurring stream
  - Start and end times (with Discord timestamps)
  - Direct link to your Twitch channel
- **Time**: Accurate start and end times from your Twitch schedule
- **Location**: Link to your Twitch channel

### **Log Files (Daily Rotation)**
- `logs/discord-bot-YYYY-MM-DD.log`: All log messages for each day
- `logs/error-YYYY-MM-DD.log`: Error messages only for each day

### **Log Rotation Features**
- **Daily Rotation**: New log file created each day
- **Automatic Compression**: Old logs are gzipped to save space
- **7-Day Retention**: Logs older than 7 days are automatically deleted
- **Size Limits**: Individual log files limited to 20MB before rotation

## Troubleshooting

### Common Issues

1. **"Guild with ID not found"**
   - **Solution**: Your bot hasn't been invited to the Discord server yet!
   - Follow the "Discord Bot Setup" section above to invite your bot
   - Make sure the bot has "Manage Events" permission
   - Verify the `DISCORD_GUILD_ID` matches your server ID exactly

2. **"Missing required configuration"**
   - Check that all required environment variables are set
   - Ensure the `.env` file is in the project root

3. **"Twitch authentication failed"**
   - Verify your Twitch Client ID and Secret
   - Make sure your Twitch application is set up correctly

4. **"User not found" (Twitch)**
   - Verify the `TWITCH_CHANNEL_NAME` matches your Twitch username exactly
   - Make sure the channel exists and is public

5. **"No schedule found"**
   - Ensure you have streams scheduled on your Twitch channel
   - Check that your Twitch schedule is public

## API Rate Limits

The bot is designed to respect API rate limits:
- **Discord**: Limited to reasonable event creation/update frequency
- **Twitch**: Uses OAuth client credentials flow with automatic token refresh

---

**Note**: This bot requires an active Twitch schedule to function. Make sure to set up your streaming schedule on Twitch before running the bot.