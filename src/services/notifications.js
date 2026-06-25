const { Markup } = require('telegraf');
const queries = require('../database/queries');

/**
 * Notify matching members about a new business requirement
 */
async function notifyNewRequirement(bot, requirement, matchingMembers) {
  const messageText = 
    `📢 *NEW BUSINESS REQUIREMENT MATCHING YOUR CATEGORY!*\n\n` +
    `📌 *Title:* ${requirement.title}\n` +
    `📂 *Category:* ${requirement.category}\n` +
    `💰 *Budget:* ${requirement.budget || 'N/A'}\n` +
    `📅 *Required By:* ${new Date(requirement.required_date).toLocaleDateString()}\n\n` +
    `📝 *Description:* \n${requirement.description}\n\n` +
    `💡 _If you are interested, you can submit a quotation directly through the button below!_`;

  const keyboard = Markup.inlineKeyboard([
    [Markup.button.callback('💰 Submit Quote', `flow_quote_start:${requirement.id}`)]
  ]);

  let successCount = 0;
  for (const member of matchingMembers) {
    // Don't notify the poster
    if (member.telegram_id === requirement.member_id) continue;

    try {
      await bot.telegram.sendMessage(member.telegram_id, messageText, {
        parse_mode: 'Markdown',
        ...keyboard
      });
      successCount++;
    } catch (err) {
      console.error(`Failed to send requirement notification to ${member.telegram_id}:`, err.message);
    }
  }
  console.log(`Requirement matching notifications sent to ${successCount}/${matchingMembers.length} members`);
}

/**
 * Notify requirement owner about a new quote submission
 */
async function notifyNewQuote(bot, ownerTelegramId, quote, bidder) {
  const messageText =
    `💰 *NEW QUOTATION RECEIVED!*\n\n` +
    `Your requirement has received a new quote:\n\n` +
    `👤 *Bidder:* ${bidder.full_name} (${bidder.company_name})\n` +
    `💵 *Price:* $${Number(quote.price).toLocaleString()}\n` +
    `🚚 *Delivery Time:* ${quote.delivery_time}\n` +
    `📝 *Terms:* ${quote.terms}\n\n` +
    `⭐ *Trust Score:* ${bidder.trust_score || '5.0'}/5.0\n\n` +
    `📞 _You can contact them directly at ${bidder.mobile_number} or click below to manage quotes._`;

  const keyboard = Markup.inlineKeyboard([
    [Markup.button.callback('📋 View Quotes List', `req_quotes:${quote.requirement_id}`)]
  ]);

  try {
    await bot.telegram.sendMessage(ownerTelegramId, messageText, {
      parse_mode: 'Markdown',
      ...keyboard
    });
  } catch (err) {
    console.error(`Failed to notify requirement owner ${ownerTelegramId} about quote:`, err.message);
  }
}

/**
 * Notify referee about a new referral given to them
 */
async function notifyNewReferral(bot, refereeTelegramId, referral, referrer) {
  const messageText =
    `🤝 *NEW BUSINESS REFERRAL LEAD!*\n\n` +
    `You have received a new business lead:\n\n` +
    `👤 *Referred By:* ${referrer.full_name} (${referrer.company_name})\n` +
    `👤 *Customer Name:* ${referral.customer_name}\n` +
    `📞 *Customer Mobile:* ${referral.customer_mobile}\n\n` +
    `📝 *Requirement Details:* \n${referral.requirement_details}\n\n` +
    `💡 _Please contact the customer and update the referral status accordingly._`;

  const keyboard = Markup.inlineKeyboard([
    [
      Markup.button.callback('📞 Contacted', `ref_status:${referral.id}:contacted`),
      Markup.button.callback('🏆 Won', `ref_status_won_start:${referral.id}`)
    ],
    [
      Markup.button.callback('❌ Lost', `ref_status:${referral.id}:lost`)
    ]
  ]);

  try {
    await bot.telegram.sendMessage(refereeTelegramId, messageText, {
      parse_mode: 'Markdown',
      ...keyboard
    });
  } catch (err) {
    console.error(`Failed to notify referee ${refereeTelegramId} about referral:`, err.message);
  }
}

/**
 * Broadcast a new business offer to all approved members
 */
async function broadcastNewOffer(bot, offer, publisher) {
  const messageText =
    `🎁 *NEW MEMBER PROMOTION & OFFER!*\n\n` +
    `🏢 *Company:* ${publisher.company_name}\n` +
    `👤 *Publisher:* ${publisher.full_name}\n` +
    `🏷️ *Offer:* ${offer.title}\n` +
    `🎁 *Discount:* ${offer.discount}\n` +
    `🔑 *Promo Code:* ${offer.promo_code || 'N/A'}\n` +
    `📅 *Valid Until:* ${offer.expires_at ? new Date(offer.expires_at).toLocaleDateString() : 'Until further notice'}\n\n` +
    `📝 *Description:* \n${offer.description}\n\n` +
    `🤝 _Support fellow Rotarians! Grow Together._`;

  const keyboard = Markup.inlineKeyboard([
    [Markup.button.callback('📨 Contact Publisher', `view_member_profile:${publisher.telegram_id}`)]
  ]);

  try {
    const allMembers = await queries.getAllMembers();
    const approvedMembers = allMembers.filter(m => m.status === 'approved');
    
    let count = 0;
    for (const m of approvedMembers) {
      // Don't send to publisher
      if (m.telegram_id === offer.member_id) continue;
      
      try {
        await bot.telegram.sendMessage(m.telegram_id, messageText, {
          parse_mode: 'Markdown',
          ...keyboard
        });
        count++;
      } catch (e) {
        // Skip silent failure (blocked bot, etc.)
      }
    }
    console.log(`Offer broadcasted to ${count} members`);
  } catch (err) {
    console.error('Error broadcasting new offer:', err);
  }
}

/**
 * Notify all admins about a new member registration
 */
async function notifyNewRegistration(bot, pendingMember) {
  const messageText =
    `📋 *NEW MEMBER REGISTRATION PENDING APPROVAL!*\n\n` +
    `A new user has registered and is waiting for your verification:\n\n` +
    `👤 *Name:* ${pendingMember.full_name}\n"`;

  const formattedMsg = 
    `📋 *NEW MEMBER REGISTRATION PENDING APPROVAL!*\n\n` +
    `👤 *Name:* ${pendingMember.full_name}\n` +
    `⚙️ *Club:* ${pendingMember.club_name}\n` +
    `🏢 *Company:* ${pendingMember.company_name}\n` +
    `📂 *Category:* ${pendingMember.business_category}\n` +
    `🏙️ *City:* ${pendingMember.city}\n` +
    `📞 *Mobile:* ${pendingMember.mobile_number}\n` +
    `✉️ *Email:* ${pendingMember.email}\n\n` +
    `Please review this member profile and approve or block them.`;

  const keyboard = Markup.inlineKeyboard([
    [
      Markup.button.callback('✅ Approve', `admin_approve:${pendingMember.telegram_id}`),
      Markup.button.callback('🚫 Block', `admin_block:${pendingMember.telegram_id}`)
    ]
  ]);

  try {
    const allMembers = await queries.getAllMembers();
    const admins = allMembers.filter(m => (m.role === 'club_admin' || m.role === 'super_admin') && m.status === 'approved');

    for (const admin of admins) {
      try {
        await bot.telegram.sendMessage(admin.telegram_id, formattedMsg, {
          parse_mode: 'Markdown',
          ...keyboard
        });
      } catch (err) {
        console.error(`Failed to send approval alert to admin ${admin.telegram_id}:`, err.message);
      }
    }
  } catch (error) {
    console.error('Error in notifyNewRegistration:', error);
  }
}

module.exports = {
  notifyNewRequirement,
  notifyNewQuote,
  notifyNewReferral,
  broadcastNewOffer,
  notifyNewRegistration
};
