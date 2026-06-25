const supabase = require('./client');

/**
 * Session Operations
 */
async function getSession(telegramId) {
  const { data, error } = await supabase
    .from('sessions')
    .select('session_data')
    .eq('telegram_id', telegramId)
    .single();

  if (error) {
    if (error.code === 'PGRST116') { // Record not found
      return {};
    }
    console.error(`Error getting session for ${telegramId}:`, error);
    return {};
  }
  return data.session_data || {};
}

async function saveSession(telegramId, sessionData) {
  const { error } = await supabase
    .from('sessions')
    .upsert({
      telegram_id: telegramId,
      session_data: sessionData,
      updated_at: new Date().toISOString()
    }, { onConflict: 'telegram_id' });

  if (error) {
    console.error(`Error saving session for ${telegramId}:`, error);
    throw error;
  }
}

/**
 * Member Operations
 */
async function getMember(telegramId) {
  const { data, error } = await supabase
    .from('members')
    .select('*')
    .eq('telegram_id', telegramId)
    .single();

  if (error) {
    if (error.code === 'PGRST116') return null;
    console.error(`Error getting member ${telegramId}:`, error);
    return null;
  }
  return data;
}

async function getMemberById(memberId) {
  const { data, error } = await supabase
    .from('members')
    .select('*')
    .eq('member_id', memberId)
    .single();

  if (error) {
    if (error.code === 'PGRST116') return null;
    console.error(`Error getting member by id ${memberId}:`, error);
    return null;
  }
  return data;
}

async function generateUniqueMemberId() {
  let isUnique = false;
  let memberId = '';
  
  while (!isUnique) {
    const randomNum = Math.floor(10000 + Math.random() * 90000); // 5 digit number
    memberId = `R-${randomNum}`;
    
    const { count, error } = await supabase
      .from('members')
      .select('member_id', { count: 'exact', head: true })
      .eq('member_id', memberId);

    if (error) {
      console.error('Error checking member ID uniqueness:', error);
      throw error;
    }
    
    if (count === 0) {
      isUnique = true;
    }
  }
  
  return memberId;
}

async function registerMember(telegramId, memberData) {
  const memberId = await generateUniqueMemberId();
  
  // First member is automatically super_admin for bootstrap purposes
  const { count } = await supabase
    .from('members')
    .select('telegram_id', { count: 'exact', head: true });
    
  const role = (count === 0) ? 'super_admin' : 'member';
  const status = (count === 0) ? 'approved' : 'pending';

  const { data, error } = await supabase
    .from('members')
    .insert({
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
      role: role,
      status: status,
      trust_score: 5.00
    })
    .select()
    .single();

  if (error) {
    console.error('Error registering member:', error);
    throw error;
  }
  return data;
}

async function updateMember(telegramId, updateData) {
  const { data, error } = await supabase
    .from('members')
    .update(updateData)
    .eq('telegram_id', telegramId)
    .select()
    .single();

  if (error) {
    console.error(`Error updating member ${telegramId}:`, error);
    throw error;
  }
  return data;
}

async function updateMemberStatus(telegramId, status) {
  const { data, error } = await supabase
    .from('members')
    .update({ status })
    .eq('telegram_id', telegramId)
    .select()
    .single();

  if (error) {
    console.error(`Error updating member status ${telegramId}:`, error);
    throw error;
  }
  return data;
}

async function getPendingMembers() {
  const { data, error } = await supabase
    .from('members')
    .select('*')
    .eq('status', 'pending')
    .order('created_at', { ascending: true });

  if (error) {
    console.error('Error getting pending members:', error);
    return [];
  }
  return data;
}

async function getAllMembers() {
  const { data, error } = await supabase
    .from('members')
    .select('*')
    .order('full_name', { ascending: true });

  if (error) {
    console.error('Error getting all members:', error);
    return [];
  }
  return data;
}

async function getMembersByCategory(category) {
  const { data, error } = await supabase
    .from('members')
    .select('*')
    .eq('business_category', category)
    .eq('status', 'approved')
    .order('full_name', { ascending: true });

  if (error) {
    console.error(`Error getting members in category ${category}:`, error);
    return [];
  }
  return data;
}

async function searchMembers({ category, companyName, product, service, city }) {
  let query = supabase
    .from('members')
    .select('*')
    .eq('status', 'approved');

  if (category) {
    query = query.eq('business_category', category);
  }
  if (city) {
    query = query.ilike('city', `%${city}%`);
  }
  if (companyName) {
    query = query.ilike('company_name', `%${companyName}%`);
  }
  
  const { data, error } = await query.order('trust_score', { ascending: false });
  
  if (error) {
    console.error('Error searching members:', error);
    return [];
  }

  // Client side keyword filtering for products and services for maximum flexibility
  let results = data;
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
  const { data, error } = await supabase
    .from('categories')
    .select('name')
    .order('name', { ascending: true });

  if (error) {
    console.error('Error fetching categories:', error);
    return [];
  }
  return data.map(c => c.name);
}

/**
 * Requirements Operations
 */
async function createRequirement(telegramId, reqData) {
  const { data, error } = await supabase
    .from('requirements')
    .insert({
      member_id: telegramId,
      title: reqData.title,
      description: reqData.description,
      budget: reqData.budget || 'N/A',
      category: reqData.category,
      required_date: reqData.requiredDate,
      status: 'open'
    })
    .select()
    .single();

  if (error) {
    console.error('Error creating requirement:', error);
    throw error;
  }
  return data;
}

async function getRequirement(id) {
  const { data, error } = await supabase
    .from('requirements')
    .select('*, members(full_name, company_name, telegram_id, mobile_number)')
    .eq('id', id)
    .single();

  if (error) {
    console.error(`Error getting requirement ${id}:`, error);
    return null;
  }
  return data;
}

async function getMyRequirements(telegramId) {
  const { data, error } = await supabase
    .from('requirements')
    .select('*')
    .eq('member_id', telegramId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error(`Error getting my requirements for ${telegramId}:`, error);
    return [];
  }
  return data;
}

async function updateRequirementStatus(id, status) {
  const { data, error } = await supabase
    .from('requirements')
    .update({ status })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    console.error(`Error updating requirement ${id}:`, error);
    throw error;
  }
  return data;
}

async function getActiveRequirements() {
  const { data, error } = await supabase
    .from('requirements')
    .select('*, members(full_name, company_name)')
    .eq('status', 'open')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error getting active requirements:', error);
    return [];
  }
  return data;
}

/**
 * Quote Operations
 */
async function createQuote(bidderId, quoteData) {
  const { data, error } = await supabase
    .from('quotes')
    .upsert({
      requirement_id: quoteData.requirementId,
      bidder_id: bidderId,
      price: parseFloat(quoteData.price),
      delivery_time: quoteData.deliveryTime,
      terms: quoteData.terms,
      status: 'pending'
    }, { onConflict: 'requirement_id, bidder_id' })
    .select()
    .single();

  if (error) {
    console.error('Error creating/updating quote:', error);
    throw error;
  }
  return data;
}

async function getQuotesForRequirement(requirementId) {
  const { data, error } = await supabase
    .from('quotes')
    .select('*, members(full_name, company_name, trust_score, mobile_number)')
    .eq('requirement_id', requirementId)
    .order('price', { ascending: true });

  if (error) {
    console.error(`Error getting quotes for requirement ${requirementId}:`, error);
    return [];
  }
  return data;
}

async function getMyQuotes(telegramId) {
  const { data, error } = await supabase
    .from('quotes')
    .select('*, requirements(title, status)')
    .eq('bidder_id', telegramId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error(`Error getting quotes for ${telegramId}:`, error);
    return [];
  }
  return data;
}

async function updateQuoteStatus(id, status) {
  const { data, error } = await supabase
    .from('quotes')
    .update({ status })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    console.error(`Error updating quote ${id}:`, error);
    throw error;
  }
  return data;
}

/**
 * Referral Operations
 */
async function createReferral(referrerId, referralData) {
  const { data, error } = await supabase
    .from('referrals')
    .insert({
      referrer_id: referrerId,
      referee_id: referralData.refereeId,
      customer_name: referralData.customerName,
      customer_mobile: referralData.customerMobile,
      requirement_details: referralData.requirementDetails,
      status: 'new',
      business_generated: 0.00
    })
    .select()
    .single();

  if (error) {
    console.error('Error creating referral:', error);
    throw error;
  }
  return data;
}

async function getMySentReferrals(telegramId) {
  const { data, error } = await supabase
    .from('referrals')
    .select('*, referee:members!referee_id(full_name, company_name)')
    .eq('referrer_id', telegramId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error(`Error getting sent referrals for ${telegramId}:`, error);
    return [];
  }
  return data;
}

async function getMyReceivedReferrals(telegramId) {
  const { data, error } = await supabase
    .from('referrals')
    .select('*, referrer:members!referrer_id(full_name, company_name)')
    .eq('referee_id', telegramId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error(`Error getting received referrals for ${telegramId}:`, error);
    return [];
  }
  return data;
}

async function getReferral(id) {
  const { data, error } = await supabase
    .from('referrals')
    .select('*, referrer:members!referrer_id(full_name, company_name, telegram_id), referee:members!referee_id(full_name, company_name, telegram_id)')
    .eq('id', id)
    .single();

  if (error) {
    console.error(`Error getting referral ${id}:`, error);
    return null;
  }
  return data;
}

async function updateReferralStatus(id, status, businessGenerated = 0.00) {
  const { data, error } = await supabase
    .from('referrals')
    .update({
      status,
      business_generated: parseFloat(businessGenerated || 0)
    })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    console.error(`Error updating referral ${id}:`, error);
    throw error;
  }
  return data;
}

/**
 * Offer Operations
 */
async function createOffer(telegramId, offerData) {
  const { data, error } = await supabase
    .from('offers')
    .insert({
      member_id: telegramId,
      title: offerData.title,
      description: offerData.description,
      discount: offerData.discount || 'N/A',
      promo_code: offerData.promoCode || 'N/A',
      expires_at: offerData.expiresAt || null
    })
    .select()
    .single();

  if (error) {
    console.error('Error creating offer:', error);
    throw error;
  }
  return data;
}

async function getActiveOffers() {
  // Select offers that have not expired yet
  const today = new Date().toISOString().split('T')[0];
  const { data, error } = await supabase
    .from('offers')
    .select('*, members(full_name, company_name)')
    .or(`expires_at.gte.${today},expires_at.is.null`)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error getting active offers:', error);
    return [];
  }
  return data;
}

async function getMyOffers(telegramId) {
  const { data, error } = await supabase
    .from('offers')
    .select('*')
    .eq('member_id', telegramId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error(`Error getting my offers for ${telegramId}:`, error);
    return [];
  }
  return data;
}

/**
 * Review & Ratings Operations
 */
async function addReview(reviewerId, reviewData) {
  const { data, error } = await supabase
    .from('reviews')
    .insert({
      reviewer_id: reviewerId,
      reviewee_id: reviewData.revieweeId,
      rating: parseInt(reviewData.rating, 10),
      review_text: reviewData.reviewText
    })
    .select()
    .single();

  if (error) {
    console.error('Error adding review:', error);
    throw error;
  }
  return data;
}

async function getMemberReviews(telegramId) {
  const { data, error } = await supabase
    .from('reviews')
    .select('*, reviewer:members!reviewer_id(full_name, company_name)')
    .eq('reviewee_id', telegramId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error(`Error getting reviews for ${telegramId}:`, error);
    return [];
  }
  return data;
}

/**
 * Statistics operations
 */
async function getMemberStats(telegramId) {
  // Total referrals given
  const { count: referralsGiven } = await supabase
    .from('referrals')
    .select('id', { count: 'exact', head: true })
    .eq('referrer_id', telegramId);

  // Total referrals received
  const { count: referralsReceived } = await supabase
    .from('referrals')
    .select('id', { count: 'exact', head: true })
    .eq('referee_id', telegramId);

  // Referrals won (business generated)
  const { data: wonReferrals } = await supabase
    .from('referrals')
    .select('business_generated')
    .eq('referee_id', telegramId)
    .eq('status', 'won');

  const businessGenerated = (wonReferrals || []).reduce((sum, r) => sum + Number(r.business_generated || 0), 0);

  // Total requirements posted
  const { count: requirementsPosted } = await supabase
    .from('requirements')
    .select('id', { count: 'exact', head: true })
    .eq('member_id', telegramId);

  // Total quotes submitted
  const { count: quotesSubmitted } = await supabase
    .from('quotes')
    .select('id', { count: 'exact', head: true })
    .eq('bidder_id', telegramId);

  return {
    referralsGiven: referralsGiven || 0,
    referralsReceived: referralsReceived || 0,
    businessGenerated: businessGenerated || 0,
    requirementsPosted: requirementsPosted || 0,
    quotesSubmitted: quotesSubmitted || 0
  };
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
  getMemberStats
};
