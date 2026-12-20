const router = require('express').Router();
const { query, log } = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');

// অ্যাডমিন যেগুলো বদলাতে পারবেন (লোগোর ফাইল পরে আলাদা করে)
const EDITABLE = ['school_name', 'school_tagline', 'school_address', 'school_phone', 'school_email', 'established'];

router.use(requireAuth, requireRole('admin'));

router.get('/', async (req, res) => {
  const { rows } = await query('SELECT key, value FROM settings WHERE key = ANY($1)', [EDITABLE]);
  res.json({ settings: Object.fromEntries(rows.map((r) => [r.key, r.value])) });
});

router.put('/', async (req, res) => {
  const body = req.body || {};
  const entries = EDITABLE.filter((k) => typeof body[k] === 'string').map((k) => [k, body[k].trim().slice(0, 200)]);
  if (!entries.length) return res.status(400).json({ error: 'কোনো তথ্য দেওয়া হয়নি' });
  if (entries.some(([k, v]) => k === 'school_name' && !v)) return res.status(400).json({ error: 'স্কুলের নাম খালি রাখা যাবে না' });
  for (const [k, v] of entries)
    await query('INSERT INTO settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value', [k, v]);
  await log(req.user.id, 'স্কুলের তথ্য হালনাগাদ', entries.map(([k]) => k).join(', '), req.ip);
  res.json({ ok: true });
});

module.exports = router;
