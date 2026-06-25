-- Database Schema for Rotary Biz Hub Telegram Bot

-- 1. Categories Table
CREATE TABLE IF NOT EXISTS categories (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Seed Categories
INSERT INTO categories (name) VALUES
('Doctor'), ('Hospital'), ('Dentist'), ('CA'), ('Advocate'), 
('Builder'), ('Architect'), ('Civil Contractor'), ('Manufacturer'), ('Chemical Manufacturer'), 
('Packaging Supplier'), ('Transporter'), ('Logistics'), ('Jeweller'), ('Goldsmith'), 
('Diamond Merchant'), ('Hotel'), ('Restaurant'), ('Travel Agent'), ('Insurance Advisor'), 
('Financial Consultant'), ('Software Developer'), ('Website Developer'), ('Graphic Designer'), ('Digital Marketing'), 
('Printer'), ('Advertising Agency'), ('Educational Institute'), ('Industrial Supplier'), ('Electrical Contractor'), 
('Mechanical Contractor'), ('Interior Designer'), ('Furniture Supplier'), ('Solar Energy'), ('Pharmaceutical'), 
('Exporter'), ('Importer'), ('Retailer'), ('Wholesaler')
ON CONFLICT (name) DO NOTHING;

-- 2. Members Table
CREATE TABLE IF NOT EXISTS members (
    telegram_id BIGINT PRIMARY KEY,
    member_id VARCHAR(50) UNIQUE NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    club_name VARCHAR(100) NOT NULL,
    mobile_number VARCHAR(20) NOT NULL,
    email VARCHAR(100) NOT NULL,
    company_name VARCHAR(100) NOT NULL,
    business_category VARCHAR(100) REFERENCES categories(name) ON UPDATE CASCADE,
    products TEXT NOT NULL,
    services TEXT NOT NULL,
    city VARCHAR(100) NOT NULL,
    profile_photo TEXT, -- File ID or URL
    company_logo TEXT,  -- File ID or URL
    brochure_pdf TEXT,  -- File ID or URL
    role VARCHAR(20) DEFAULT 'member' CHECK (role IN ('member', 'club_admin', 'super_admin')),
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'blocked')),
    trust_score NUMERIC(3,2) DEFAULT 5.00 CHECK (trust_score >= 1.00 AND trust_score <= 5.00),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3. Sessions Table (for stateless Telegraf sessions)
CREATE TABLE IF NOT EXISTS sessions (
    telegram_id BIGINT PRIMARY KEY,
    session_data JSONB DEFAULT '{}'::jsonb NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 4. Business Requirements Table
CREATE TABLE IF NOT EXISTS requirements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    member_id BIGINT REFERENCES members(telegram_id) ON DELETE CASCADE NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    budget VARCHAR(100),
    category VARCHAR(100) REFERENCES categories(name) ON UPDATE CASCADE NOT NULL,
    required_date DATE NOT NULL,
    status VARCHAR(20) DEFAULT 'open' CHECK (status IN ('open', 'closed')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 5. Quotation System Table
CREATE TABLE IF NOT EXISTS quotes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    requirement_id UUID REFERENCES requirements(id) ON DELETE CASCADE NOT NULL,
    bidder_id BIGINT REFERENCES members(telegram_id) ON DELETE CASCADE NOT NULL,
    price NUMERIC(15,2) NOT NULL,
    delivery_time VARCHAR(200) NOT NULL,
    terms TEXT NOT NULL,
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    UNIQUE(requirement_id, bidder_id)
);

-- 6. Referral Management Table
CREATE TABLE IF NOT EXISTS referrals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    referrer_id BIGINT REFERENCES members(telegram_id) ON DELETE CASCADE NOT NULL, -- Who gave the referral
    referee_id BIGINT REFERENCES members(telegram_id) ON DELETE CASCADE NOT NULL,  -- Who receives the lead
    customer_name VARCHAR(100) NOT NULL,
    customer_mobile VARCHAR(20) NOT NULL,
    requirement_details TEXT NOT NULL,
    status VARCHAR(20) DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'won', 'lost')),
    business_generated NUMERIC(15,2) DEFAULT 0.00, -- Amount generated if won
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 7. Business Offers Table
CREATE TABLE IF NOT EXISTS offers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    member_id BIGINT REFERENCES members(telegram_id) ON DELETE CASCADE NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    discount VARCHAR(100),
    promo_code VARCHAR(50),
    expires_at DATE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 8. Ratings and Reviews Table
CREATE TABLE IF NOT EXISTS reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reviewer_id BIGINT REFERENCES members(telegram_id) ON DELETE CASCADE NOT NULL,
    reviewee_id BIGINT REFERENCES members(telegram_id) ON DELETE CASCADE NOT NULL,
    rating INTEGER CHECK (rating >= 1 AND rating <= 5) NOT NULL,
    review_text TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    CHECK (reviewer_id <> reviewee_id)
);

-- Create Indexes for performance
CREATE INDEX IF NOT EXISTS idx_members_category ON members(business_category);
CREATE INDEX IF NOT EXISTS idx_members_status ON members(status);
CREATE INDEX IF NOT EXISTS idx_members_city ON members(city);
CREATE INDEX IF NOT EXISTS idx_requirements_category ON requirements(category);
CREATE INDEX IF NOT EXISTS idx_requirements_status ON requirements(status);
CREATE INDEX IF NOT EXISTS idx_quotes_requirement ON quotes(requirement_id);
CREATE INDEX IF NOT EXISTS idx_referrals_referee ON referrals(referee_id);
CREATE INDEX IF NOT EXISTS idx_referrals_referrer ON referrals(referrer_id);
CREATE INDEX IF NOT EXISTS idx_offers_member ON offers(member_id);
CREATE INDEX IF NOT EXISTS idx_reviews_reviewee ON reviews(reviewee_id);

-- Function to automatically recalculate trust score of a member on review change
CREATE OR REPLACE FUNCTION recalculate_trust_score()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE members
    SET trust_score = COALESCE(
        (SELECT ROUND(AVG(rating), 2) FROM reviews WHERE reviewee_id = NEW.reviewee_id),
        5.00
    )
    WHERE telegram_id = NEW.reviewee_id;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for reviews insert or update
CREATE OR REPLACE TRIGGER trigger_recalculate_trust_score
AFTER INSERT OR UPDATE ON reviews
FOR EACH ROW
EXECUTE FUNCTION recalculate_trust_score();
