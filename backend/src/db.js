require('dotenv').config();
const { Pool } = require('pg');

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL সেট করা নেই (.env দেখুন)');
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DB_SSL === 'false' ? false : { rejectUnauthorized: false },
  max: process.env.VERCEL ? 1 : 5,   // Vercel-এ প্রতি ইনস্ট্যান্সে ১টি কানেকশন (Supabase pooler-এর সাথে নিরাপদ)
  idleTimeoutMillis: 30000,
});

pool.on('error', (e) => console.error('DB pool error:', e.message));

const query = (text, params) => pool.query(text, params);

async function log(userId, action, detail = null, ip = null) {
  try {
    await query(
      'INSERT INTO activity_log (user_id, action, detail, ip) VALUES ($1,$2,$3,$4)',
      [userId || null, action, detail, ip]
    );
  } catch (e) {
    console.error('activity log failed:', e.message);
  }
}

module.exports = { pool, query, log };
