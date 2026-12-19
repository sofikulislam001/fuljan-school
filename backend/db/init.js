// ব্যবহার: npm run db:init  — টেবিল তৈরি + প্রাথমিক ডেটা (একাধিকবার চালানো নিরাপদ)
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { pool, query } = require('../src/db');

(async () => {
  await query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  console.log('✔ টেবিল প্রস্তুত');

  const classes = ['প্রথম শ্রেণি', 'দ্বিতীয় শ্রেণি', 'তৃতীয় শ্রেণি', 'চতুর্থ শ্রেণি', 'পঞ্চম শ্রেণি'];
  for (let i = 0; i < classes.length; i++) {
    const r = await query(
      'INSERT INTO classes (name, order_no) VALUES ($1,$2) ON CONFLICT (name) DO NOTHING RETURNING id',
      [classes[i], i + 1]
    );
    const id = r.rows[0]?.id || (await query('SELECT id FROM classes WHERE name=$1', [classes[i]])).rows[0].id;
    await query("INSERT INTO sections (class_id, name) VALUES ($1,'ক') ON CONFLICT DO NOTHING", [id]);
  }

  const year = String(new Date().getFullYear());
  await query('INSERT INTO academic_years (name, is_current) VALUES ($1, TRUE) ON CONFLICT (name) DO NOTHING', [year]);

  if ((await query('SELECT 1 FROM grade_scale LIMIT 1')).rowCount === 0) {
    const g = [[80, 100, 'A+', 5], [70, 79.99, 'A', 4], [60, 69.99, 'A-', 3.5], [50, 59.99, 'B', 3],
               [40, 49.99, 'C', 2], [33, 39.99, 'D', 1], [0, 32.99, 'F', 0]];
    for (const x of g) await query('INSERT INTO grade_scale (min_mark,max_mark,grade,point) VALUES ($1,$2,$3,$4)', x);
  }

  const defaults = {
    school_name: 'ফুলজান আদর্শ বিদ্যালয়',
    school_tagline: 'শিক্ষাই আলো, আলোকিত ভবিষ্যৎ',
    school_address: '', school_phone: '', school_email: '',
    logo_url: '/assets/logo.jpg', established: '২০১৮',
  };
  for (const [k, v] of Object.entries(defaults))
    await query('INSERT INTO settings (key,value) VALUES ($1,$2) ON CONFLICT (key) DO NOTHING', [k, v]);

  const username = process.env.ADMIN_USERNAME || 'admin';
  if ((await query("SELECT 1 FROM users WHERE role='admin' LIMIT 1")).rowCount === 0) {
    const pw = process.env.ADMIN_PASSWORD;
    if (!pw || pw.length < 8) {
      console.error('✖ ADMIN_PASSWORD (কমপক্ষে ৮ অক্ষর) .env-এ দিন, তারপর আবার চালান');
      process.exit(1);
    }
    await query(
      "INSERT INTO users (role, username, password_hash, name) VALUES ('admin',$1,$2,'প্রধান অ্যাডমিন')",
      [username, await bcrypt.hash(pw, 10)]
    );
    console.log(`✔ অ্যাডমিন তৈরি: ${username}  (লগইনের পর পাসওয়ার্ড বদলে নিন)`);
  }

  await pool.end();
  console.log('✔ সম্পন্ন');
})().catch((e) => { console.error('✖', e.message); process.exit(1); });
