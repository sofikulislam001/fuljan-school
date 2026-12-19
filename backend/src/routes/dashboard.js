const router = require('express').Router();
const { query } = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');

// অ্যাডমিন ড্যাশবোর্ড
router.get('/', requireAuth, requireRole('admin'), async (req, res) => {
  const q = async (sql, p) => (await query(sql, p)).rows;

  const [[s], [t], [c], [att], [adm], [fin], notices, recent] = await Promise.all([
    q("SELECT count(*)::int AS n FROM students WHERE status='active'"),
    q('SELECT count(*)::int AS n FROM teachers WHERE active'),
    q('SELECT count(*)::int AS n FROM classes'),
    q(`SELECT count(*) FILTER (WHERE status='present')::int AS present,
              count(*) FILTER (WHERE status IN ('absent','leave'))::int AS absent
       FROM attendance WHERE date = (now() AT TIME ZONE 'Asia/Dhaka')::date`),
    q(`SELECT count(*) FILTER (WHERE created_at >= date_trunc('month', now() AT TIME ZONE 'Asia/Dhaka'))::int AS this_month,
              count(*) FILTER (WHERE status='pending')::int AS pending
       FROM admissions`),
    q(`SELECT coalesce(sum(amount) FILTER (WHERE type='income'),0)::float AS income,
              coalesce(sum(amount) FILTER (WHERE type='expense'),0)::float AS expense
       FROM transactions
       WHERE date >= date_trunc('month', (now() AT TIME ZONE 'Asia/Dhaka')::date)::date`),
    q('SELECT id, title, category, created_at FROM notices ORDER BY created_at DESC LIMIT 5'),
    q(`SELECT a.action, a.detail, a.created_at, u.name AS user_name
       FROM activity_log a LEFT JOIN users u ON u.id=a.user_id
       ORDER BY a.created_at DESC LIMIT 8`),
  ]);

  res.json({
    students: s.n,
    teachers: t.n,
    classes: c.n,
    today_present: att.present,
    today_absent: att.absent,
    new_admissions: adm.this_month,
    pending_admissions: adm.pending,
    income_month: fin.income,
    expense_month: fin.expense,
    notices,
    recent_activity: recent,
  });
});

module.exports = router;
