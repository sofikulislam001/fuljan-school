const express = require('express');
const { query, log } = require('../db');
const { requireAuth, requireRole, requirePerm } = require('../middleware/auth');

const KINDS = ['banner', 'gallery'];
const MAX_BYTES = 1_500_000; // ক্লায়েন্ট আগেই ছোট করে (সাধারণত ১০০–৩০০ KB)

// data URL থেকে ছবি বের করে আসল ফাইলের শুরুর বাইট দিয়ে যাচাই (শুধু JPEG/PNG/WebP)
function parseImage(dataUrl) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) return null;
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length < 100 || buf.length > MAX_BYTES) return null;
  const ok =
    (m[1] === 'image/jpeg' && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) ||
    (m[1] === 'image/png' && buf.readUInt32BE(0) === 0x89504e47) ||
    (m[1] === 'image/webp' && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP');
  return ok ? { mime: m[1], buf } : null;
}
const clean = (v, max) => (v == null ? null : String(v).trim().slice(0, max) || null);

// ================= পাবলিক (লগইন লাগে না) =================
const publicRouter = express.Router();

publicRouter.get('/home', async (req, res) => {
  const [settings, banners, gallery, notices] = await Promise.all([
    query('SELECT key, value FROM settings'),
    query("SELECT id, title, caption FROM media WHERE kind='banner' AND active ORDER BY sort_order, id DESC LIMIT 10"),
    query("SELECT id, title, caption, created_at FROM media WHERE kind='gallery' AND active ORDER BY sort_order, id DESC LIMIT 60"),
    query('SELECT id, title, category, created_at FROM notices ORDER BY created_at DESC LIMIT 5'),
  ]);
  const s = Object.fromEntries(settings.rows.map((r) => [r.key, r.value]));
  res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
  res.json({
    school: {
      name: s.school_name, tagline: s.school_tagline, address: s.school_address,
      phone: s.school_phone, email: s.school_email, established: s.established,
    },
    banners: banners.rows,
    gallery: gallery.rows,
    notices: notices.rows,
  });
});

publicRouter.get('/classes', async (req, res) => {
  const { rows } = await query('SELECT id, name FROM classes ORDER BY order_no, id');
  res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=3600');
  res.json({ classes: rows });
});

publicRouter.get('/notices', async (req, res) => {
  const { rows } = await query('SELECT id, title, body, category, created_at FROM notices ORDER BY created_at DESC LIMIT 30');
  res.set('Cache-Control', 'public, max-age=30');
  res.json({ notices: rows });
});

// ছবি সার্ভ: আইডি দিয়ে বদলায় না, তাই লম্বা সময় ক্যাশ
publicRouter.get('/media/:id(\\d+)', async (req, res) => {
  const { rows } = await query('SELECT mime, data FROM media WHERE id=$1 AND active', [req.params.id]);
  if (!rows[0]) return res.status(404).end();
  res.set({ 'Content-Type': rows[0].mime, 'Cache-Control': 'public, max-age=604800, immutable', 'X-Content-Type-Options': 'nosniff' });
  res.send(rows[0].data);
});

// ================= অ্যাডমিন =================
const adminRouter = express.Router();
adminRouter.use(requireAuth, requirePerm('media'));

adminRouter.get('/', async (req, res) => {
  const { rows } = await query('SELECT id, kind, title, caption, size, sort_order, active, created_at FROM media ORDER BY kind, sort_order, id DESC');
  res.json({ items: rows });
});

// অ্যাডমিন প্রিভিউ: লুকানো ছবিও দেখা যায় (টোকেন লাগে)
adminRouter.get('/view/:id(\\d+)', async (req, res) => {
  const { rows } = await query('SELECT mime, data FROM media WHERE id=$1', [req.params.id]);
  if (!rows[0]) return res.status(404).end();
  res.set({ 'Content-Type': rows[0].mime, 'Cache-Control': 'private, max-age=300', 'X-Content-Type-Options': 'nosniff' });
  res.send(rows[0].data);
});

adminRouter.post('/', async (req, res) => {
  const { kind, title, caption, data_url } = req.body || {};
  if (!KINDS.includes(kind)) return res.status(400).json({ error: 'ধরন ঠিক নয়' });
  const img = parseImage(data_url);
  if (!img) return res.status(400).json({ error: 'ছবিটি সঠিক নয় বা অনেক বড় (JPEG/PNG/WebP, সর্বোচ্চ ১.৫MB)' });
  const count = (await query('SELECT count(*)::int AS n FROM media WHERE kind=$1', [kind])).rows[0].n;
  if (count >= 200) return res.status(400).json({ error: 'এই ধরনের ছবির সীমা (২০০টি) পূর্ণ, পুরনো ছবি মুছুন' });
  const { rows } = await query(
    `INSERT INTO media (kind, title, caption, mime, data, size, sort_order, created_by)
     VALUES ($1,$2,$3,$4,$5,$6, COALESCE((SELECT min(sort_order) - 1 FROM media WHERE kind=$1), 0), $7)
     RETURNING id`,
    [kind, clean(title, 120), clean(caption, 300), img.mime, img.buf, img.buf.length, req.user.id]
  );
  await log(req.user.id, 'ছবি আপলোড', `${kind} #${rows[0].id}`, req.ip);
  res.status(201).json({ id: rows[0].id });
});

adminRouter.patch('/:id(\\d+)', async (req, res) => {
  const { title, caption, active } = req.body || {};
  const r = await query(
    `UPDATE media SET title = COALESCE($2, title), caption = COALESCE($3, caption), active = COALESCE($4, active)
     WHERE id=$1 RETURNING id`,
    [req.params.id, title === undefined ? null : clean(title, 120), caption === undefined ? null : clean(caption, 300),
     typeof active === 'boolean' ? active : null]
  );
  if (!r.rows[0]) return res.status(404).json({ error: 'পাওয়া যায়নি' });
  res.json({ ok: true });
});

// ক্রম বদল: ids অনুযায়ী ০,১,২… বসে
adminRouter.post('/reorder', async (req, res) => {
  const { kind, ids } = req.body || {};
  if (!KINDS.includes(kind) || !Array.isArray(ids) || ids.length > 300 || !ids.every((i) => Number.isInteger(Number(i))))
    return res.status(400).json({ error: 'অনুরোধ ঠিক নয়' });
  await query(
    `UPDATE media m SET sort_order = o.ord FROM (SELECT unnest($1::bigint[]) AS id, generate_series(0, $2) AS ord) o
     WHERE m.id = o.id AND m.kind = $3`,
    [ids.map(Number), ids.length - 1, kind]
  );
  res.json({ ok: true });
});

adminRouter.delete('/:id(\\d+)', async (req, res) => {
  const r = await query('DELETE FROM media WHERE id=$1 RETURNING kind', [req.params.id]);
  if (!r.rows[0]) return res.status(404).json({ error: 'পাওয়া যায়নি' });
  await log(req.user.id, 'ছবি মুছেছেন', `#${req.params.id}`, req.ip);
  res.json({ ok: true });
});

module.exports = { publicRouter, adminRouter, parseImage };
