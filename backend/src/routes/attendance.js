const express = require('express');
const { query, log } = require('../db');
const { requireAuth, requireRole, requirePerm } = require('../middleware/auth');
const { toInt } = require('../phone');

const router = express.Router();
router.use(requireAuth, requirePerm('attendance'));
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });

// শ্রেণি + তারিখ অনুযায়ী শিক্ষার্থী ও সেদিনের উপস্থিতি
router.get('/', async (req, res) => {
  const class_id = toInt(req.query.class_id), date = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date || '') ? req.query.date : today();
  if (!class_id) return res.status(400).json({ error: 'শ্রেণি বেছে নিন' });
  const { rows } = await query(
    `SELECT s.id, s.name, s.roll, a.status FROM students s LEFT JOIN attendance a ON a.student_id=s.id AND a.date=$2
      WHERE s.class_id=$1 AND s.status='active' ORDER BY s.roll NULLS LAST, s.id`, [class_id, date]);
  res.json({ date, students: rows });
});

router.post('/', async (req, res) => {
  const class_id = toInt(req.body.class_id), date = String(req.body.date || '');
  if (!class_id || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: 'শ্রেণি ও তারিখ দিন' });
  if (date > today()) return res.status(400).json({ error: 'ভবিষ্যতের তারিখে উপস্থিতি নেওয়া যায় না' });
  const recs = (Array.isArray(req.body.records) ? req.body.records : []).filter((r) => ['present', 'absent', 'leave'].includes(r.status) && toInt(r.student_id));
  if (!recs.length) return res.status(400).json({ error: 'কোনো উপস্থিতি বাছা হয়নি' });
  // শুধু এই শ্রেণির সক্রিয় শিক্ষার্থী
  const ok = new Set((await query("SELECT id FROM students WHERE class_id=$1 AND status='active'", [class_id])).rows.map((r) => String(r.id)));
  const use = recs.filter((r) => ok.has(String(toInt(r.student_id))));
  if (!use.length) return res.status(400).json({ error: 'এই শ্রেণিতে মিলছে না' });
  const ids = use.map((r) => toInt(r.student_id)), sts = use.map((r) => r.status);
  await query(
    `INSERT INTO attendance (student_id, date, status, marked_by)
     SELECT x.sid, $1::date, x.st, $4 FROM unnest($2::bigint[], $3::text[]) AS x(sid, st)
     ON CONFLICT (student_id, date) DO UPDATE SET status=EXCLUDED.status, marked_by=EXCLUDED.marked_by`, [date, ids, sts, req.user.id]);
  await log(req.user.id, 'উপস্থিতি সংরক্ষণ', `class ${class_id} ${date} (${use.length} জন)`, req.ip);
  res.json({ ok: true, saved: use.length });
});

module.exports = router;
