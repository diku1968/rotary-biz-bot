const { Markup } = require('telegraf');
const queries = require('../database/queries');
const reports = require('../services/reports');
const menus = require('./menus');
const flows = require('./flows');

function registerHandlers(bot) {
  
  // Custom middleware to verify user approval before handling action
  async function checkApproved(ctx, next) {
    // Skip registration states
    const state = ctx.getState();
    if (state.startsWith('register:')) {
      return next();
    }

    const member = await queries.getMember(ctx.from.id);
    if (!member) {
      // Not registered
      return flows.startRegistration(ctx);
    }
    if (member.status !== 'approved') {
      return ctx.reply(`📋 Your profile is currently pending approval by club administrators. We will notify you as soon as your account is verified.`);
    }

    ctx.member = member; // attach member for downstream access
    return next();
  }

  // Hook checkApproved check to all messages & callbacks
  bot.use(async (ctx, next) => {
    if (ctx.from) {
      return checkApproved(ctx, next);
    }
    return next();
  });

  // --- HOME MENU CALLBACK ---
  bot.action('menu_home', async (ctx) => {
    ctx.clearState();
    await ctx.answerCbQuery();
    await ctx.reply('🏠 Main Menu - Know, Refer, Grow Together!', menus.homeMenu(ctx.member.role));
  });

  // --- PROFILE SUBMENU ---
  bot.action('menu_profile', async (ctx) => {
    ctx.clearState();
    await ctx.answerCbQuery();
    await flows.sendDetailedMemberProfile(ctx, ctx.member);
  });

  bot.action('flow_edit_profile_start', async (ctx) => {
    await ctx.answerCbQuery();
    await ctx.reply(
      '✏️ *Edit Profile Details*\n\nSelect a field to modify:',
      {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([
          [
            Markup.button.callback('👤 Name', 'edit_field:full_name'),
            Markup.button.callback('⚙️ Club Name', 'edit_field:club_name')
          ],
          [
            Markup.button.callback('🏢 Company Name', 'edit_field:company_name'),
            Markup.button.callback('📂 Category', 'edit_field:business_category')
          ],
          [
            Markup.button.callback('📦 Products', 'edit_field:products'),
            Markup.button.callback('🛠️ Services', 'edit_field:services')
          ],
          [
            Markup.button.callback('🏙️ City', 'edit_field:city'),
            Markup.button.callback('🏠 Back to Home', 'menu_home')
          ]
        ])
      }
    );
  });

  bot.action(/^edit_field:(.+)$/, async (ctx) => {
    const field = ctx.match[1];
    await ctx.answerCbQuery();
    
    if (field === 'business_category') {
      ctx.setState('edit_profile:businessCategory');
      const categories = await queries.getCategories();
      return ctx.reply('👉 Select your new *Business Category*:', {
        parse_mode: 'Markdown',
        ...menus.categoryPagination(categories, 0, 'edit_profile_cat')
      });
    }

    const fieldMap = {
      full_name: { state: 'edit_profile:fullName', text: 'Full Name' },
      club_name: { state: 'edit_profile:clubName', text: 'Rotary Club Name' },
      company_name: { state: 'edit_profile:companyName', text: 'Company Name' },
      products: { state: 'edit_profile:products', text: 'Products list' },
      services: { state: 'edit_profile:services', text: 'Services list' },
      city: { state: 'edit_profile:city', text: 'City' }
    };

    const target = fieldMap[field];
    ctx.setState(target.state);
    await ctx.reply(`👉 Enter your new *${target.text}*:`, {
      parse_mode: 'Markdown',
      ...Markup.keyboard([['❌ Cancel']]).resize().oneTime()
    });
  });

  bot.action('flow_upload_logo_start', async (ctx) => {
    ctx.setState('upload:companyLogo');
    await ctx.answerCbQuery();
    await ctx.reply('👉 Please upload your *Company Logo* (Send as a Photo file):', {
      parse_mode: 'Markdown',
      ...Markup.keyboard([['❌ Cancel']]).resize().oneTime()
    });
  });

  bot.action('flow_upload_brochure_start', async (ctx) => {
    ctx.setState('upload:brochurePdf');
    await ctx.answerCbQuery();
    await ctx.reply('👉 Please upload your *Business Brochure* (Send as a PDF Document):', {
      parse_mode: 'Markdown',
      ...Markup.keyboard([['❌ Cancel']]).resize().oneTime()
    });
  });

  // --- SEARCH SUBMENU ---
  bot.action('menu_search', async (ctx) => {
    await ctx.answerCbQuery();
    await ctx.reply('🔍 *Business Directory Search*\nChoose search method:', {
      parse_mode: 'Markdown',
      ...menus.searchMenu()
    });
  });

  // Paginated search categories
  bot.action(/^search_by_category:(\d+)$/, async (ctx) => {
    const page = parseInt(ctx.match[1], 10);
    const categories = await queries.getCategories();
    await ctx.answerCbQuery();
    await ctx.reply('📂 *Search Category*:\nSelect a business category to browse members:', {
      parse_mode: 'Markdown',
      ...menus.categoryPagination(categories, page, 'search_cat')
    });
  });

  bot.action(/^search_cat_select:(.+)$/, async (ctx) => {
    const category = ctx.match[1];
    await ctx.answerCbQuery();
    const members = await queries.searchMembers({ category });
    
    if (members.length === 0) {
      return ctx.reply(`🔍 No approved members found in category: *${category}*`, { parse_mode: 'Markdown', ...menus.backToHomeBtn() });
    }

    let text = `📂 *Directory: ${category}*\n\n`;
    members.forEach((m, idx) => {
      text += `${idx + 1}. *${m.full_name}* (${m.company_name})\n` +
              `🏙️ City: ${m.city} | ⭐ Trust Score: ${m.trust_score || '5.0'}/5.0\n` +
              `🪪 Member ID: \`${m.member_id}\`\n\n`;
    });
    text += `👉 Enter any Member ID (e.g. R-12345) to view their detailed contact profile card.`;
    await ctx.reply(text, { parse_mode: 'Markdown', ...menus.backToHomeBtn() });
  });

  bot.action('flow_search_city_start', async (ctx) => {
    ctx.setState('search:city');
    await ctx.answerCbQuery();
    await ctx.reply('🏙️ Enter the *City* name to search:', { parse_mode: 'Markdown', ...Markup.keyboard([['❌ Cancel']]).resize().oneTime() });
  });

  bot.action('flow_search_company_start', async (ctx) => {
    ctx.setState('search:company');
    await ctx.answerCbQuery();
    await ctx.reply('🏢 Enter the *Company Name* keyword to search:', { parse_mode: 'Markdown', ...Markup.keyboard([['❌ Cancel']]).resize().oneTime() });
  });

  bot.action('flow_search_product_start', async (ctx) => {
    ctx.setState('search:product');
    await ctx.answerCbQuery();
    await ctx.reply('📦 Enter the *Product* keyword to search:', { parse_mode: 'Markdown', ...Markup.keyboard([['❌ Cancel']]).resize().oneTime() });
  });

  bot.action('flow_search_service_start', async (ctx) => {
    ctx.setState('search:service');
    await ctx.answerCbQuery();
    await ctx.reply('⚙️ Enter the *Service* keyword to search:', { parse_mode: 'Markdown', ...Markup.keyboard([['❌ Cancel']]).resize().oneTime() });
  });

  // --- BUSINESS CATEGORIES BROWSER ---
  bot.action(/^menu_categories:(\d+)$/, async (ctx) => {
    const page = parseInt(ctx.match[1], 10);
    const categories = await queries.getCategories();
    await ctx.answerCbQuery();
    await ctx.editMessageText('📂 *Business Directory Categories*:\nBrowse active listings by category:', {
      parse_mode: 'Markdown',
      ...menus.categoryPagination(categories, page, 'search_cat')
    });
  });

  // --- BUSINESS REQUIREMENTS & BIDDING ---
  bot.action('flow_requirement_start', async (ctx) => {
    ctx.clearState();
    ctx.setState('requirement:title');
    await ctx.answerCbQuery();
    await ctx.reply('📢 *Create Business Lead / Requirement*\n\n👉 Enter requirement *Title* (e.g. "Need Packaging Boxes"):', {
      parse_mode: 'Markdown',
      ...Markup.keyboard([['❌ Cancel']]).resize().oneTime()
    });
  });

  bot.action('menu_quotes_browse', async (ctx) => {
    await ctx.answerCbQuery();
    const requirements = await queries.getActiveRequirements();
    const filtered = requirements.filter(r => r.member_id !== ctx.from.id); // don't quote on own

    if (filtered.length === 0) {
      return ctx.reply('📢 No active open requirements from other members at the moment.', menus.backToHomeBtn());
    }

    let text = `💰 *Active Requirements Marketplace*\nChoose a requirement below to submit a quotation:\n\n`;
    const buttons = filtered.map(req => {
      text += `• *${req.title}*\n📂 Category: ${req.category} | Budget: ${req.budget}\n👤 Posted by: ${req.members.full_name}\n\n`;
      return [Markup.button.callback(`Bid on: ${req.title.substring(0, 25)}...`, `view_req_details:${req.id}`)];
    });
    buttons.push([Markup.button.callback('🏠 Back to Home', 'menu_home')]);
    
    await ctx.reply(text, { parse_mode: 'Markdown', ...Markup.inlineKeyboard(buttons) });
  });

  bot.action(/^view_req_details:(.+)$/, async (ctx) => {
    const reqId = ctx.match[1];
    await ctx.answerCbQuery();
    const reqObj = await queries.getRequirement(reqId);
    if (!reqObj) return ctx.reply('⚠️ Requirement not found.');

    const isOwner = reqObj.member_id === ctx.from.id;
    const text =
      `📢 *Requirement Details*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n` +
      `📌 *Title:* ${reqObj.title}\n` +
      `📂 *Category:* ${reqObj.category}\n` +
      `💰 *Budget:* ${reqObj.budget || 'N/A'}\n` +
      `📅 *Required By:* ${new Date(reqObj.required_date).toLocaleDateString()}\n` +
      `👤 *Posted By:* ${reqObj.members.full_name} (${reqObj.members.company_name})\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n` +
      `📝 *Description:* \n${reqObj.description}\n` +
      `📦 *Status:* ${reqObj.status.toUpperCase()}`;

    await ctx.reply(text, { parse_mode: 'Markdown', ...menus.requirementDetailsMenu(reqObj.id, isOwner) });
  });

  bot.action(/^req_close:(.+)$/, async (ctx) => {
    const reqId = ctx.match[1];
    await queries.updateRequirementStatus(reqId, 'closed');
    await ctx.answerCbQuery('Requirement Closed');
    await ctx.reply('✅ Requirement marked as *CLOSED*. Additional bids are stopped.', { parse_mode: 'Markdown', ...menus.backToHomeBtn() });
  });

  bot.action(/^req_quotes:(.+)$/, async (ctx) => {
    const reqId = ctx.match[1];
    await ctx.answerCbQuery();
    const quotes = await queries.getQuotesForRequirement(reqId);
    
    if (quotes.length === 0) {
      return ctx.reply('💰 No quotations submitted for this requirement yet.', menus.backToHomeBtn());
    }

    let text = `💰 *Quotations Comparison List*\n\n`;
    quotes.forEach((q, idx) => {
      text += `${idx + 1}. *${q.members.full_name}* (${q.members.company_name})\n` +
              `💵 *Price:* $${Number(q.price).toLocaleString()}\n` +
              `🚚 *Delivery:* ${q.delivery_time}\n` +
              `📝 *Terms:* ${q.terms}\n` +
              `⭐ *Trust Score:* ${q.members.trust_score || '5.0'}/5.0\n` +
              `📞 *Mobile:* ${q.members.mobile_number}\n\n`;
    });

    await ctx.reply(text, { parse_mode: 'Markdown', ...menus.backToHomeBtn() });
  });

  bot.action(/^flow_quote_start:(.+)$/, async (ctx) => {
    const reqId = ctx.match[1];
    ctx.clearState();
    ctx.session.data.quoteRequirementId = reqId;
    ctx.setState('quote:price');
    await ctx.answerCbQuery();
    await ctx.reply('💰 *Submit Quotation*\n\n👉 Enter your total *Quotation Price* (Numbers only, e.g. 1500):', {
      parse_mode: 'Markdown',
      ...Markup.keyboard([['❌ Cancel']]).resize().oneTime()
    });
  });

  // --- REFERRAL CENTER ---
  bot.action('menu_referrals', async (ctx) => {
    await ctx.answerCbQuery();
    await ctx.reply('🤝 *Referral Exchange Center*\nTrack and share business opportunities:', menus.referralMenu());
  });

  bot.action('list_received_referrals', async (ctx) => {
    await ctx.answerCbQuery();
    const list = await queries.getMyReceivedReferrals(ctx.from.id);
    if (list.length === 0) {
      return ctx.reply('📥 No referrals received yet.', menus.backToHomeBtn());
    }

    let text = `📥 *Referrals Received (Your Leads)*:\n\n`;
    const buttons = list.map(ref => {
      text += `• *From:* ${ref.referrer.full_name}\n👤 Client: ${ref.customer_name} (${ref.customer_mobile})\n⚙️ Status: ${ref.status.toUpperCase()}\n\n`;
      return [Markup.button.callback(`Manage: ${ref.customer_name}`, `view_ref_details:${ref.id}`)];
    });
    buttons.push([Markup.button.callback('🏠 Back to Home', 'menu_home')]);
    await ctx.reply(text, { parse_mode: 'Markdown', ...Markup.inlineKeyboard(buttons) });
  });

  bot.action('list_sent_referrals', async (ctx) => {
    await ctx.answerCbQuery();
    const list = await queries.getMySentReferrals(ctx.from.id);
    if (list.length === 0) {
      return ctx.reply('📤 No referrals given to other members yet.', menus.backToHomeBtn());
    }

    let text = `📤 *Referrals Given (Sent Leads)*:\n\n`;
    list.forEach(ref => {
      text += `• *To:* ${ref.referee.full_name} (${ref.referee.company_name})\n👤 Client: ${ref.customer_name}\n⚙️ Status: ${ref.status.toUpperCase()} | Generated: $${Number(ref.business_generated || 0).toLocaleString()}\n\n`;
    });
    await ctx.reply(text, { parse_mode: 'Markdown', ...menus.backToHomeBtn() });
  });

  bot.action(/^flow_referral_start:(.+)$/, async (ctx) => {
    const refereeId = ctx.match[1];
    ctx.clearState();
    ctx.session.data.refRefereeId = parseInt(refereeId, 10);
    ctx.setState('referral:customerName');
    await ctx.answerCbQuery();
    await ctx.reply('🤝 *Submit Referral Lead*\n\n👉 Enter *Customer Name*:', {
      parse_mode: 'Markdown',
      ...Markup.keyboard([['❌ Cancel']]).resize().oneTime()
    });
  });

  bot.action('flow_referral_start', async (ctx) => {
    await ctx.answerCbQuery();
    await ctx.reply(
      '🤝 *Submit Referral Lead*\n\n' +
      'To give a referral, please search the business directory or category first, click on the member profile details card, and select the * Give Referral* button.',
      menus.backToHomeBtn()
    );
  });

  bot.action(/^view_ref_details:(.+)$/, async (ctx) => {
    const refId = ctx.match[1];
    await ctx.answerCbQuery();
    const refObj = await queries.getReferral(refId);
    if (!refObj) return ctx.reply('⚠️ Referral not found.');

    const isReferee = refObj.referee_id === ctx.from.id;
    const text =
      `🤝 *Referral Lead Details*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n` +
      `👤 *Customer Name:* ${refObj.customer_name}\n` +
      `📞 *Customer Mobile:* ${refObj.customer_mobile}\n` +
      `📝 *Details:* \n${refObj.requirement_details}\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n` +
      `👤 *Referred By:* ${refObj.referrer.full_name} (${refObj.referrer.company_name})\n` +
      `⚙️ *Status:* ${refObj.status.toUpperCase()}\n` +
      `💰 *Business Value:* $${Number(refObj.business_generated || 0).toLocaleString()}`;

    await ctx.reply(text, { parse_mode: 'Markdown', ...menus.referralDetailsMenu(refObj.id, isReferee) });
  });

  bot.action(/^ref_status:(.+):(.+)$/, async (ctx) => {
    const refId = ctx.match[1];
    const status = ctx.match[2];
    await queries.updateReferralStatus(refId, status, 0);
    await ctx.answerCbQuery(`Updated to ${status}`);
    await ctx.reply(`✅ Referral status updated to *${status.toUpperCase()}*.`, { parse_mode: 'Markdown', ...menus.backToHomeBtn() });
  });

  bot.action(/^ref_status_won_start:(.+)$/, async (ctx) => {
    const refId = ctx.match[1];
    ctx.clearState();
    ctx.session.data.wonReferralId = refId;
    ctx.setState('referral_won:business_generated');
    await ctx.answerCbQuery();
    await ctx.reply('🏆 *Mark Deal as Won*\n\n👉 Enter the total *Business Value Generated* from this lead (Numbers only, e.g. 5000):', {
      parse_mode: 'Markdown',
      ...Markup.keyboard([['❌ Cancel']]).resize().oneTime()
    });
  });

  // --- BUSINESS OFFERS ---
  bot.action('menu_offers', async (ctx) => {
    await ctx.answerCbQuery();
    await ctx.reply('🎁 *Rotary Member Offers & Promotions*\nPublish discounts or browse member deals:', menus.offersMenu());
  });

  bot.action('flow_offer_start', async (ctx) => {
    ctx.clearState();
    ctx.setState('offer:title');
    await ctx.answerCbQuery();
    await ctx.reply('🎁 *Publish Special Offer / Discount*\n\n👉 Enter Offer *Title* (e.g. "20% off IT audits"):', {
      parse_mode: 'Markdown',
      ...Markup.keyboard([['❌ Cancel']]).resize().oneTime()
    });
  });

  bot.action('list_active_offers', async (ctx) => {
    await ctx.answerCbQuery();
    const offers = await queries.getActiveOffers();
    if (offers.length === 0) {
      return ctx.reply('🎁 No active promotional offers at this time.', menus.backToHomeBtn());
    }

    let text = `🎁 *Active Member Offers & Deals*:\n\n`;
    offers.forEach((o, idx) => {
      text += `${idx + 1}. *${o.title}*\n` +
              `🏢 *Company:* ${o.members.company_name}\n` +
              `🏷️ *Discount:* ${o.discount}\n` +
              `🔑 *Code:* \`${o.promo_code}\`\n` +
              `📝 *Details:* ${o.description}\n` +
              `📞 *Contact:* ${o.members.full_name} (${o.members.mobile_number})\n\n`;
    });
    await ctx.reply(text, { parse_mode: 'Markdown', ...menus.backToHomeBtn() });
  });

  bot.action('list_my_offers', async (ctx) => {
    await ctx.answerCbQuery();
    const list = await queries.getMyOffers(ctx.from.id);
    if (list.length === 0) {
      return ctx.reply('👤 You have not published any offers yet.', menus.backToHomeBtn());
    }

    let text = `👤 *Your Published Offers*:\n\n`;
    list.forEach((o, idx) => {
      text += `${idx + 1}. *${o.title}* (${o.discount})\n` +
              `🔑 Code: ${o.promo_code} | Expires: ${o.expires_at || 'Never'}\n\n`;
    });
    await ctx.reply(text, { parse_mode: 'Markdown', ...menus.backToHomeBtn() });
  });

  // --- REVIEWS & RATINGS ---
  bot.action(/^flow_review_start:(.+)$/, async (ctx) => {
    const revieweeId = ctx.match[1];
    ctx.clearState();
    ctx.session.data.revieweeId = parseInt(revieweeId, 10);
    await ctx.answerCbQuery();
    
    await ctx.reply(
      '⭐ *Rate and Review Member*\nSelect rating score (1 to 5 Stars):',
      Markup.inlineKeyboard([
        [
          Markup.button.callback('⭐️ 1', 'review_rate:1'),
          Markup.button.callback('⭐️⭐️ 2', 'review_rate:2'),
          Markup.button.callback('⭐️⭐️⭐️ 3', 'review_rate:3'),
          Markup.button.callback('⭐️⭐️⭐️⭐️ 4', 'review_rate:4'),
          Markup.button.callback('⭐️⭐️⭐️⭐️⭐️ 5', 'review_rate:5')
        ]
      ])
    );
  });

  bot.action(/^review_rate:(\d)$/, async (ctx) => {
    const score = parseInt(ctx.match[1], 10);
    ctx.session.data.reviewRating = score;
    ctx.setState('review:text');
    await ctx.answerCbQuery(`Rated ${score}`);
    await ctx.reply(`👉 Type your *Review comments* / experience working with this member:`, {
      parse_mode: 'Markdown',
      ...Markup.keyboard([['❌ Cancel']]).resize().oneTime()
    });
  });

  // --- STATISTICS DASHBOARD ---
  bot.action('menu_stats', async (ctx) => {
    await ctx.answerCbQuery();
    const stats = await queries.getMemberStats(ctx.from.id);
    const dashboardText =
      `📊 *ROTARY BUSINESS STATISTICS*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n` +
      `🤝 *Referrals Given (Sent):* ${stats.referralsGiven}\n` +
      `📥 *Referrals Received:* ${stats.referralsReceived}\n` +
      `🏆 *Total Trust Score:* ${ctx.member.trust_score || '5.0'}/5.0\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n` +
      `📢 *Requirements Posted:* ${stats.requirementsPosted}\n` +
      `💰 *Quotations Submitted:* ${stats.quotesSubmitted}\n\n` +
      `💵 *TOTAL BUSINESS GENERATED:* $${stats.businessGenerated.toLocaleString()}\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n` +
      `Bot Motto: Know Each Other • Grow Together`;

    await ctx.reply(dashboardText, { parse_mode: 'Markdown', ...menus.backToHomeBtn() });
  });

  // --- CONTACT MEMBERS ---
  bot.action('menu_contact', async (ctx) => {
    await ctx.answerCbQuery();
    await ctx.reply(
      `📨 *Contact Directory Members*\n\n` +
      `To view a member's full profile and get contact info:\n` +
      `👉 Just type their unique *Member ID* (e.g. R-12345) directly in this chat and press send.\n\n` +
      `Alternatively, you can click *Search Members* below to find people by category, company, or product terms.`,
      {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([
          [Markup.button.callback('🔍 Search Members', 'menu_search')],
          [Markup.button.callback('🏠 Back to Home', 'menu_home')]
        ])
      }
    );
  });

  // --- ADMIN PANEL CALLBACKS ---
  bot.action('menu_admin', async (ctx) => {
    await ctx.answerCbQuery();
    await ctx.reply('🛠️ *Rotary Admin Panel*\nManage directory and reports:', menus.adminMenu());
  });

  bot.action('admin_pending_approvals', async (ctx) => {
    await ctx.answerCbQuery();
    const list = await queries.getPendingMembers();
    if (list.length === 0) {
      return ctx.reply('📋 No registrations pending verification.', menus.backToHomeBtn());
    }

    let text = `📋 *Pending Member Verifications*:\n\n`;
    const buttons = list.map(m => {
      text += `• *${m.full_name}* (${m.company_name})\n📂 Category: ${m.business_category} | City: ${m.city}\n\n`;
      return [Markup.button.callback(`Review: ${m.full_name}`, `admin_review_member:${m.telegram_id}`)];
    });
    buttons.push([Markup.button.callback('◀️ Back to Admin', 'menu_admin')]);
    await ctx.reply(text, { parse_mode: 'Markdown', ...Markup.inlineKeyboard(buttons) });
  });

  bot.action(/^admin_review_member:(.+)$/, async (ctx) => {
    const tgId = ctx.match[1];
    await ctx.answerCbQuery();
    const m = await queries.getMember(tgId);
    if (!m) return ctx.reply('⚠️ Member not found.');

    const text =
      `👤 *PENDING MEMBER PROFILE CARD*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n` +
      `👤 *Name:* ${m.full_name}\n` +
      `⚙️ *Club:* ${m.club_name}\n` +
      `🏢 *Company:* ${m.company_name}\n` +
      `📂 *Category:* ${m.business_category}\n` +
      `🏙️ *City:* ${m.city}\n` +
      `📞 *Mobile:* ${m.mobile_number}\n` +
      `✉️ *Email:* ${m.email}\n` +
      `📦 *Products:* ${m.products}\n` +
      `🛠️ *Services:* ${m.services}\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n` +
      `Select action to approve or block registration:`;

    await ctx.reply(text, { parse_mode: 'Markdown', ...menus.approvalMenu(tgId) });
  });

  bot.action(/^admin_approve:(.+)$/, async (ctx) => {
    const tgId = ctx.match[1];
    await queries.updateMemberStatus(tgId, 'approved');
    await ctx.answerCbQuery('Member Approved');
    await ctx.reply('✅ Member profile approved and added to business directory.', menus.backToHomeBtn());
    
    // Notify member
    try {
      await bot.telegram.sendMessage(
        tgId,
        `🎉 *WELCOME TO ROTARY BIZ HUB!*\n\n` +
        `Your profile registration has been verified and *APPROVED* by an administrator.\n\n` +
        `Type /start to open the home directory and begin networking!`,
        { parse_mode: 'Markdown' }
      );
    } catch (e) {}
  });

  bot.action(/^admin_block:(.+)$/, async (ctx) => {
    const tgId = ctx.match[1];
    await queries.updateMemberStatus(tgId, 'blocked');
    await ctx.answerCbQuery('Member Blocked');
    await ctx.reply('🚫 Member profile blocked and access denied.', menus.backToHomeBtn());
  });

  bot.action('admin_view_members', async (ctx) => {
    await ctx.answerCbQuery();
    const members = await queries.getAllMembers();
    if (members.length === 0) return ctx.reply('No members registered.');

    let text = `👥 *Rotary Directory Registry (${members.length} Total)*:\n\n`;
    members.forEach((m, idx) => {
      text += `${idx + 1}. *${m.full_name}* (${m.member_id})\nRole: ${m.role} | Status: ${m.status.toUpperCase()} | Company: ${m.company_name}\n\n`;
    });
    await ctx.reply(text, { parse_mode: 'Markdown', ...menus.backToHomeBtn() });
  });

  bot.action('admin_reports_menu', async (ctx) => {
    await ctx.answerCbQuery();
    await ctx.reply('📊 *Reports & Exports*\nSelect a report to download:', menus.reportsMenu());
  });

  bot.action('flow_broadcast_start', async (ctx) => {
    ctx.clearState();
    ctx.setState('broadcast:message');
    await ctx.answerCbQuery();
    await ctx.reply('📢 *Admin Broadcast Announcement*\n\n👉 Type the broadcast message to send to all approved directory members:', {
      parse_mode: 'Markdown',
      ...Markup.keyboard([['❌ Cancel']]).resize().oneTime()
    });
  });

  // --- REPORT EXPORTS CONTROLLER ---
  bot.action('report_pdf_directory', async (ctx) => {
    await ctx.answerCbQuery('Generating PDF...');
    try {
      const members = await queries.getAllMembers();
      const approved = members.filter(m => m.status === 'approved');
      
      const pdfBuffer = await reports.generateDirectoryPDF(approved);
      await ctx.replyWithDocument(
        { source: pdfBuffer, filename: 'Rotary_Member_Directory.pdf' },
        { caption: '📄 *Rotary Biz Hub Directory Report (PDF)*', parse_mode: 'Markdown' }
      );
    } catch (err) {
      console.error('Error generating PDF Directory:', err);
      await ctx.reply('⚠️ Failed to generate directory report PDF.');
    }
  });

  bot.action('report_xlsx_referrals', async (ctx) => {
    await ctx.answerCbQuery('Generating Excel...');
    try {
      // Fetch all referrals
      const { data: list, error } = await require('../database/client')
        .from('referrals')
        .select('*, referrer:members!referrer_id(full_name, company_name), referee:members!referee_id(full_name, company_name)');
      
      if (error) throw error;

      const excelBuffer = await reports.generateReferralsExcel(list || []);
      await ctx.replyWithDocument(
        { source: excelBuffer, filename: 'Rotary_Referrals_Report.xlsx' },
        { caption: '📊 *Rotary Referrals Tracking Report (Excel)*', parse_mode: 'Markdown' }
      );
    } catch (err) {
      console.error('Excel export error:', err);
      await ctx.reply('⚠️ Failed to export referrals.');
    }
  });

  bot.action('report_xlsx_requirements', async (ctx) => {
    await ctx.answerCbQuery('Generating Excel...');
    try {
      // Fetch all requirements
      const { data: list, error } = await require('../database/client')
        .from('requirements')
        .select('*, members(full_name, company_name)');
      
      if (error) throw error;

      const excelBuffer = await reports.generateRequirementsExcel(list || []);
      await ctx.replyWithDocument(
        { source: excelBuffer, filename: 'Rotary_Requirements_Report.xlsx' },
        { caption: '📢 *Rotary Requirements Marketplace Report (Excel)*', parse_mode: 'Markdown' }
      );
    } catch (err) {
      console.error('Excel export error:', err);
      await ctx.reply('⚠️ Failed to export requirements.');
    }
  });

  bot.action('report_xlsx_biz', async (ctx) => {
    await ctx.answerCbQuery('Generating Excel...');
    try {
      // Fetch all won referrals
      const { data: list, error } = await require('../database/client')
        .from('referrals')
        .select('*, referrer:members!referrer_id(full_name, company_name), referee:members!referee_id(full_name, company_name)')
        .eq('status', 'won');
      
      if (error) throw error;

      const excelBuffer = await reports.generateBusinessGeneratedExcel(list || []);
      await ctx.replyWithDocument(
        { source: excelBuffer, filename: 'Rotary_Business_Generated_Report.xlsx' },
        { caption: '💰 *Rotary Network Business Generated Report (Excel)*', parse_mode: 'Markdown' }
      );
    } catch (err) {
      console.error('Excel export error:', err);
      await ctx.reply('⚠️ Failed to export business generated report.');
    }
  });

  bot.action(/^view_brochure:(.+)$/, async (ctx) => {
    const tgId = ctx.match[1];
    await ctx.answerCbQuery('Loading Brochure...');
    const member = await queries.getMember(tgId);
    if (member && member.brochure_pdf) {
      try {
        await ctx.replyWithDocument(member.brochure_pdf);
      } catch (err) {
        await ctx.reply('⚠️ Failed to download brochure document.');
      }
    } else {
      await ctx.reply('⚠️ Brochure not available for this member.');
    }
  });

  bot.action(/^view_member_profile:(.+)$/, async (ctx) => {
    const tgId = ctx.match[1];
    await ctx.answerCbQuery();
    const member = await queries.getMember(tgId);
    if (member) {
      await flows.sendDetailedMemberProfile(ctx, member);
    } else {
      await ctx.reply('⚠️ Member not found.');
    }
  });

  // Catch-all for noop button callback
  bot.action('noop', async (ctx) => {
    await ctx.answerCbQuery();
  });
}

module.exports = {
  registerHandlers
};
