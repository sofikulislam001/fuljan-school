// লগইন করা শিক্ষার্থীর নিজের তথ্য (শুধু নিজের student_id-র ডেটা)
const express = require('express');
const { query } = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth, requireRole('student'));
router.use((req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); });

router.get('/profile', async (req, res) => {
  const { rows } = await query(
    `SELECT s.id, s.name, s.gender, s.dob, s.roll, s.phone, s.father_name, s.mother_name, s.guardian_name, s.present_address,
            c.name AS class_name, sec.name AS section_name, y.name AS year_name, (s.photo_data IS NOT NULL) AS has_photo
       FROM students s LEFT JOIN classes c ON c.id=s.class_id LEFT JOIN sections sec ON sec.id=s.section_id
       LEFT JOIN academic_years y ON y.id=s.year_id WHERE s.id=$1`, [req.user.student_id]);
  if (!rows[0]) return res.status(404).json({ error: 'তথ্য পাওয়া যায়নি' });
  res.json({ student: rows[0] });
});

router.get('/photo', async (req, res) => {
  const { rows } = await query('SELECT photo_data, photo_mime FROM students WHERE id=$1', [req.user.student_id]);
  if (!rows[0] || !rows[0].photo_data) return res.status(404).end();
  res.set({ 'Content-Type': rows[0].photo_mime, 'Cache-Control': 'private, max-age=300' });
  res.send(rows[0].photo_data);
});

router.get('/attendance', async (req, res) => {
  const [recent, sum] = await Promise.all([
    query("SELECT to_char(date,'YYYY-MM-DD') AS date, status FROM attendance WHERE student_id=$1 ORDER BY date DESC LIMIT 60", [req.user.student_id]),
    query(`SELECT count(*) FILTER (WHERE status='present')::int AS present, count(*) FILTER (WHERE status='absent')::int AS absent,
                  count(*) FILTER (WHERE status='leave')::int AS leave
             FROM attendance WHERE student_id=$1 AND date >= date_trunc('month', now() AT TIME ZONE 'Asia/Dhaka')`, [req.user.student_id]),
  ]);
  res.json({ month: sum.rows[0], recent: recent.rows });
});

module.exports = router;
