const router = require('express').Router();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const { query, log } = require('../db');
const { sign, requireAuth, requireRole } = require('../middleware/auth');
const { normPhone, toInt } = require('../phone');

const ROLES = ['admin', 'teacher'];   // পাসওয়ার্ড-লগইন শুধু অ্যাডমিন/শিক্ষক; শিক্ষার্থী ক্লাস+রোল+ফোনে ঢোকে
const MAX_FAILS = 5;
const LOCK_MIN = 15;

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'অনেকবার চেষ্টা হয়েছে, কিছুক্ষণ পর আবার চেষ্টা করুন' },
});

const publicUser = (u) => ({
  id: u.id, role: u.role, username: u.username, name: u.name,
  student_id: u.student_id, teacher_id: u.teacher_id, permissions: u.permissions || [],
});

// লগইন: role + username + password
router.post('/login', limiter, async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'ইউজারনেম ও পাসওয়ার্ড দিন' });
  const role = 'admin/teacher';
  const { rows } = await query("SELECT * FROM users WHERE username=$1 AND role IN ('admin','teacher')", [String(username).trim()]);
  const u = rows[0];
  const bad = () => res.status(401).json({ error: 'ইউজারনেম বা পাসওয়ার্ড ভুল' });

  if (!u) { await log(null, 'লগইন ব্যর্থ', `${role}/${username}`, req.ip); return bad(); }
  if (!u.active) return res.status(403).json({ error: 'অ্যাকাউন্টটি নিষ্ক্রিয়' });
  if (u.locked_until && new Date(u.locked_until) > new Date())
    return res.status(429).json({ error: `অ্যাকাউন্ট সাময়িক লক। ${Number(LOCK_MIN).toLocaleString('bn-BD')} মিনিট পর চেষ্টা করুন` });

  const ok = await bcrypt.compare(String(password), u.password_hash);
  if (!ok) {
    const fails = u.failed_logins + 1;
    if (fails >= MAX_FAILS) {
      await query("UPDATE users SET failed_logins=0, locked_until=now() + ($2 || ' minutes')::interval WHERE id=$1", [u.id, String(LOCK_MIN)]);
    } else {
      await query('UPDATE users SET failed_logins=$2 WHERE id=$1', [u.id, fails]);
    }
    await log(u.id, 'লগইন ব্যর্থ', null, req.ip);
    return bad();
  }

  await query('UPDATE users SET failed_logins=0, locked_until=NULL, last_login=now() WHERE id=$1', [u.id]);
  await log(u.id, 'লগইন সফল', null, req.ip);
  res.json({ token: sign(u), user: publicUser(u) });
});


// ---- শিক্ষার্থী/অভিভাবক: শ্রেণি + রোল + মোবাইল নম্বর (একটাই সিস্টেম) ----
const studentLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 12, standardHeaders: true, legacyHeaders: false,
  message: { error: 'অনেকবার চেষ্টা হয়েছে, ১৫ মিনিট পর আবার চেষ্টা করুন' },
});
router.post('/student-login', studentLimiter, async (req, res) => {
  const class_id = toInt(req.body && req.body.class_id), roll = toInt(req.body && req.body.roll), phone = normPhone(req.body && req.body.phone);
  if (!class_id || !roll || !phone) return res.status(400).json({ error: 'শ্রেণি, রোল ও সঠিক মোবাইল নম্বর দিন' });
  const { rows } = await query(
    "SELECT id, name FROM students WHERE class_id=$1 AND roll=$2 AND status='active' AND (phone=$3 OR guardian_phone=$3) LIMIT 1", [class_id, roll, phone]);
  const st = rows[0];
  if (!st) { await log(null, 'শিক্ষার্থী লগইন ব্যর্থ', `class ${class_id} roll ${roll}`, req.ip); return res.status(401).json({ error: 'তথ্য মেলেনি। শ্রেণি, রোল ও মোবাইল নম্বর আবার দেখুন' }); }
  // ভেতরে একটি ইউজার রেকর্ড দরকার (টোকেনের জন্য); পাসওয়ার্ড অব্যবহৃত, তাই এলোমেলো
  const uname = 'std' + st.id;
  let u = (await query('SELECT * FROM users WHERE username=$1', [uname])).rows[0];
  if (!u) {
    u = (await query(
      "INSERT INTO users (role, username, password_hash, name, student_id) VALUES ('student',$1,$2,$3,$4) ON CONFLICT (username) DO UPDATE SET name=EXCLUDED.name RETURNING *",
      [uname, await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 8), st.name, st.id])).rows[0];
  }
  if (!u.active) return res.status(403).json({ error: 'অ্যাকাউন্টটি নিষ্ক্রিয়' });
  await query('UPDATE users SET last_login=now(), name=$2 WHERE id=$1', [u.id, st.name]);
  await log(u.id, 'শিক্ষার্থী লগইন সফল', null, req.ip);
  res.json({ token: sign(u), user: publicUser({ ...u, name: st.name }) });
});

router.get('/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

// পাসওয়ার্ড পরিবর্তন (লগইন করা অবস্থায়)
router.post('/change-password', requireAuth, async (req, res) => {
  const { old_password, new_password } = req.body || {};
  if (!new_password || String(new_password).length < 6)
    return res.status(400).json({ error: 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে' });
  const { rows } = await query('SELECT password_hash FROM users WHERE id=$1', [req.user.id]);
  if (!(await bcrypt.compare(String(old_password || ''), rows[0].password_hash)))
    return res.status(400).json({ error: 'পুরনো পাসওয়ার্ড ভুল' });
  await query('UPDATE users SET password_hash=$2 WHERE id=$1', [req.user.id, await bcrypt.hash(String(new_password), 10)]);
  await log(req.user.id, 'পাসওয়ার্ড পরিবর্তন', null, req.ip);
  res.json({ ok: true });
});

// ---- পাসওয়ার্ড ভুলে গেলে ----
// ইমেইল/এসএমএস সার্ভিস ফ্রি প্ল্যানে নেই, তাই রিসেট কোড অ্যাডমিন দেন (admin panel > ইউজার)।
// ইউজার "ভুলে গেছি" চাপলে অ্যাডমিনের অ্যাক্টিভিটি লগে অনুরোধ দেখা যায়।
const genCode = () => String(crypto.randomInt(100000, 1000000));

router.post('/forgot', limiter, async (req, res) => {
  const { username } = req.body || {};
  const { rows } = await query('SELECT id FROM users WHERE username=$1 AND active', [String(username || '').trim()]);
  if (rows[0]) await log(rows[0].id, 'পাসওয়ার্ড রিসেট অনুরোধ', 'অ্যাডমিনের কাছ থেকে রিসেট কোড নিন', req.ip);
  // ইউজার আছে কি না জানানো হয় না (নিরাপত্তা)
  res.json({ ok: true, message: 'অনুরোধ গ্রহণ করা হয়েছে। স্কুল অফিস থেকে রিসেট কোড সংগ্রহ করুন।' });
});

router.post('/reset', limiter, async (req, res) => {
  const { username, code, new_password } = req.body || {};
  if (!username || !code || !new_password || String(new_password).length < 6)
    return res.status(400).json({ error: 'সব তথ্য দিন (পাসওয়ার্ড কমপক্ষে ৬ অক্ষর)' });
  const { rows } = await query('SELECT * FROM users WHERE username=$1 AND active', [String(username).trim()]);
  const u = rows[0];
  const fail = () => res.status(400).json({ error: 'কোড ভুল বা মেয়াদ শেষ' });
  if (!u || !u.reset_code_hash || !u.reset_expires || new Date(u.reset_expires) < new Date()) return fail();
  if (!(await bcrypt.compare(String(code), u.reset_code_hash))) return fail();
  await query(
    'UPDATE users SET password_hash=$2, reset_code_hash=NULL, reset_expires=NULL, failed_logins=0, locked_until=NULL WHERE id=$1',
    [u.id, await bcrypt.hash(String(new_password), 10)]
  );
  await log(u.id, 'পাসওয়ার্ড রিসেট সম্পন্ন', null, req.ip);
  res.json({ ok: true });
});

// অ্যাডমিন: যেকোনো ইউজারের জন্য ১ ঘণ্টার রিসেট কোড তৈরি
router.post('/users/:id/reset-code', requireAuth, requireRole('admin'), async (req, res) => {
  const code = genCode();
  const r = await query(
    "UPDATE users SET reset_code_hash=$2, reset_expires=now() + interval '1 hour' WHERE id=$1 RETURNING username, name",
    [req.params.id, await bcrypt.hash(code, 10)]
  );
  if (!r.rows[0]) return res.status(404).json({ error: 'ইউজার পাওয়া যায়নি' });
  await log(req.user.id, 'রিসেট কোড তৈরি', r.rows[0].username, req.ip);
  res.json({ username: r.rows[0].username, name: r.rows[0].name, code, valid_for: '১ ঘণ্টা' });
});

module.exports = router;
