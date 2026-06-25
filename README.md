# Rotary Biz Hub Telegram Bot

> **Know Each Other • Refer Each Other • Grow Together**

The **Rotary Biz Hub Telegram Bot** is a complete, feature-rich business directory, referral tracking system, requirement exchange marketplace, quotation system, and rating platform. It operates entirely inside Telegram using modern, intuitive inline keyboard menus, making it simple and accessible for non-technical members.

---

## Key Features

1. **Member Registration**: Self-serve registration collecting company info, categories, logo/brochures, and generating a unique Member ID (`R-XXXXX`).
2. **Business Directory**: Multi-criteria directory search (by category, city, company, products, or services).
3. **Requirement Board**: Post requirements (leads) that automatically alert matching businesses using an AI scoring engine.
4. **Quotation System**: Members can submit competitive quotes for active requirements, and posters get a consolidated comparison list.
5. **Referral Exchange**: Track the complete lifecycle of customer referrals (New ➔ Contacted ➔ Won/Lost) and record generated business value.
6. **Promotions & Offers**: Broadcast discount coupon codes and special offers to the entire network.
7. **Ratings & Trust Scores**: Post-transaction peer reviews (1 to 5 Stars) that dynamically calculate trust scores.
8. **Admin Panel**: Dedicated dashboard for Approving/Blocking registrations, broadcasting announcements, and exporting reports.
9. **Automated Reports**: One-click download of the complete Member Directory (PDF) or detailed transaction sheets (Excel).

---

## Tech Stack

* **Language**: Node.js (v18+)
* **Framework**: Telegraf.js
* **Database**: Supabase PostgreSQL
* **Utilities**: PDFKit (Directory PDF), ExcelJS (Spreadsheet reports)

---

## Getting Started

### 1. Database Setup (Supabase)
1. Create a free project on [Supabase](https://supabase.com).
2. Go to the **SQL Editor** in the Supabase Dashboard.
3. Paste the contents of `schema.sql` (found in this repository) and click **Run**.
4. This will create all required tables (`members`, `sessions`, `requirements`, `quotes`, `referrals`, `offers`, `reviews`, `categories`), seed the 39 Rotary categories, and configure the automatic trust-score calculation trigger.

### 2. Telegram Bot Token Setup
1. Chat with [@BotFather](https://t.me/botfather) on Telegram.
2. Send `/newbot` and follow instructions to get your **Bot Token**.
3. (Optional) Set up descriptions, profile pictures, and commands (`/start`, `/help`, `/cancel`) using `/setcommands` via `@BotFather`.

### 3. Local Installation & Configuration
1. Clone this repository to your local directory.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy `.env.example` to a new file named `.env`:
   ```bash
   cp .env.example .env
   ```
4. Edit the `.env` file and insert your configuration:
   ```env
   TELEGRAM_BOT_TOKEN=your_telegram_bot_token_here
   SUPABASE_URL=your_supabase_project_url_here
   SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key_here
   PORT=3000
   NODE_ENV=development
   ```

### 4. Running the Bot

**Development (Long Polling)**
```bash
npm run dev
```

**Production (Webhooks)**
If hosting on a platform like Railway or Render, configure the `BOT_WEBHOOK_URL` in environment variables:
```env
BOT_WEBHOOK_URL=https://your-app-domain.railway.app
```
When this variable is present, the server automatically boots in Webhook Mode, listening for updates on the designated port and conserving memory/networking cycles.

---

## Administrative Operations

The first member who registers on the bot is automatically designated as the **Super Admin** with status **Approved** to bootstrap the system.

Subsequent registrations will have the status `Pending` and trigger real-time notifications to the administrator. The admin can:
1. Approve members: Makes them visible in the search engine and opens up directory access.
2. Block members: Revokes access instantly.
3. Export reports directly inside Telegram.
4. Broadcast message announcements to all approved members.
