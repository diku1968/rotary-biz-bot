const { getDB } = require('./client');

/**
 * Session Operations
 */
async function getSession(telegramId) {
  try {
    const db = getDB();
    const session = await db.collection('sessions').findOne({ telegram_id: telegramId });
    return session ? session.session_data : {};
  } catch (error) {
    console.error(`Error getting session for ${telegramId}:`, error);
    return {};
  }
}

async function saveSession(telegramId, sessionData) {
  const db = getDB();
  const result = await db.collection('sessions').updateOne(
    { telegram_id: telegramId },
    {
      $set: {
        session_data: sessionData,
        updated_at: new Date()
      }
    },
    { upsert: true }
  );
  if (!result.acknowledged) {
    throw new Error(`Failed to save session for telegram_id: ${telegramId}`);
  }
}

/**
 * Member Operations
 */
async function getMember(telegramId) {
  const db = getDB();
  return await db.collection('members').findOne({ telegram_id: telegramId });
}

async function getMemberById(memberId) {
  const db = getDB();
  return await db.collection('members').findOne({ member_id: memberId });
}

async function generateUniqueMemberId() {
  let isUnique = false;
  let memberId = '';
  const db = getDB();
  
  while (!isUnique) {
    const randomNum = Math.floor(10000 + Math.random() * 90000); // 5 digit number
    memberId = `R-${randomNum}`;
    
    const count = await db.collection('members').countDocuments({ member_id: memberId });
    if (count === 0) {
      isUnique = true;
    }
  }
  
  return memberId;
}

async function registerMember(telegramId, memberData) {
  const db = getDB();
  const memberId = await generateUniqueMemberId();
  
  // First member is automatically super_admin for bootstrap purposes
  const count = await db.collection('members').countDocuments();
  const role = (count === 0) ? 'super_admin' : 'member';
  const status = (count === 0) ? 'approved' : 'pending';

  const newMember = {
    telegram_id: telegramId,
    member_id: memberId,
    full_name: memberData.fullName,
    club_name: memberData.clubName,
    mobile_number: memberData.mobileNumber,
    email: memberData.email,
    company_name: memberData.companyName,
    business_category: memberData.businessCategory,
    products: memberData.products,
    services: memberData.services,
    city: memberData.city,
    profile_photo: memberData.profilePhoto || null,
    company_logo: null,
    brochure_pdf: null,
    role: role,
    status: status,
    trust_score: 5.00,
    created_at: new Date()
  };

  const result = await db.collection('members').insertOne(newMember);
  if (!result.acknowledged) {
    throw new Error('Failed to register member');
  }
  return newMember;
}

async function updateMember(telegramId, updateData) {
  const db = getDB();
  await db.collection('members').updateOne(
    { telegram_id: telegramId },
    { $set: updateData }
  );
  return await getMember(telegramId);
}

async function updateMemberStatus(telegramId, status) {
  const db = getDB();
  await db.collection('members').updateOne(
    { telegram_id: telegramId },
    { $set: { status } }
  );
  return await getMember(telegramId);
}

async function getPendingMembers() {
  const db = getDB();
  return await db.collection('members')
    .find({ status: 'pending' })
    .sort({ created_at: 1 })
    .toArray();
}

async function getAllMembers() {
  const db = getDB();
  return await db.collection('members')
    .find({})
    .sort({ full_name: 1 })
    .toArray();
}

async function getMembersByCategory(category) {
  const db = getDB();
  return await db.collection('members')
    .find({ business_category: category, status: 'approved' })
    .sort({ full_name: 1 })
    .toArray();
}

async function searchMembers({ category, companyName, product, service, city }) {
  const db = getDB();
  const query = { status: 'approved' };

  if (category) {
    query.business_category = category;
  }
  if (city) {
    query.city = { $regex: city, $options: 'i' };
  }
  if (companyName) {
    query.company_name = { $regex: companyName, $options: 'i' };
  }
  
  let results = await db.collection('members')
    .find(query)
    .sort({ trust_score: -1 })
    .toArray();
  
  // Client side keyword filtering for products and services
  if (product) {
    results = results.filter(m => 
      m.products.toLowerCase().includes(product.toLowerCase()) ||
      m.company_name.toLowerCase().includes(product.toLowerCase())
    );
  }
  if (service) {
    results = results.filter(m => 
      m.services.toLowerCase().includes(service.toLowerCase())
    );
  }

  return results;
}

/**
 * Category Operations
 */
async function getCategories() {
  const db = getDB();
  const list = await db.collection('categories')
    .find({})
    .sort({ name: 1 })
    .toArray();
  return list.map(c => c.name);
}

/**
 * Requirements Operations
 */
async function createRequirement(telegramId, reqData) {
  const db = getDB();
  const reqObj = {
    id: new require('mongodb').ObjectId().toString(),
    member_id: telegramId,
    title: reqData.title,
    description: reqData.description,
    budget: reqData.budget || 'N/A',
    category: reqData.category,
    required_date: new Date(reqData.requiredDate),
    status: 'open',
    created_at: new Date()
  };

  const result = await db.collection('requirements').insertOne(reqObj);
  if (!result.acknowledged) {
    throw new Error('Failed to create requirement');
  }
  return reqObj;
}

async function getRequirement(id) {
  const db = getDB();
  const req = await db.collection('requirements').findOne({ id });
  if (!req) return null;

  const member = await db.collection('members').findOne({ telegram_id: req.member_id });
  req.members = member || { full_name: 'Deleted Member', company_name: 'N/A', telegram_id: req.member_id, mobile_number: '' };
  return req;
}

async function getMyRequirements(telegramId) {
  const db = getDB();
  return await db.collection('requirements')
    .find({ member_id: telegramId })
    .sort({ created_at: -1 })
    .toArray();
}

async function updateRequirementStatus(id, status) {
  const db = getDB();
  await db.collection('requirements').updateOne(
    { id },
    { $set: { status } }
  );
  return await getRequirement(id);
}

async function getActiveRequirements() {
  const db = getDB();
  const list = await db.collection('requirements')
    .find({ status: 'open' })
    .sort({ created_at: -1 })
    .toArray();

  for (const req of list) {
    const member = await db.collection('members').findOne({ telegram_id: req.member_id });
    req.members = member || { full_name: 'Deleted Member', company_name: 'N/A' };
  }
  return list;
}

/**
 * Quote Operations
 */
async function createQuote(bidderId, quoteData) {
  const db = getDB();
  const query = { requirement_id: quoteData.requirementId, bidder_id: bidderId };
  
  const updateObj = {
    $set: {
      price: parseFloat(quoteData.price),
      delivery_time: quoteData.deliveryTime,
      terms: quoteData.terms,
      status: 'pending',
      updated_at: new Date()
    },
    $setOnInsert: {
      id: new require('mongodb').ObjectId().toString(),
      created_at: new Date()
    }
  };

  const result = await db.collection('quotes').updateOne(query, updateObj, { upsert: true });
  if (!result.acknowledged) {
    throw new Error('Failed to create/update quote');
  }
  return await db.collection('quotes').findOne(query);
}

async function getQuotesForRequirement(requirementId) {
  const db = getDB();
  const list = await db.collection('quotes')
    .find({ requirement_id: requirementId })
    .sort({ price: 1 })
    .toArray();

  for (const q of list) {
    const member = await db.collection('members').findOne({ telegram_id: q.bidder_id });
    q.members = member || { full_name: 'Deleted Member', company_name: 'N/A', trust_score: 5.0, mobile_number: '' };
  }
  return list;
}

async function getMyQuotes(telegramId) {
  const db = getDB();
  const list = await db.collection('quotes')
    .find({ bidder_id: telegramId })
    .sort({ created_at: -1 })
    .toArray();

  for (const q of list) {
    const req = await db.collection('requirements').findOne({ id: q.requirement_id });
    q.requirements = req || { title: 'Deleted Requirement', status: 'closed' };
  }
  return list;
}

async function updateQuoteStatus(id, status) {
  const db = getDB();
  await db.collection('quotes').updateOne(
    { id },
    { $set: { status } }
  );
  return await db.collection('quotes').findOne({ id });
}

/**
 * Referral Operations
 */
async function createReferral(referrerId, referralData) {
  const db = getDB();
  const refObj = {
    id: new require('mongodb').ObjectId().toString(),
    referrer_id: referrerId,
    referee_id: referralData.refereeId,
    customer_name: referralData.customerName,
    customer_mobile: referralData.customerMobile,
    requirement_details: referralData.requirementDetails,
    status: 'new',
    business_generated: 0.00,
    created_at: new Date()
  };

  const result = await db.collection('referrals').insertOne(refObj);
  if (!result.acknowledged) {
    throw new Error('Failed to create referral');
  }
  return refObj;
}

async function getMySentReferrals(telegramId) {
  const db = getDB();
  const list = await db.collection('referrals')
    .find({ referrer_id: telegramId })
    .sort({ created_at: -1 })
    .toArray();

  for (const ref of list) {
    const member = await db.collection('members').findOne({ telegram_id: ref.referee_id });
    ref.referee = member || { full_name: 'Deleted Member', company_name: 'N/A' };
  }
  return list;
}

async function getMyReceivedReferrals(telegramId) {
  const db = getDB();
  const list = await db.collection('referrals')
    .find({ referee_id: telegramId })
    .sort({ created_at: -1 })
    .toArray();

  for (const ref of list) {
    const member = await db.collection('members').findOne({ telegram_id: ref.referrer_id });
    ref.referrer = member || { full_name: 'Deleted Member', company_name: 'N/A' };
  }
  return list;
}

async function getReferral(id) {
  const db = getDB();
  const ref = await db.collection('referrals').findOne({ id });
  if (!ref) return null;

  ref.referrer = (await db.collection('members').findOne({ telegram_id: ref.referrer_id })) || { full_name: 'Deleted Member', company_name: 'N/A', telegram_id: ref.referrer_id };
  ref.referee = (await db.collection('members').findOne({ telegram_id: ref.referee_id })) || { full_name: 'Deleted Member', company_name: 'N/A', telegram_id: ref.referee_id };
  return ref;
}

async function updateReferralStatus(id, status, businessGenerated = 0.00) {
  const db = getDB();
  await db.collection('referrals').updateOne(
    { id },
    {
      $set: {
        status,
        business_generated: parseFloat(businessGenerated || 0)
      }
    }
  );
  return await getReferral(id);
}

/**
 * Offer Operations
 */
async function createOffer(telegramId, offerData) {
  const db = getDB();
  const offerObj = {
    id: new require('mongodb').ObjectId().toString(),
    member_id: telegramId,
    title: offerData.title,
    description: offerData.description,
    discount: offerData.discount || 'N/A',
    promo_code: offerData.promoCode || 'N/A',
    expires_at: offerData.expiresAt ? new Date(offerData.expiresAt) : null,
    created_at: new Date()
  };

  const result = await db.collection('offers').insertOne(offerObj);
  if (!result.acknowledged) {
    throw new Error('Failed to create offer');
  }
  return offerObj;
}

async function getActiveOffers() {
  const db = getDB();
  const today = new Date();
  
  // Find offers that haven't expired or don't have an expiry date
  const query = {
    $or: [
      { expires_at: { $gte: today } },
      { expires_at: null }
    ]
  };

  const list = await db.collection('offers')
    .find(query)
    .sort({ created_at: -1 })
    .toArray();

  for (const o of list) {
    const member = await db.collection('members').findOne({ telegram_id: o.member_id });
    o.members = member || { full_name: 'Deleted Member', company_name: 'N/A', mobile_number: '' };
  }
  return list;
}

async function getMyOffers(telegramId) {
  const db = getDB();
  return await db.collection('offers')
    .find({ member_id: telegramId })
    .sort({ created_at: -1 })
    .toArray();
}

/**
 * Review & Ratings Operations
 */
async function addReview(reviewerId, reviewData) {
  const db = getDB();
  const reviewObj = {
    id: new require('mongodb').ObjectId().toString(),
    reviewer_id: reviewerId,
    reviewee_id: reviewData.revieweeId,
    rating: parseInt(reviewData.rating, 10),
    review_text: reviewData.reviewText,
    created_at: new Date()
  };

  const result = await db.collection('reviews').insertOne(reviewObj);
  if (!result.acknowledged) {
    throw new Error('Failed to add review');
  }

  // Recalculate trust score for reviewee (corresponds to trigger recalculate_trust_score in SQL)
  try {
    const pipeline = [
      { $match: { reviewee_id: reviewData.revieweeId } },
      { $group: { _id: null, avgRating: { $avg: '$rating' } } }
    ];
    const aggResult = await db.collection('reviews').aggregate(pipeline).toArray();
    const avgRating = aggResult.length > 0 ? parseFloat(aggResult[0].avgRating.toFixed(2)) : 5.00;

    await db.collection('members').updateOne(
      { telegram_id: reviewData.revieweeId },
      { $set: { trust_score: avgRating } }
    );
  } catch (err) {
    console.error(`Error recalculating trust score for reviewee ${reviewData.revieweeId}:`, err);
  }

  return reviewObj;
}

async function getMemberReviews(telegramId) {
  const db = getDB();
  const list = await db.collection('reviews')
    .find({ reviewee_id: telegramId })
    .sort({ created_at: -1 })
    .toArray();

  for (const r of list) {
    const member = await db.collection('members').findOne({ telegram_id: r.reviewer_id });
    r.reviewer = member || { full_name: 'Deleted Member', company_name: 'N/A' };
  }
  return list;
}

/**
 * Statistics operations
 */
async function getMemberStats(telegramId) {
  const db = getDB();
  
  // Total referrals given
  const referralsGiven = await db.collection('referrals').countDocuments({ referrer_id: telegramId });

  // Total referrals received
  const referralsReceived = await db.collection('referrals').countDocuments({ referee_id: telegramId });

  // Referrals won (business generated)
  const wonReferrals = await db.collection('referrals')
    .find({ referee_id: telegramId, status: 'won' })
    .toArray();

  const businessGenerated = wonReferrals.reduce((sum, r) => sum + Number(r.business_generated || 0), 0);

  // Total requirements posted
  const requirementsPosted = await db.collection('requirements').countDocuments({ member_id: telegramId });

  // Total quotes submitted
  const quotesSubmitted = await db.collection('quotes').countDocuments({ bidder_id: telegramId });

  return {
    referralsGiven,
    referralsReceived,
    businessGenerated,
    requirementsPosted,
    quotesSubmitted
  };
}

/**
 * Admin Reports Operations (Clean abstractions replacement for raw SQL queries)
 */
async function getAllReferrals() {
  const db = getDB();
  const list = await db.collection('referrals').find({}).toArray();
  for (const ref of list) {
    ref.referrer = (await db.collection('members').findOne({ telegram_id: ref.referrer_id })) || { full_name: 'Deleted Member', company_name: 'N/A' };
    ref.referee = (await db.collection('members').findOne({ telegram_id: ref.referee_id })) || { full_name: 'Deleted Member', company_name: 'N/A' };
  }
  return list;
}

async function getAllRequirements() {
  const db = getDB();
  const list = await db.collection('requirements').find({}).toArray();
  for (const req of list) {
    req.members = (await db.collection('members').findOne({ telegram_id: req.member_id })) || { full_name: 'Deleted Member', company_name: 'N/A' };
  }
  return list;
}

async function getWonReferrals() {
  const db = getDB();
  const list = await db.collection('referrals').find({ status: 'won' }).toArray();
  for (const ref of list) {
    ref.referrer = (await db.collection('members').findOne({ telegram_id: ref.referrer_id })) || { full_name: 'Deleted Member', company_name: 'N/A' };
    ref.referee = (await db.collection('members').findOne({ telegram_id: ref.referee_id })) || { full_name: 'Deleted Member', company_name: 'N/A' };
  }
  return list;
}

module.exports = {
  // Session
  getSession,
  saveSession,
  // Members
  getMember,
  getMemberById,
  registerMember,
  updateMember,
  updateMemberStatus,
  getPendingMembers,
  getAllMembers,
  getMembersByCategory,
  searchMembers,
  // Categories
  getCategories,
  // Requirements
  createRequirement,
  getRequirement,
  getMyRequirements,
  updateRequirementStatus,
  getActiveRequirements,
  // Quotes
  createQuote,
  getQuotesForRequirement,
  getMyQuotes,
  updateQuoteStatus,
  // Referrals
  createReferral,
  getMySentReferrals,
  getMyReceivedReferrals,
  getReferral,
  updateReferralStatus,
  // Offers
  createOffer,
  getActiveOffers,
  getMyOffers,
  // Reviews
  addReview,
  getMemberReviews,
  // Stats
  getMemberStats,
  // Admin Reports
  getAllReferrals,
  getAllRequirements,
  getWonReferrals
};
