const { Telegraf } = require('telegraf');
const config = require('../config');
const { sessionMiddleware } = require('./state');
const { registerHandlers } = require('./handlers');
const flows = require('./flows');
const queries = require('../database/queries');
const menus = require('./menus');

if (!config.telegramBotToken) {
  console.error('CRITICAL ERROR: TELEGRAM_BOT_TOKEN must be set in env');
  process.exit(1);
}

const bot = new Telegraf(config.telegramBotToken);

// 1. Session and State engine middleware
bot.use(sessionMiddleware);

// 2. Start Command (/start)
bot.start(async (ctx) => {
  ctx.clearState();
  const member = await queries.getMember(ctx.from.id);
  
  if (!member) {
    return flows.startRegistration(ctx);
  }
  
  if (member.status === 'pending') {
    return ctx.reply(
      `📋 *Registration Pending*\n\n` +
      `Your profile (ID: ${member.member_id}) is waiting for administrator verification.\n` +
      `You will receive an automatic alert as soon as your account is approved!`,
      { parse_mode: 'Markdown' }
    );
  }
  
  if (member.status === 'blocked') {
    return ctx.reply('🚫 *Access Denied*\nYour member profile has been blocked by administrators.', { parse_mode: 'Markdown' });
  }

  // Welcome message for approved members
  await ctx.reply(
    `🏠 *Rotary Biz Hub*\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `🪪 *Member ID:* ${member.member_id}\n` +
    `👤 *Welcome,* ${member.full_name}!\n\n` +
    `Motto: _Know Each Other • Refer Each Other • Grow Together._`,
    {
      parse_mode: 'Markdown',
      ...menus.homeMenu(member.role)
    }
  );
});

// 3. Cancel command (/cancel)
bot.command('cancel', async (ctx) => {
  ctx.clearState();
  const member = await queries.getMember(ctx.from.id);
  if (member && member.status === 'approved') {
    await ctx.reply('❌ Current operation cancelled.', menus.homeMenu(member.role));
  } else {
    await ctx.reply('❌ Operation cancelled.');
  }
});

// 4. Help command (/help)
bot.help(async (ctx) => {
  await ctx.reply(
    `ℹ️ *Rotary Biz Hub Help*\n\n` +
    `This bot serves as a business networking platform for Rotary members.\n\n` +
    `• Navigate the system entirely using the inline buttons.\n` +
    `• Type /start at any time to open the main dashboard.\n` +
    `• Type /cancel to exit any active wizard or form.\n` +
    `• To look up a member, type their Member ID (e.g., R-12345) and send it.`,
    { parse_mode: 'Markdown' }
  );
});

// 5. Register inline action button dispatchers
registerHandlers(bot);

// 6. Hook message event handlers
bot.on('text', async (ctx) => {
  try {
    await flows.handleFlowMessage(ctx, bot);
  } catch (error) {
    console.error('Error handling text message:', error);
    await ctx.reply('⚠️ Something went wrong processing your message. Type /start to return home.');
    ctx.clearState();
  }
});

bot.on('photo', async (ctx) => {
  try {
    await flows.handleFlowPhoto(ctx, bot);
  } catch (error) {
    console.error('Error handling photo message:', error);
    await ctx.reply('⚠️ Something went wrong processing your image.');
    ctx.clearState();
  }
});

bot.on('document', async (ctx) => {
  try {
    await flows.handleFlowDocument(ctx, bot);
  } catch (error) {
    console.error('Error handling document message:', error);
    await ctx.reply('⚠️ Something went wrong processing your document.');
    ctx.clearState();
  }
});

bot.on('callback_query', async (ctx) => {
  try {
    await flows.handleFlowCallback(ctx, bot);
  } catch (error) {
    console.error('Error handling callback query:', error);
    await ctx.reply('⚠️ Something went wrong processing your menu click.');
    ctx.clearState();
  }
});

module.exports = bot;
