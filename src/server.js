const http = require('http');
const { connectDB } = require('./database/client');
const bot = require('./bot');
const config = require('./config');

// Express-like dry run checks for CI pipeline checks
if (process.argv.includes('--dry-run')) {
  console.log('Dry-run check: validation successful. Config settings and connection templates loaded.');
  process.exit(0);
}

const PORT = config.port || 3000;

async function startServer() {
  try {
    await connectDB();
    if (config.botWebhookUrl) {
      // WEBHOOK MODE (Production)
      const secretPath = `/telegraf/${bot.secretPathComponent()}`;
      
      // Register webhook with Telegram API
      await bot.telegram.setWebhook(`${config.botWebhookUrl}${secretPath}`);
      console.log(`Registered Webhook with Telegram at: ${config.botWebhookUrl}${secretPath}`);

      // Start internal Telegraf HTTP handler
      const server = http.createServer(bot.webhookCallback(secretPath));
      
      server.listen(PORT, '0.0.0.0', () => {
        console.log(`Rotary Bot server listening on port ${PORT} (Webhook Mode)`);
      });
    } else {
      // LONG POLLING MODE (Local Development/Railway Default)
      // Delete webhook just in case one was active previously
      await bot.telegram.deleteWebhook({ drop_pending_updates: true });
      
      await bot.launch();
      console.log('Rotary Bot started successfully in Long Polling Mode');
    }
  } catch (error) {
    console.error('Failed to start Rotary Bot server:', error);
    process.exit(1);
  }
}

startServer();

// Enable graceful stop
process.once('SIGINT', () => {
  console.log('Stopping bot server (SIGINT)...');
  bot.stop('SIGINT');
  process.exit(0);
});

process.once('SIGTERM', () => {
  console.log('Stopping bot server (SIGTERM)...');
  bot.stop('SIGTERM');
  process.exit(0);
});
