const { Markup } = require('telegraf');

/**
 * Main Home Menu Keyboard
 */
function homeMenu(role = 'member') {
  const buttons = [
    [
      Markup.button.callback('👤 My Profile', 'menu_profile'),
      Markup.button.callback('🔍 Search Members', 'menu_search')
    ],
    [
      Markup.button.callback('📂 Business Categories', 'menu_categories:0'),
      Markup.button.callback('📢 Post Requirement', 'flow_requirement_start')
    ],
    [
      Markup.button.callback('💰 Submit Quote', 'menu_quotes_browse'),
      Markup.button.callback('🤝 Referral Center', 'menu_referrals')
    ],
    [
      Markup.button.callback('🎁 Business Offers', 'menu_offers'),
      Markup.button.callback('📊 My Statistics', 'menu_stats')
    ],
    [
      Markup.button.callback('📨 Contact Members', 'menu_contact')
    ]
  ];

  // If user is admin, add admin panel button
  if (role === 'club_admin' || role === 'super_admin') {
    buttons.push([Markup.button.callback('🛠️ Admin Panel', 'menu_admin')]);
  }

  return Markup.inlineKeyboard(buttons);
}

/**
 * Profile Actions Submenu
 */
function profileMenu() {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback('✏️ Edit Profile Info', 'flow_edit_profile_start'),
      Markup.button.callback('🖼️ Upload Logo', 'flow_upload_logo_start')
    ],
    [
      Markup.button.callback('📄 Upload Brochure PDF', 'flow_upload_brochure_start'),
      Markup.button.callback('🏠 Back to Home', 'menu_home')
    ]
  ]);
}

/**
 * Member Search Submenu
 */
function searchMenu() {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback('📂 Search by Category', 'search_by_category:0'),
      Markup.button.callback('🏙️ Search by City', 'flow_search_city_start')
    ],
    [
      Markup.button.callback('🏢 Search by Company', 'flow_search_company_start'),
      Markup.button.callback('📦 Search by Product', 'flow_search_product_start')
    ],
    [
      Markup.button.callback('⚙️ Search by Service', 'flow_search_service_start'),
      Markup.button.callback('🏠 Back to Home', 'menu_home')
    ]
  ]);
}

/**
 * Referral Center Submenu
 */
function referralMenu() {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback('➕ Give Referral', 'flow_referral_start'),
      Markup.button.callback('📥 Received Referrals', 'list_received_referrals')
    ],
    [
      Markup.button.callback('📤 Sent Referrals', 'list_sent_referrals'),
      Markup.button.callback('🏠 Back to Home', 'menu_home')
    ]
  ]);
}

/**
 * Business Offers Submenu
 */
function offersMenu() {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback('➕ Publish Offer', 'flow_offer_start'),
      Markup.button.callback('🛍️ Browse Active Offers', 'list_active_offers')
    ],
    [
      Markup.button.callback('👤 My Published Offers', 'list_my_offers'),
      Markup.button.callback('🏠 Back to Home', 'menu_home')
    ]
  ]);
}

/**
 * Admin Panel Submenu
 */
function adminMenu() {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback('📋 Pending Approvals', 'admin_pending_approvals'),
      Markup.button.callback('👥 View All Members', 'admin_view_members')
    ],
    [
      Markup.button.callback('📊 Export Reports', 'admin_reports_menu'),
      Markup.button.callback('📢 Broadcast Message', 'flow_broadcast_start')
    ],
    [
      Markup.button.callback('🏠 Back to Home', 'menu_home')
    ]
  ]);
}

/**
 * Reports Selection Menu
 */
function reportsMenu() {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback('📄 Export PDF Directory', 'report_pdf_directory'),
      Markup.button.callback('📊 Export Referrals (Excel)', 'report_xlsx_referrals')
    ],
    [
      Markup.button.callback('📢 Export Requirements (Excel)', 'report_xlsx_requirements'),
      Markup.button.callback('💰 Export Biz Generated (Excel)', 'report_xlsx_biz')
    ],
    [
      Markup.button.callback('◀️ Back to Admin', 'menu_admin')
    ]
  ]);
}

/**
 * Category Pagination Keyboard (Shows 8 categories per page in a 2x4 grid)
 */
function categoryPagination(categories, page = 0, actionPrefix = 'cat_search') {
  const itemsPerPage = 8;
  const totalPages = Math.ceil(categories.length / itemsPerPage);
  const start = page * itemsPerPage;
  const pageCategories = categories.slice(start, start + itemsPerPage);

  const buttons = [];
  
  // Arrange in 2 columns
  for (let i = 0; i < pageCategories.length; i += 2) {
    const row = [];
    row.push(Markup.button.callback(pageCategories[i], `${actionPrefix}_select:${pageCategories[i]}`));
    if (i + 1 < pageCategories.length) {
      row.push(Markup.button.callback(pageCategories[i + 1], `${actionPrefix}_select:${pageCategories[i + 1]}`));
    }
    buttons.push(row);
  }

  // Pagination row
  const navRow = [];
  if (page > 0) {
    navRow.push(Markup.button.callback('◀️ Prev', `${actionPrefix}:${page - 1}`));
  }
  navRow.push(Markup.button.callback(`Page ${page + 1}/${totalPages}`, 'noop'));
  if (page + 1 < totalPages) {
    navRow.push(Markup.button.callback('Next ▶️', `${actionPrefix}:${page + 1}`));
  }
  buttons.push(navRow);

  // Return to menu row
  buttons.push([Markup.button.callback('🏠 Back to Home', 'menu_home')]);

  return Markup.inlineKeyboard(buttons);
}

/**
 * Actions for a specific requirement
 */
function requirementDetailsMenu(requirementId, isOwner = false) {
  if (isOwner) {
    return Markup.inlineKeyboard([
      [
        Markup.button.callback('❌ Close Requirement', `req_close:${requirementId}`),
        Markup.button.callback('📋 View Quotes', `req_quotes:${requirementId}`)
      ],
      [Markup.button.callback('🏠 Back to Home', 'menu_home')]
    ]);
  } else {
    return Markup.inlineKeyboard([
      [
        Markup.button.callback('💰 Submit Quote', `flow_quote_start:${requirementId}`),
        Markup.button.callback('🏠 Back to Home', 'menu_home')
      ]
    ]);
  }
}

/**
 * Actions for received referrals
 */
function referralDetailsMenu(referralId, isReferee = false) {
  if (isReferee) {
    return Markup.inlineKeyboard([
      [
        Markup.button.callback('📞 Contacted', `ref_status:${referralId}:contacted`),
        Markup.button.callback('🏆 Won', `ref_status_won_start:${referralId}`)
      ],
      [
        Markup.button.callback('❌ Lost', `ref_status:${referralId}:lost`),
        Markup.button.callback('🏠 Back to Home', 'menu_home')
      ]
    ]);
  } else {
    return Markup.inlineKeyboard([[Markup.button.callback('🏠 Back to Home', 'menu_home')]]);
  }
}

/**
 * Admin action menu for member approval
 */
function approvalMenu(telegramId) {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback('✅ Approve Member', `admin_approve:${telegramId}`),
      Markup.button.callback('🚫 Block Member', `admin_block:${telegramId}`)
    ],
    [
      Markup.button.callback('◀️ Back to Pending', 'admin_pending_approvals')
    ]
  ]);
}

/**
 * Single Back button
 */
function backToHomeBtn() {
  return Markup.inlineKeyboard([[Markup.button.callback('🏠 Back to Home', 'menu_home')]]);
}

module.exports = {
  homeMenu,
  profileMenu,
  searchMenu,
  referralMenu,
  offersMenu,
  adminMenu,
  reportsMenu,
  categoryPagination,
  requirementDetailsMenu,
  referralDetailsMenu,
  approvalMenu,
  backToHomeBtn
};
