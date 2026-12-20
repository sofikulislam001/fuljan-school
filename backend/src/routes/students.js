const express = require('express');
const { query, log } = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { normPhone, toInt } = require('../phone');
const { parseImage } = require('./media');

const router = express.Router();
router.use(requireAuth);

const clean = (v, max) => (v == null ? null : String(v).trim().slice(0, max) || null);
const COLS = `s.id, s.name, s.gender, s.dob, s.roll, s.class_id, s.father_name, s.mother_name, s.phone, s.guardian_name,
  s.present_address, s.status, c.name AS class_name, (s.photo_data IS NOT NULL) AS has_photo`;

// তালিকা (অ্যাডমিন ও শিক্ষক দেখতে পারেন)
router.get('/', requireRole('admin', 'teacher'), async (req, res) => {
  const params = []; const where = [];
  const cid = toInt(req.query.class_id);
  if (cid) { params.push(cid); where.push(`s.class_id=$${params.length}`); }
  if (req.query.q) { params.push('%' + String(req.query.q).trim().slice(0, 50) + '%'); where.push(`(s.name ILIKE $${params.length} OR s.phone LIKE $${params.length})`); }
  if (req.query.status === 'inactive') where.push("s.status='inactive'"); else where.push("s.status='active'");
  const { rows } = await query(
    `SELECT ${COLS} FROM students s LEFT JOIN classes c ON c.id=s.class_id WHERE ${where.join(' AND ')}
     ORDER BY c.order_no, s.roll NULLS LAST, s.id LIMIT 500`, params);
  res.json({ students: rows });
});

router.get('/:id(\\d+)/photo', requireRole('admin', 'teacher'), async (req, res) => {
  const { rows } = await query('SELECT photo_data, photo_mime FROM students WHERE id=$1', [req.params.id]);
  if (!rows[0] || !rows[0].photo_data) return res.status(404).end();
  res.set({ 'Content-Type': rows[0].photo_mime, 'Cache-Control': 'private, max-age=300' });
  res.send(rows[0].photo_data);
});

function readBody(b, partial) {
  const out = {}; const err = (m) => { throw Object.assign(new Error(m), { status: 400 }); };
  if (!partial || b.name !== undefined) { out.name = clean(b.name, 100); if (!out.name) err('শিক্ষার্থীর নাম দিন'); }
  if (!partial || b.class_id !== undefined) { out.class_id = toInt(b.class_id); if (!out.class_id) err('শ্রেণি বেছে নিন'); }
  if (!partial || b.roll !== undefined) { out.roll = toInt(b.roll); if (!out.roll || out.roll > 9999) err('সঠিক রোল দিন'); }
  if (!partial || b.phone !== undefined) { out.phone = normPhone(b.phone); if (!out.phone) err('সঠিক মোবাইল নম্বর দিন (০১XXXXXXXXX)'); }
  if (b.gender !== undefined) { if (b.gender && !['male', 'female'].includes(b.gender)) err('লিঙ্গ ঠিক নয়'); out.gender = b.gender || null; }
  if (b.dob !== undefined) { if (b.dob && !/^\d{4}-\d{2}-\d{2}$/.test(b.dob)) err('জন্ম তারিখ ঠিক নয়'); out.dob = b.dob || null; }
  for (const [k, m] of [['father_name', 100], ['mother_name', 100], ['guardian_name', 100], ['present_address', 250]]) if (b[k] !== undefined) out[k] = clean(b[k], m);
  if (b.status !== undefined) { if (!['active', 'inactive'].includes(b.status)) err('অবস্থা ঠিক নয়'); out.status = b.status; }
  return out;
}
function photoFrom(b) {
  if (b.photo === undefined) return null;
  if (b.photo === '' || b.photo === false) return { clear: true };
  const p = parseImage(b.photo);
  if (!p) throw Object.assign(new Error('ছবিটি সঠিক নয় বা অনেক বড়'), { status: 400 });
  return p;
}
const dupMsg = (e) => (e.code === '23505' ? Object.assign(new Error('এই শ্রেণিতে এই রোল আগে থেকেই আছে'), { status: 409 }) : e);
const fail = (res, e) => (e.status ? res.status(e.status).json({ error: e.message }) : Promise.reject(e));

router.post('/', requireRole('admin'), async (req, res) => {
  try {
    const d = readBody(req.body || {}, false); const ph = photoFrom(req.body || {});
    const { rows } = await query(
      `INSERT INTO students (name, class_id, roll, phone, gender, dob, father_name, mother_name, guardian_name, present_address, photo_data, photo_mime, year_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,(SELECT id FROM academic_years WHERE is_current LIMIT 1)) RETURNING id`,
      [d.name, d.class_id, d.roll, d.phone, d.gender || null, d.dob || null, d.father_name || null, d.mother_name || null, d.guardian_name || null,
        d.present_address || null, ph && ph.buf || null, ph && ph.mime || null]).catch((e) => { throw dupMsg(e); });
    await log(req.user.id, 'শিক্ষার্থী যোগ', d.name, req.ip);
    res.status(201).json({ id: rows[0].id });
  } catch (e) { return fail(res, e); }
});

router.patch('/:id(\\d+)', requireRole('admin'), async (req, res) => {
  try {
    const d = readBody(req.body || {}, true); const ph = photoFrom(req.body || {});
    const sets = []; const vals = [];
    for (const [k, v] of Object.entries(d)) { vals.push(v); sets.push(`${k}=$${vals.length}`); }
    if (ph) { vals.push(ph.clear ? null : ph.buf); sets.push(`photo_data=$${vals.length}`); vals.push(ph.clear ? null : ph.mime); sets.push(`photo_mime=$${vals.length}`); }
    if (!sets.length) return res.status(400).json({ error: 'কিছু বদলানো হয়নি' });
    vals.push(req.params.id);
    const r = await query(`UPDATE students SET ${sets.join(',')} WHERE id=$${vals.length} RETURNING name`, vals).catch((e) => { throw dupMsg(e); });
    if (!r.rows[0]) return res.status(404).json({ error: 'শিক্ষার্থী পাওয়া যায়নি' });
    await log(req.user.id, 'শিক্ষার্থী সম্পাদনা', r.rows[0].name, req.ip);
    res.json({ ok: true });
  } catch (e) { return fail(res, e); }
});

router.delete('/:id(\\d+)', requireRole('admin'), async (req, res) => {
  const r = await query('DELETE FROM students WHERE id=$1 RETURNING name', [req.params.id]);
  if (!r.rows[0]) return res.status(404).json({ error: 'শিক্ষার্থী পাওয়া যায়নি' });
  await log(req.user.id, 'শিক্ষার্থী মোছা', r.rows[0].name, req.ip);
  res.json({ ok: true });
});

module.exports = router;
