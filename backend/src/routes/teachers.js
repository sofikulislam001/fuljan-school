const express = require('express');
const bcrypt = require('bcryptjs');
const { query, log } = require('../db');
const { requireAuth, requireRole, PERMS } = require('../middleware/auth');
const { normPhone } = require('../phone');
const { parseImage } = require('./media');

const clean = (v, m) => (v == null ? null : String(v).trim().slice(0, m) || null);
const bad = (m, s = 400) => Object.assign(new Error(m), { status: s });
const fail = (res, e) => (e.status ? res.status(e.status).json({ error: e.message }) : Promise.reject(e));

// ---- পাবলিক: শিক্ষকবৃন্দ (ফোন/ইমেইল গোপন) ----
const publicRouter = express.Router();
publicRouter.get('/teachers', async (req, res) => {
  const { rows } = await query('SELECT id, name, designation, subject, qualification, (photo_data IS NOT NULL) AS has_photo FROM teachers WHERE active ORDER BY sort_order, id');
  res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=600');
  res.json({ teachers: rows });
});
publicRouter.get('/teacher-photo/:id(\\d+)', async (req, res) => {
  const { rows } = await query('SELECT photo_data, photo_mime FROM teachers WHERE id=$1 AND active', [req.params.id]);
  if (!rows[0] || !rows[0].photo_data) return res.status(404).end();
  res.set({ 'Content-Type': rows[0].photo_mime, 'Cache-Control': 'public, max-age=3600' });
  res.send(rows[0].photo_data);
});

// ---- অ্যাডমিন ----
const router = express.Router();
router.use(requireAuth, requireRole('admin'));

router.get('/', async (req, res) => {
  const { rows } = await query(`SELECT t.id, t.name, t.designation, t.subject, t.qualification, t.phone, t.email, t.address, t.active, t.sort_order,
      (t.photo_data IS NOT NULL) AS has_photo, u.username, coalesce(u.permissions,'[]'::jsonb) AS permissions FROM teachers t LEFT JOIN users u ON u.teacher_id=t.id AND u.role='teacher' ORDER BY t.sort_order, t.id`);
  res.json({ teachers: rows });
});
router.get('/:id(\\d+)/photo', async (req, res) => {
  const { rows } = await query('SELECT photo_data, photo_mime FROM teachers WHERE id=$1', [req.params.id]);
  if (!rows[0] || !rows[0].photo_data) return res.status(404).end();
  res.set({ 'Content-Type': rows[0].photo_mime, 'Cache-Control': 'private, max-age=300' });
  res.send(rows[0].photo_data);
});

function read(b) {
  const name = clean(b.name, 100); if (!name) throw bad('শিক্ষকের নাম দিন');
  let phone = null; if (b.phone) { phone = normPhone(b.phone); if (!phone) throw bad('সঠিক মোবাইল নম্বর দিন'); }
  return { name, phone, designation: clean(b.designation, 100), subject: clean(b.subject, 100), qualification: clean(b.qualification, 150),
    email: clean(b.email, 120), address: clean(b.address, 250), active: b.active !== false };
}
const perms = (b) => JSON.stringify((Array.isArray(b.permissions) ? b.permissions : []).filter((k) => PERMS.includes(k)));
function photo(b) {
  if (b.photo === undefined) return null;
  if (b.photo === '') return { clear: true };
  const p = parseImage(b.photo); if (!p) throw bad('ছবিটি সঠিক নয় বা অনেক বড়'); return p;
}
async function makeLogin(teacherId, name, b) {
  if (!b.username) return;
  const username = String(b.username).trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) throw bad('ইউজারনেম ৩-৩০ অক্ষরের ইংরেজি হতে হবে (a-z, 0-9, . _ -)');
  if (!b.password || String(b.password).length < 6) throw bad('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের দিন');
  await query("INSERT INTO users (role, username, password_hash, name, teacher_id, permissions) VALUES ('teacher',$1,$2,$3,$4,$5::jsonb)", [username, await bcrypt.hash(String(b.password), 10), name, teacherId, perms(b)])
    .catch((e) => { throw e.code === '23505' ? bad('এই ইউজারনেম আগে থেকেই আছে') : e; });
}

router.post('/', async (req, res) => {
  try {
    const d = read(req.body || {}), ph = photo(req.body || {});
    const { rows } = await query(
      `INSERT INTO teachers (name, designation, subject, qualification, phone, email, address, active, photo_data, photo_mime, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,(SELECT coalesce(max(sort_order),0)+1 FROM teachers)) RETURNING id`,
      [d.name, d.designation, d.subject, d.qualification, d.phone, d.email, d.address, d.active, ph && ph.buf || null, ph && ph.mime || null]);
    try { await makeLogin(rows[0].id, d.name, req.body); } catch (e) { await query('DELETE FROM teachers WHERE id=$1', [rows[0].id]); throw e; }
    await log(req.user.id, 'শিক্ষক যোগ', d.name, req.ip);
    res.status(201).json({ id: rows[0].id });
  } catch (e) { return fail(res, e); }
});

router.patch('/:id(\\d+)', async (req, res) => {
  try {
    const d = read(req.body || {}), ph = photo(req.body || {});
    const vals = [req.params.id, d.name, d.designation, d.subject, d.qualification, d.phone, d.email, d.address, d.active];
    let sql = 'UPDATE teachers SET name=$2, designation=$3, subject=$4, qualification=$5, phone=$6, email=$7, address=$8, active=$9';
    if (ph) { vals.push(ph.clear ? null : ph.buf, ph.clear ? null : ph.mime); sql += `, photo_data=$${vals.length - 1}, photo_mime=$${vals.length}`; }
    const r = await query(sql + ' WHERE id=$1 RETURNING id', vals);
    if (!r.rows[0]) return res.status(404).json({ error: 'শিক্ষক পাওয়া যায়নি' });
    await query("UPDATE users SET name=$2, active=$3, permissions=$4::jsonb WHERE teacher_id=$1 AND role='teacher'", [req.params.id, d.name, d.active, perms(req.body)]);
    const hasLogin = (await query("SELECT 1 FROM users WHERE teacher_id=$1 AND role='teacher'", [req.params.id])).rowCount;
    if (!hasLogin) await makeLogin(req.params.id, d.name, req.body);
    else if (req.body.password) {
      if (String(req.body.password).length < 6) throw bad('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের দিন');
      await query("UPDATE users SET password_hash=$2, failed_logins=0, locked_until=NULL WHERE teacher_id=$1 AND role='teacher'", [req.params.id, await bcrypt.hash(String(req.body.password), 10)]);
    }
    await log(req.user.id, 'শিক্ষক সম্পাদনা', d.name, req.ip);
    res.json({ ok: true });
  } catch (e) { return fail(res, e); }
});

router.delete('/:id(\\d+)', async (req, res) => {
  const r = await query('DELETE FROM teachers WHERE id=$1 RETURNING name', [req.params.id]);
  if (!r.rows[0]) return res.status(404).json({ error: 'শিক্ষক পাওয়া যায়নি' });
  await log(req.user.id, 'শিক্ষক মোছা', r.rows[0].name, req.ip);
  res.json({ ok: true });
});

module.exports = { router, publicRouter };
