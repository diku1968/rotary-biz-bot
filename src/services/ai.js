const queries = require('../database/queries');

// List of common stopwords to filter out from search queries
const STOPWORDS = new Set([
  'need', 'looking', 'for', 'urgent', 'urgently', 'require', 'required', 'want', 'wanted',
  'please', 'help', 'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
  'with', 'by', 'about', 'as', 'of', 'from', 'is', 'are', 'was', 'were', 'be', 'been',
  'have', 'has', 'had', 'do', 'does', 'did', 'some', 'any', 'my', 'your', 'our', 'their'
]);

/**
 * Tokenizes and cleans text to extract relevant keywords
 */
function extractKeywords(text) {
  if (!text) return [];
  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ') // Replace punctuation with space
    .split(/\s+/)
    .filter(word => word.length > 2 && !STOPWORDS.has(word));
}

/**
 * Matches a requirement against all approved members
 * Returns an array of members with relevance scores, sorted highest to lowest
 */
async function findMatchingMembers(requirement) {
  try {
    const members = await queries.getAllMembers();
    const approvedMembers = members.filter(m => m.status === 'approved');

    const reqKeywords = extractKeywords(`${requirement.title} ${requirement.description}`);
    const reqCategory = requirement.category ? requirement.category.toLowerCase() : '';

    const scoredMembers = approvedMembers.map(member => {
      let score = 0;
      const memberCategory = member.business_category ? member.business_category.toLowerCase() : '';
      const companyName = member.company_name ? member.company_name.toLowerCase() : '';
      const products = member.products ? member.products.toLowerCase() : '';
      const services = member.services ? member.services.toLowerCase() : '';

      // 1. Direct Category Match (Highest Priority)
      if (reqCategory && memberCategory === reqCategory) {
        score += 100;
      }

      // 2. Category word matches inside member fields
      if (reqCategory) {
        if (companyName.includes(reqCategory)) score += 30;
        if (products.includes(reqCategory)) score += 20;
        if (services.includes(reqCategory)) score += 20;
      }

      // 3. Keyword Match (Fuzzy search on title + description words)
      reqKeywords.forEach(keyword => {
        // Match in company name
        if (companyName.includes(keyword)) score += 15;
        
        // Match in products (higher value than services generally)
        if (products.includes(keyword)) score += 10;
        
        // Match in services
        if (services.includes(keyword)) score += 10;
        
        // Match in category
        if (memberCategory.includes(keyword)) score += 15;
      });

      // 4. Boost by trust score slightly as a tie-breaker
      score += Number(member.trust_score || 5.0) * 2;

      return {
        member,
        score
      };
    });

    // Filter out zero or very low matches, and sort by score descending
    return scoredMembers
      .filter(item => item.score > 10) // Must have at least basic keyword match
      .sort((a, b) => b.score - a.score)
      .slice(0, 5) // Return top 5 recommendations
      .map(item => item.member);

  } catch (error) {
    console.error('Error matching members:', error);
    return [];
  }
}

module.exports = {
  findMatchingMembers
};
