const queries = require('../database/queries');

/**
 * Telegraf middleware for database-backed user sessions
 */
async function sessionMiddleware(ctx, next) {
  if (!ctx.from) {
    return next();
  }

  const telegramId = ctx.from.id;

  // Initialize session object if not present
  try {
    ctx.session = await queries.getSession(telegramId);
  } catch (err) {
    console.error('Failed to load session, falling back to empty memory session:', err);
    ctx.session = {};
  }

  if (!ctx.session.state) {
    ctx.session.state = 'idle';
  }
  if (!ctx.session.data) {
    ctx.session.data = {};
  }

  // Helper methods attached to ctx
  ctx.setState = (state) => {
    ctx.session.state = state;
  };

  ctx.getState = () => {
    return ctx.session.state || 'idle';
  };

  ctx.clearState = () => {
    ctx.session.state = 'idle';
    ctx.session.data = {};
  };

  await next();

  // Save session to database
  try {
    await queries.saveSession(telegramId, ctx.session);
  } catch (err) {
    console.error('Failed to save session to DB:', err);
  }
}

module.exports = {
  sessionMiddleware
};
