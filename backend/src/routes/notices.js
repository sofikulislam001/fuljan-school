const express = require('express');
const { query, log } = require('../db');
const { requireAuth, requireRole, requirePerm } = require('../middleware/auth');

const CATS = ['general', 'exam', 'admission', 'holiday', 'urgent'];
const router = express.Router();
router.use(requireAuth, requirePerm('notices'));
const clean = (v, m) => (v == null ? null : String(v).trim().slice(0, m) || null);

router.get('/', async (req, res) => {
  const { rows } = await query('SELECT id, title, body, category, created_at FROM notices ORDER BY created_at DESC LIMIT 100');
  res.json({ notices: rows });
});
router.post('/', async (req, res) => {
  const title = clean(req.body.title, 200), body = clean(req.body.body, 5000), category = CATS.includes(req.body.category) ? req.body.category : 'general';
  if (!title) return res.status(400).json({ error: 'নোটিশের শিরোনাম দিন' });
  const { rows } = await query('INSERT INTO notices (title, body, category, created_by) VALUES ($1,$2,$3,$4) RETURNING id', [title, body, category, req.user.id]);
  await log(req.user.id, 'নোটিশ প্রকাশ', title, req.ip);
  res.status(201).json({ id: rows[0].id });
});
router.patch('/:id(\\d+)', async (req, res) => {
  const title = clean(req.body.title, 200), body = clean(req.body.body, 5000), category = CATS.includes(req.body.category) ? req.body.category : 'general';
  if (!title) return res.status(400).json({ error: 'নোটিশের শিরোনাম দিন' });
  const r = await query('UPDATE notices SET title=$2, body=$3, category=$4 WHERE id=$1 RETURNING id', [req.params.id, title, body, category]);
  if (!r.rows[0]) return res.status(404).json({ error: 'নোটিশ পাওয়া যায়নি' });
  res.json({ ok: true });
});
router.delete('/:id(\\d+)', requireRole('admin'), async (req, res) => {
  const r = await query('DELETE FROM notices WHERE id=$1 RETURNING title', [req.params.id]);
  if (!r.rows[0]) return res.status(404).json({ error: 'নোটিশ পাওয়া যায়নি' });
  await log(req.user.id, 'নোটিশ মোছা', r.rows[0].title, req.ip);
  res.json({ ok: true });
});
module.exports = router;
