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
    `ℹ️ *Rotary Biz Hub - User Guide & Benefits*\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `Motto: _Know Each Other • Refer Each Other • Grow Together_\n` +
    `મોટો: _એકબીજાને ઓળખો • એકબીજાને રેફર કરો • સાથે મળીને આગળ વધો_\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `*🇬🇧 ENGLISH GUIDE:*\n` +
    `• *Search Directory:* Click *Search Members* to find trusted owners by category, city, or product.\n` +
    `• *Post Requirements:* Click *Post Requirement* to share your business leads. Matching members get notified.\n` +
    `• *Submit Quotes:* Click *Submit Quote* to bid on active leads.\n` +
    `• *Give Referrals:* Open any profile card and click *Give Referral* to share client leads.\n` +
    `• *Special Offers:* Click *Business Offers* to check out or publish discount promo codes.\n\n` +
    `*🇮🇳 ગુજરાતી માર્ગદર્શિકા:*\n` +
    `• *ડિરેક્ટરી સર્ચ:* કેટેગરી કે શહેર દ્વારા સભ્યો શોધવા માટે *Search Members* ક્લિક કરો.\n` +
    `• *જરૂરિયાત પોસ્ટ કરો:* વ્યાપારિક લીડ શેર કરવા માટે *Post Requirement* પર જાઓ.\n` +
    `• *ભાવપત્રક મોકલો:* સક્રિય લીડ પર બિડ કરવા માટે *Submit Quote* કરો.\n` +
    `• *રેફરલ આપો:* સભ્યના પ્રોફાઇલ કાર્ડમાં જઈને *Give Referral* ક્લિક કરો.\n` +
    `• *બિઝનેસ ઓફર્સ:* ડિસ્કાઉન્ટ પ્રોમો કોડ જોવા અથવા પબ્લિશ કરવા *Business Offers* ક્લિક કરો.\n\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `👉 Type /start at any time to return to the home menu.\n` +
    `👉 મુખ્ય મેનુ પર જવા માટે ગમે ત્યારે /start ટાઈપ કરો.`,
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
