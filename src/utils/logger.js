const winston = require('winston');
const DailyRotateFile = require('winston-daily-rotate-file');
const { config } = require('../config');

// Create logs directory if it doesn't exist
const fs = require('fs');
const path = require('path');
const logsDir = path.join(process.cwd(), 'logs');
if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
}

// Daily rotate transport for all logs
const dailyRotateTransport = new DailyRotateFile({
    filename: 'logs/discord-bot-%DATE%.log',
    datePattern: 'YYYY-MM-DD',
    zippedArchive: true,
    maxSize: '20m',
    maxFiles: '7d',
    format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.errors({ stack: true }),
        winston.format.printf(({ timestamp, level, message, stack }) => {
            return `${timestamp} [${level.toUpperCase()}]: ${stack || message}`;
        })
    )
});

// Daily rotate transport for error logs only
const errorRotateTransport = new DailyRotateFile({
    filename: 'logs/error-%DATE%.log',
    datePattern: 'YYYY-MM-DD',
    zippedArchive: true,
    maxSize: '20m',
    maxFiles: '7d',
    level: 'error',
    format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.errors({ stack: true }),
        winston.format.printf(({ timestamp, level, message, stack }) => {
            return `${timestamp} [${level.toUpperCase()}]: ${stack || message}`;
        })
    )
});

const logger = winston.createLogger({
    level: config.bot.logLevel,
    format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.errors({ stack: true })
    ),
    transports: [
        // Console output with colors
        new winston.transports.Console({
            format: winston.format.combine(
                winston.format.colorize(),
                winston.format.printf(({ timestamp, level, message, stack }) => {
                    return `${timestamp} [${level}]: ${stack || message}`;
                })
            )
        }),
        // Daily rotating file for all logs
        dailyRotateTransport,
        // Daily rotating file for errors only
        errorRotateTransport
    ]
});

// Handle rotation events
dailyRotateTransport.on('rotate', (oldFilename, newFilename) => {
    logger.info(`Log rotated: ${oldFilename} -> ${newFilename}`);
});

errorRotateTransport.on('rotate', (oldFilename, newFilename) => {
    logger.info(`Error log rotated: ${oldFilename} -> ${newFilename}`);
});

// Log cleanup events
dailyRotateTransport.on('logRemoved', (removedFilename) => {
    logger.info(`Old log file removed: ${removedFilename}`);
});

errorRotateTransport.on('logRemoved', (removedFilename) => {
    logger.info(`Old error log file removed: ${removedFilename}`);
});

module.exports = logger;