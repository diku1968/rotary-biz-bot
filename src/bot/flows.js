const { Markup } = require('telegraf');
const queries = require('../database/queries');
const ai = require('../services/ai');
const notifications = require('../services/notifications');
const menus = require('./menus');

/**
 * START REGISTRATION FLOW
 */
async function startRegistration(ctx) {
  ctx.clearState();
  ctx.setState('register:fullName');
  await ctx.reply(
    `👋 *Welcome to Rotary Biz Hub!*\n\n` +
    `It looks like you are not registered yet.\n` +
    `Let's set up your business profile. It will take less than 2 minutes.\n\n` +
    `👉 *Step 1:* Please enter your *Full Name*:`,
    { parse_mode: 'Markdown' }
  );
}

/**
 * PROCESS TEXT MESSAGES BASED ON ACTIVE USER STATE
 */
async function handleFlowMessage(ctx, bot) {
  const state = ctx.getState();
  const text = ctx.message.text ? ctx.message.text.trim() : '';

  if (text === '/cancel' || text === '❌ Cancel') {
    ctx.clearState();
    const member = await queries.getMember(ctx.from.id);
    if (member) {
      if (member.status === 'approved') {
        return ctx.reply('Operation cancelled. Returning to main menu.', menus.homeMenu(member.role));
      } else {
        return ctx.reply(`Operation cancelled. Your registration is still pending approval. Please wait for an administrator to verify your profile.`);
      }
    } else {
      return ctx.reply('Operation cancelled. Type /start to begin registration.');
    }
  }

  // Define cancel keyboard helper
  const cancelKb = Markup.keyboard([['❌ Cancel']]).resize().oneTime();

  switch (state) {
    // --- REGISTRATION FLOW ---
    case 'register:fullName':
      if (text.length < 3) {
        return ctx.reply('⚠️ Full Name must be at least 3 characters. Please enter your name:');
      }
      ctx.session.data.fullName = text;
      ctx.setState('register:clubName');
      return ctx.reply('👉 *Step 2:* Enter your *Rotary Club Name* (e.g., Rotary Club of Mumbai):', { parse_mode: 'Markdown', ...cancelKb });

    case 'register:clubName':
      if (text.length < 3) {
        return ctx.reply('⚠️ Rotary Club name must be at least 3 characters. Please enter:');
      }
      ctx.session.data.clubName = text;
      ctx.setState('register:mobileNumber');
      return ctx.reply('👉 *Step 3:* Enter your *Mobile Number* (with country code):', { parse_mode: 'Markdown', ...cancelKb });

    case 'register:mobileNumber':
      // Basic phone check
      if (!/^\+?[0-9\s\-]{8,17}$/.test(text)) {
        return ctx.reply('⚠️ Please enter a valid Mobile Number (e.g., +919876543210):');
      }
      ctx.session.data.mobileNumber = text;
      ctx.setState('register:email');
      return ctx.reply('👉 *Step 4:* Enter your *Email Address*:', { parse_mode: 'Markdown', ...cancelKb });

    case 'register:email':
      // Basic email check
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) {
        return ctx.reply('⚠️ Please enter a valid email address:');
      }
      ctx.session.data.email = text;
      ctx.setState('register:companyName');
      return ctx.reply('👉 *Step 5:* Enter your *Company Name*:', { parse_mode: 'Markdown', ...cancelKb });

    case 'register:companyName':
      if (text.length < 2) {
        return ctx.reply('⚠️ Company Name must be at least 2 characters. Please enter:');
      }
      ctx.session.data.companyName = text;
      ctx.setState('register:category');
      // Category selection is driven by inline buttons
      const categories = await queries.getCategories();
      return ctx.reply(
        '👉 *Step 6:* Select your *Business Category* from the menu below:',
        { 
          parse_mode: 'Markdown',
          ...menus.categoryPagination(categories, 0, 'reg_cat')
        }
      );

    case 'register:products':
      if (text.length < 3) {
        return ctx.reply('⚠️ Please detail products you sell (e.g., Office laptops, server hardware):');
      }
      ctx.session.data.products = text;
      ctx.setState('register:services');
      return ctx.reply('👉 *Step 8:* List the *Services* your business offers (e.g., Cloud migration, network design):', { parse_mode: 'Markdown', ...cancelKb });

    case 'register:services':
      if (text.length < 3) {
        return ctx.reply('⚠️ Please detail services you offer:');
      }
      ctx.session.data.services = text;
      ctx.setState('register:city');
      return ctx.reply('👉 *Step 9:* Enter your *City* (where business is situated):', { parse_mode: 'Markdown', ...cancelKb });

    case 'register:city':
      if (text.length < 2) {
        return ctx.reply('⚠️ Please enter a valid city name:');
      }
      ctx.session.data.city = text;
      ctx.setState('register:profilePhoto');
      return ctx.reply(
        '👉 *Step 10 (Last Step):* Upload your *Profile Photo* by sending it as a photo, or click below to skip photo upload.',
        {
          parse_mode: 'Markdown',
          ...Markup.inlineKeyboard([
            [Markup.button.callback('⏭️ Skip Profile Photo', 'reg_skip_photo')]
          ])
        }
      );

    // --- REQUIREMENT FLOW ---
    case 'requirement:title':
      if (text.length < 4) {
        return ctx.reply('⚠️ Requirement title should be descriptive. Please enter title:');
      }
      ctx.session.data.reqTitle = text;
      ctx.setState('requirement:description');
      return ctx.reply('👉 Describe the requirement details (specifications, size, quantity):', cancelKb);

    case 'requirement:description':
      if (text.length < 10) {
        return ctx.reply('⚠️ Please provide a detailed description (min 10 chars):');
      }
      ctx.session.data.reqDescription = text;
      ctx.setState('requirement:category');
      const reqCategories = await queries.getCategories();
      return ctx.reply(
        '👉 Select the matching *Business Category*:',
        {
          parse_mode: 'Markdown',
          ...menus.categoryPagination(reqCategories, 0, 'req_cat')
        }
      );

    case 'requirement:budget':
      ctx.session.data.reqBudget = text;
      ctx.setState('requirement:requiredDate');
      return ctx.reply('👉 Enter the *Required Date* (e.g., YYYY-MM-DD or descriptive like "Before end of month"):', cancelKb);

    case 'requirement:requiredDate':
      // Let's attempt to format required date
      let parsedDate = new Date();
      // default 7 days in future if parsing fails
      parsedDate.setDate(parsedDate.getDate() + 7);
      
      const dateStr = text;
      const matchDate = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (matchDate) {
        parsedDate = new Date(dateStr);
      }
      
      ctx.session.data.reqRequiredDate = parsedDate.toISOString().split('T')[0];
      
      // Save requirement to database
      try {
        const member = await queries.getMember(ctx.from.id);
        const reqObj = await queries.createRequirement(ctx.from.id, {
          title: ctx.session.data.reqTitle,
          description: ctx.session.data.reqDescription,
          category: ctx.session.data.reqCategory,
          budget: ctx.session.data.reqBudget,
          requiredDate: ctx.session.data.reqRequiredDate
        });

        await ctx.reply('✅ *Requirement posted successfully!*', { parse_mode: 'Markdown', reply_markup: { remove_keyboard: true } });

        // AI Member Matching
        const matches = await ai.findMatchingMembers(reqObj);
        
        if (matches.length > 0) {
          // Send matching alerts asynchronously
          notifications.notifyNewRequirement(bot, reqObj, matches);
          
          let recommendationMsg = `🤖 *AI Matching Recommendations:*\n\n`;
          matches.forEach((m, idx) => {
            recommendationMsg += `${idx + 1}. *${m.company_name}* (${m.full_name})\n` +
                                 `📂 Category: ${m.business_category} | City: ${m.city}\n` +
                                 `⭐ Trust Score: ${m.trust_score || '5.0'}/5.0\n` +
                                 `📞 Contact: ${m.mobile_number}\n\n`;
          });
          recommendationMsg += `Matching members have been automatically notified.`;
          await ctx.reply(recommendationMsg, { parse_mode: 'Markdown', ...menus.backToHomeBtn() });
        } else {
          await ctx.reply('🔍 No matching businesses found in database yet. We will notify members if matching profiles register!', menus.backToHomeBtn());
        }
        ctx.clearState();
      } catch (err) {
        console.error('Error in requirement completion:', err);
        await ctx.reply('⚠️ Failed to post requirement. Please try again.', menus.backToHomeBtn());
        ctx.clearState();
      }
      break;

    // --- QUOTATION FLOW ---
    case 'quote:price':
      if (isNaN(text) || parseFloat(text) <= 0) {
        return ctx.reply('⚠️ Please enter a valid positive number for Price:');
      }
      ctx.session.data.quotePrice = parseFloat(text);
      ctx.setState('quote:deliveryTime');
      return ctx.reply('👉 Enter *Delivery Time* (e.g. 3 Days, 2 Weeks, Immediate):', cancelKb);

    case 'quote:deliveryTime':
      if (text.length < 2) {
        return ctx.reply('⚠️ Please specify a delivery timeframe:');
      }
      ctx.session.data.quoteDelivery = text;
      ctx.setState('quote:terms');
      return ctx.reply('👉 Enter *Terms & Conditions* / Additional Notes (e.g. 50% advance, GST extra):', cancelKb);

    case 'quote:terms':
      ctx.session.data.quoteTerms = text;
      try {
        const bidder = await queries.getMember(ctx.from.id);
        const quoteObj = await queries.createQuote(ctx.from.id, {
          requirementId: ctx.session.data.quoteRequirementId,
          price: ctx.session.data.quotePrice,
          deliveryTime: ctx.session.data.quoteDelivery,
          terms: ctx.session.data.quoteTerms
        });

        // Notify requirement owner
        const req = await queries.getRequirement(ctx.session.data.quoteRequirementId);
        if (req && req.member_id) {
          await notifications.notifyNewQuote(bot, req.member_id, quoteObj, bidder);
        }

        await ctx.reply('✅ *Your Quote has been submitted successfully!*', { parse_mode: 'Markdown', reply_markup: { remove_keyboard: true } });
        await ctx.reply('Requirement owner has been notified and will review your quotation.', menus.backToHomeBtn());
        ctx.clearState();
      } catch (err) {
        console.error('Error submitting quote:', err);
        await ctx.reply('⚠️ Failed to submit quote. Please try again.', menus.backToHomeBtn());
        ctx.clearState();
      }
      break;

    // --- REFERRAL FLOW ---
    case 'referral:customerName':
      if (text.length < 2) {
        return ctx.reply('⚠️ Please enter a valid customer name:');
      }
      ctx.session.data.refCustomerName = text;
      ctx.setState('referral:customerMobile');
      return ctx.reply('👉 Enter *Customer Mobile Number*:', cancelKb);

    case 'referral:customerMobile':
      if (!/^\+?[0-9\s\-]{8,17}$/.test(text)) {
        return ctx.reply('⚠️ Please enter a valid customer phone number:');
      }
      ctx.session.data.refCustomerMobile = text;
      ctx.setState('referral:requirementDetails');
      return ctx.reply('👉 Enter *Business/Requirement Details* for the lead:', cancelKb);

    case 'referral:requirementDetails':
      if (text.length < 5) {
        return ctx.reply('⚠️ Please provide detailed notes about this lead:');
      }
      ctx.session.data.refDetails = text;
      try {
        const referrer = await queries.getMember(ctx.from.id);
        const referral = await queries.createReferral(ctx.from.id, {
          refereeId: ctx.session.data.refRefereeId,
          customerName: ctx.session.data.refCustomerName,
          customerMobile: ctx.session.data.refCustomerMobile,
          requirementDetails: ctx.session.data.refDetails
        });

        // Notify referee
        await notifications.notifyNewReferral(bot, ctx.session.data.refRefereeId, referral, referrer);

        await ctx.reply('✅ *Referral submitted successfully!*', { parse_mode: 'Markdown', reply_markup: { remove_keyboard: true } });
        await ctx.reply('Lead has been sent. The recipient has been notified to follow up.', menus.backToHomeBtn());
        ctx.clearState();
      } catch (err) {
        console.error('Error sending referral:', err);
        await ctx.reply('⚠️ Failed to submit referral. Please try again.', menus.backToHomeBtn());
        ctx.clearState();
      }
      break;

    // --- REFERRAL WON FLOW ---
    case 'referral_won:business_generated':
      if (isNaN(text) || parseFloat(text) < 0) {
        return ctx.reply('⚠️ Please enter a valid numeric value for business generated (0 if none):');
      }
      try {
        const val = parseFloat(text);
        const refId = ctx.session.data.wonReferralId;
        const referral = await queries.updateReferralStatus(refId, 'won', val);

        await ctx.reply(`🏆 *Congratulations on winning the deal!*\nRecorded *S$${val.toLocaleString()}* business value successfully.`, { parse_mode: 'Markdown', reply_markup: { remove_keyboard: true } });
        
        // Notify referrer of successful won lead
        const referee = await queries.getMember(ctx.from.id);
        try {
          await bot.telegram.sendMessage(
            referral.referrer_id,
            `🎉 *REFERRAL DEAL WON!*\n\n` +
            `Your referral given to *${referee.full_name}* for customer *${referral.customer_name}* has been successfully converted!\n\n` +
            `💰 *Business Value Generated:* $${val.toLocaleString()}\n` +
            `Thank you for supporting fellow Rotarians!`
          );
        } catch (e) {}

        await ctx.reply('Returning to main menu.', menus.homeMenu(referee.role));
        ctx.clearState();
      } catch (err) {
        console.error('Error updates referral won:', err);
        await ctx.reply('⚠️ Error saving updates. Try again.', menus.backToHomeBtn());
        ctx.clearState();
      }
      break;

    // --- BUSINESS OFFER FLOW ---
    case 'offer:title':
      if (text.length < 3) {
        return ctx.reply('⚠️ Title must be descriptive. Enter title:');
      }
      ctx.session.data.offerTitle = text;
      ctx.setState('offer:description');
      return ctx.reply('👉 Enter *Offer Description / Terms*:', cancelKb);

    case 'offer:description':
      if (text.length < 10) {
        return ctx.reply('⚠️ Please explain the offer details (min 10 chars):');
      }
      ctx.session.data.offerDescription = text;
      ctx.setState('offer:discount');
      return ctx.reply('👉 Enter *Discount / Promotion detail* (e.g. "20% Off", "Buy 1 Get 1 Free"):', cancelKb);

    case 'offer:discount':
      ctx.session.data.offerDiscount = text;
      ctx.setState('offer:promoCode');
      return ctx.reply('👉 Enter *Promo Code* (or type "NONE" if not applicable):', cancelKb);

    case 'offer:promoCode':
      ctx.session.data.offerPromoCode = text;
      ctx.setState('offer:expiresAt');
      return ctx.reply('👉 Enter *Expiry Date* (YYYY-MM-DD, or "NONE" for no expiry):', cancelKb);

    case 'offer:expiresAt':
      let expiry = null;
      if (text.toLowerCase() !== 'none') {
        const dMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (dMatch) expiry = text;
      }
      try {
        const publisher = await queries.getMember(ctx.from.id);
        const offer = await queries.createOffer(ctx.from.id, {
          title: ctx.session.data.offerTitle,
          description: ctx.session.data.offerDescription,
          discount: ctx.session.data.offerDiscount,
          promoCode: ctx.session.data.offerPromoCode,
          expiresAt: expiry
        });

        await ctx.reply('✅ *Business Offer published successfully!*', { parse_mode: 'Markdown', reply_markup: { remove_keyboard: true } });
        
        // Broadcast offer
        notifications.broadcastNewOffer(bot, offer, publisher);

        await ctx.reply('Offer broadcasted to all approved directory members.', menus.backToHomeBtn());
        ctx.clearState();
      } catch (err) {
        console.error('Error creating offer:', err);
        await ctx.reply('⚠️ Failed to publish offer. Try again.', menus.backToHomeBtn());
        ctx.clearState();
      }
      break;

    // --- RATING & REVIEWS FLOW ---
    case 'review:text':
      ctx.session.data.reviewText = text;
      try {
        await queries.addReview(ctx.from.id, {
          revieweeId: ctx.session.data.revieweeId,
          rating: ctx.session.data.reviewRating,
          reviewText: ctx.session.data.reviewText
        });

        await ctx.reply('✅ *Thank you for your rating & review!*', { parse_mode: 'Markdown', reply_markup: { remove_keyboard: true } });
        
        // Recalculated trust score notice
        const member = await queries.getMember(ctx.session.data.revieweeId);
        await ctx.reply(`Member trust score has been updated to *${member.trust_score || '5.0'}/5.0*.`, { parse_mode: 'Markdown', ...menus.backToHomeBtn() });
        ctx.clearState();
      } catch (err) {
        console.error('Error adding review:', err);
        await ctx.reply('⚠️ Failed to add review. Try again.', menus.backToHomeBtn());
        ctx.clearState();
      }
      break;

    // --- SEARCH FLOWS ---
    case 'search:city':
      const cityResults = await queries.searchMembers({ city: text });
      await sendSearchResults(ctx, cityResults, `City: "${text}"`);
      ctx.clearState();
      break;

    case 'search:company':
      const companyResults = await queries.searchMembers({ companyName: text });
      await sendSearchResults(ctx, companyResults, `Company: "${text}"`);
      ctx.clearState();
      break;

    case 'search:product':
      const productResults = await queries.searchMembers({ product: text });
      await sendSearchResults(ctx, productResults, `Product: "${text}"`);
      ctx.clearState();
      break;

    case 'search:service':
      const serviceResults = await queries.searchMembers({ service: text });
      await sendSearchResults(ctx, serviceResults, `Service: "${text}"`);
      ctx.clearState();
      break;

    // --- ADMIN BROADCAST FLOW ---
    case 'broadcast:message':
      if (text.length < 5) {
        return ctx.reply('⚠️ Broadcast message too short. Please enter message (min 5 chars):');
      }
      try {
        const members = await queries.getAllMembers();
        const approved = members.filter(m => m.status === 'approved');
        
        await ctx.reply(`📢 Sending broadcast message to ${approved.length} approved members...`, { reply_markup: { remove_keyboard: true } });
        
        let sentCount = 0;
        for (const m of approved) {
          try {
            await bot.telegram.sendMessage(
              m.telegram_id, 
              `📢 *MESSAGE FROM ROTARY ADMIN*\n\n${text}`, 
              { parse_mode: 'Markdown' }
            );
            sentCount++;
          } catch (e) {}
        }
        await ctx.reply(`✅ Broadcast complete. Successfully sent to ${sentCount} members.`, menus.backToHomeBtn());
        ctx.clearState();
      } catch (err) {
        console.error('Broadcast error:', err);
        await ctx.reply('⚠️ Broadcast failed.', menus.backToHomeBtn());
        ctx.clearState();
      }
      break;

    // --- EDIT PROFILE INFO FLOWS ---
    case 'edit_profile:fullName':
      if (text.length < 3) return ctx.reply('⚠️ Enter valid Full Name:');
      await queries.updateMember(ctx.from.id, { full_name: text });
      return finishProfileEdit(ctx);

    case 'edit_profile:clubName':
      if (text.length < 3) return ctx.reply('⚠️ Enter valid Club Name:');
      await queries.updateMember(ctx.from.id, { club_name: text });
      return finishProfileEdit(ctx);

    case 'edit_profile:companyName':
      if (text.length < 2) return ctx.reply('⚠️ Enter valid Company Name:');
      await queries.updateMember(ctx.from.id, { company_name: text });
      return finishProfileEdit(ctx);

    case 'edit_profile:products':
      if (text.length < 3) return ctx.reply('⚠️ Enter valid Products listing:');
      await queries.updateMember(ctx.from.id, { products: text });
      return finishProfileEdit(ctx);

    case 'edit_profile:services':
      if (text.length < 3) return ctx.reply('⚠️ Enter valid Services listing:');
      await queries.updateMember(ctx.from.id, { services: text });
      return finishProfileEdit(ctx);

    case 'edit_profile:city':
      if (text.length < 2) return ctx.reply('⚠️ Enter valid City:');
      await queries.updateMember(ctx.from.id, { city: text });
      return finishProfileEdit(ctx);

    default:
      // Direct message lookup by Member ID
      if (/^[rR]-\d{5}$/.test(text.toLowerCase())) {
        const formattedId = text.toUpperCase();
        const member = await queries.getMemberById(formattedId);
        if (member) {
          await sendDetailedMemberProfile(ctx, member);
        } else {
          await ctx.reply(`🔍 Member with ID "${formattedId}" not found.`, menus.backToHomeBtn());
        }
      } else {
        // Fallback
        const member = await queries.getMember(ctx.from.id);
        if (member && member.status === 'approved') {
          await ctx.reply('👋 Welcome back! Use the menu below to navigate:', menus.homeMenu(member.role));
        } else {
          await ctx.reply('Type /start to begin.');
        }
      }
      break;
  }
}

/**
 * PROCESS CALLBACK QUERIES FOR FLOWS
 */
async function handleFlowCallback(ctx, bot) {
  const queryData = ctx.callbackQuery.data;
  const state = ctx.getState();

  // Handle category selections
  if (queryData.startsWith('reg_cat_select:')) {
    const category = queryData.split(':')[1];
    ctx.session.data.businessCategory = category;
    ctx.setState('register:products');
    await ctx.answerCbQuery();
    return ctx.editMessageText(
      `Selected Category: *${category}*\n\n` +
      `👉 *Step 7:* List the *Products* your company manufactures/sells (e.g., Office laptops, custom packaging boxes):`,
      { parse_mode: 'Markdown' }
    );
  }

  if (queryData.startsWith('reg_cat:')) {
    const page = parseInt(queryData.split(':')[1], 10);
    const categories = await queries.getCategories();
    await ctx.answerCbQuery();
    return ctx.editMessageText(
      '👉 *Step 6:* Select your *Business Category* from the menu below:',
      {
        parse_mode: 'Markdown',
        ...menus.categoryPagination(categories, page, 'reg_cat')
      }
    );
  }

  // Edit Profile Category Select
  if (queryData.startsWith('edit_profile_cat_select:')) {
    const category = queryData.split(':')[1];
    await queries.updateMember(ctx.from.id, { business_category: category });
    await ctx.answerCbQuery();
    return finishProfileEdit(ctx, `Business category updated to *${category}*`);
  }

  if (queryData.startsWith('edit_profile_cat:')) {
    const page = parseInt(queryData.split(':')[1], 10);
    const categories = await queries.getCategories();
    await ctx.answerCbQuery();
    return ctx.editMessageText(
      '👉 Select your new *Business Category*:',
      {
        parse_mode: 'Markdown',
        ...menus.categoryPagination(categories, page, 'edit_profile_cat')
      }
    );
  }

  // Requirement Category Select
  if (queryData.startsWith('req_cat_select:')) {
    const category = queryData.split(':')[1];
    ctx.session.data.reqCategory = category;
    ctx.setState('requirement:budget');
    await ctx.answerCbQuery();
    return ctx.editMessageText(
      `Selected Category: *${category}*\n\n` +
      `👉 What is your *Budget* for this requirement? (e.g., "$1,500", "Under $5k", or "N/A"):`,
      { parse_mode: 'Markdown' }
    );
  }

  if (queryData.startsWith('req_cat:')) {
    const page = parseInt(queryData.split(':')[1], 10);
    const categories = await queries.getCategories();
    await ctx.answerCbQuery();
    return ctx.editMessageText(
      '👉 Select the matching *Business Category*:',
      {
        parse_mode: 'Markdown',
        ...menus.categoryPagination(categories, page, 'req_cat')
      }
    );
  }

  // Skip Profile Photo callback
  if (queryData === 'reg_skip_photo') {
    ctx.session.data.profilePhoto = null;
    await ctx.answerCbQuery();
    try {
      const pendingMember = await queries.registerMember(ctx.from.id, ctx.session.data);
      await ctx.reply(
        `🎉 *Registration Successful!*\n\n` +
        `👤 *Name:* ${pendingMember.full_name}\n` +
        `🪪 *Rotary ID:* ${pendingMember.member_id}\n\n` +
        `📋 Your registration is pending administrator approval. We will notify you once approved!`,
        { parse_mode: 'Markdown' }
      );
      
      // Notify Admin
      notifications.notifyNewRegistration(bot, pendingMember);
      ctx.clearState();
    } catch (e) {
      console.error(e);
      await ctx.reply('⚠️ Error finishing registration. Type /start to retry.');
      ctx.clearState();
    }
  }
}

/**
 * PROCESS PHOTO UPLOADS IN FLOWS
 */
async function handleFlowPhoto(ctx, bot) {
  const state = ctx.getState();
  
  if (state === 'register:profilePhoto') {
    const photoId = ctx.message.photo[ctx.message.photo.length - 1].file_id;
    ctx.session.data.profilePhoto = photoId;
    
    try {
      const pendingMember = await queries.registerMember(ctx.from.id, ctx.session.data);
      await ctx.reply(
        `🎉 *Registration Successful!*\n\n` +
        `👤 *Name:* ${pendingMember.full_name}\n` +
        `🪪 *Rotary ID:* ${pendingMember.member_id}\n\n` +
        `📋 Your registration is pending administrator approval. We will notify you once approved!`,
        { parse_mode: 'Markdown', reply_markup: { remove_keyboard: true } }
      );
      
      // Notify Admin
      notifications.notifyNewRegistration(bot, pendingMember);
      ctx.clearState();
    } catch (e) {
      console.error(e);
      await ctx.reply('⚠️ Error finishing registration. Type /start to retry.', { reply_markup: { remove_keyboard: true } });
      ctx.clearState();
    }
  } else if (state === 'upload:companyLogo') {
    const photoId = ctx.message.photo[ctx.message.photo.length - 1].file_id;
    try {
      await queries.updateMember(ctx.from.id, { company_logo: photoId });
      await ctx.reply('✅ Company Logo updated successfully!', { reply_markup: { remove_keyboard: true } });
      const member = await queries.getMember(ctx.from.id);
      await ctx.reply('Profile Updated.', menus.homeMenu(member.role));
      ctx.clearState();
    } catch (err) {
      await ctx.reply('⚠️ Failed to save company logo.', menus.backToHomeBtn());
      ctx.clearState();
    }
  } else {
    await ctx.reply('⚠️ Unexpected photo upload.');
  }
}

/**
 * PROCESS DOCUMENT UPLOADS IN FLOWS
 */
async function handleFlowDocument(ctx, bot) {
  const state = ctx.getState();

  if (state === 'upload:brochurePdf') {
    const doc = ctx.message.document;
    if (doc.mime_type !== 'application/pdf') {
      return ctx.reply('⚠️ Please upload a valid PDF document brochure:');
    }
    const fileId = doc.file_id;
    try {
      await queries.updateMember(ctx.from.id, { brochure_pdf: fileId });
      await ctx.reply('✅ Business brochure PDF uploaded successfully!', { reply_markup: { remove_keyboard: true } });
      const member = await queries.getMember(ctx.from.id);
      await ctx.reply('Profile Updated.', menus.homeMenu(member.role));
      ctx.clearState();
    } catch (err) {
      await ctx.reply('⚠️ Failed to save brochure.', menus.backToHomeBtn());
      ctx.clearState();
    }
  } else {
    await ctx.reply('⚠️ Unexpected document upload.');
  }
}

/**
 * HELPER: Profile Edit Finisher
 */
async function finishProfileEdit(ctx, customMsg = '') {
  const member = await queries.getMember(ctx.from.id);
  const msg = customMsg || '✅ *Profile details updated successfully!*';
  await ctx.reply(msg, { parse_mode: 'Markdown', reply_markup: { remove_keyboard: true } });
  await ctx.reply('Use the menu to navigate:', menus.homeMenu(member.role));
  ctx.clearState();
}

/**
 * HELPER: Send member list search results
 */
async function sendSearchResults(ctx, results, queryTitle) {
  if (results.length === 0) {
    return ctx.reply(`🔍 No approved members found matching search: *${queryTitle}*`, { parse_mode: 'Markdown', ...menus.backToHomeBtn() });
  }

  let text = `🔍 *Search Results for ${queryTitle}:*\n\n`;
  results.forEach((m, idx) => {
    text += `${idx + 1}. *${m.full_name}* (${m.company_name})\n` +
            `📂 *Cat:* ${m.business_category} | 🏙️ *City:* ${m.city}\n` +
            `⭐ Trust Score: ${m.trust_score || '5.0'} / 5.0\n` +
            `🪪 ID: \`${m.member_id}\`\n\n`;
  });
  text += `👉 Click on the unique Member ID to copy it, or type /start to go to main menu.`;

  await ctx.reply(text, { parse_mode: 'Markdown', ...menus.backToHomeBtn() });
}

/**
 * HELPER: Display detailed member profile
 */
async function sendDetailedMemberProfile(ctx, member) {
  const formattedMsg =
    `👤 *ROTARY MEMBER PROFILE*\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `🪪 *Member ID:* ${member.member_id}\n` +
    `👤 *Name:* ${member.full_name}\n` +
    `⚙️ *Club:* ${member.club_name}\n\n` +
    `🏢 *Company:* ${member.company_name}\n` +
    `📂 *Category:* ${member.business_category}\n` +
    `🏙️ *City:* ${member.city}\n\n` +
    `📦 *Products:* \n${member.products}\n\n` +
    `🛠️ *Services:* \n${member.services}\n\n` +
    `⭐ *Trust Score:* ${member.trust_score || '5.0'}/5.0\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `📞 *Mobile:* ${member.mobile_number}\n` +
    `✉️ *Email:* ${member.email}`;

  const profileButtons = [
    [
      Markup.button.callback('🤝 Give Referral', `flow_referral_start:${member.telegram_id}`),
      Markup.button.callback('⭐ Rate Member', `flow_review_start:${member.telegram_id}`)
    ]
  ];

  // If there is a brochure PDF
  if (member.brochure_pdf) {
    profileButtons.push([Markup.button.callback('📄 View Brochure PDF', `view_brochure:${member.telegram_id}`)]);
  }

  profileButtons.push([Markup.button.callback('🏠 Back to Home', 'menu_home')]);

  const keyboard = Markup.inlineKeyboard(profileButtons);

  // If there is a company logo or profile photo, send that first
  if (member.company_logo) {
    try {
      return await ctx.replyWithPhoto(member.company_logo, {
        caption: formattedMsg,
        parse_mode: 'Markdown',
        ...keyboard
      });
    } catch (e) {}
  }

  if (member.profile_photo) {
    try {
      return await ctx.replyWithPhoto(member.profile_photo, {
        caption: formattedMsg,
        parse_mode: 'Markdown',
        ...keyboard
      });
    } catch (e) {}
  }

  // Fallback to text message
  await ctx.reply(formattedMsg, { parse_mode: 'Markdown', ...keyboard });
}

module.exports = {
  startRegistration,
  handleFlowMessage,
  handleFlowCallback,
  handleFlowPhoto,
  handleFlowDocument,
  sendDetailedMemberProfile
};
