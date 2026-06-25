const { MongoClient } = require('mongodb');
const config = require('../config');

if (!config.mongodbUri) {
  console.error('CRITICAL ERROR: MONGODB_URI must be set in env');
  process.exit(1);
}

const client = new MongoClient(config.mongodbUri);
let db = null;

const defaultCategories = [
  'Doctor', 'Hospital', 'Dentist', 'CA', 'Advocate', 
  'Builder', 'Architect', 'Civil Contractor', 'Manufacturer', 'Chemical Manufacturer', 
  'Packaging Supplier', 'Transporter', 'Logistics', 'Jeweller', 'Goldsmith', 
  'Diamond Merchant', 'Hotel', 'Restaurant', 'Travel Agent', 'Insurance Advisor', 
  'Financial Consultant', 'Software Developer', 'Website Developer', 'Graphic Designer', 'Digital Marketing', 
  'Printer', 'Advertising Agency', 'Educational Institute', 'Industrial Supplier', 'Electrical Contractor', 
  'Mechanical Contractor', 'Interior Designer', 'Furniture Supplier', 'Solar Energy', 'Pharmaceutical', 
  'Exporter', 'Importer', 'Retailer', 'Wholesaler'
];

async function seedCategories(database) {
  try {
    const count = await database.collection('categories').countDocuments();
    if (count === 0) {
      const docs = defaultCategories.map(name => ({ name, created_at: new Date() }));
      await database.collection('categories').insertMany(docs);
      console.log('Seeded business categories into MongoDB');
    }
  } catch (err) {
    console.error('Failed to seed categories:', err);
  }
}

async function connectDB() {
  try {
    await client.connect();
    db = client.db();
    console.log('Successfully connected to MongoDB');
    
    // Seed categories
    await seedCategories(db);
  } catch (err) {
    console.error('MongoDB connection failure:', err);
    process.exit(1);
  }
}

function getDB() {
  if (!db) {
    throw new Error('Database not initialized. Call connectDB first.');
  }
  return db;
}

module.exports = {
  connectDB,
  getDB,
  client
};
