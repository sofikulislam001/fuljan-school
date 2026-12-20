const jwt = require('jsonwebtoken');
const { query } = require('../db');

const secret = () => {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 32) throw new Error('JWT_SECRET কমপক্ষে ৩২ অক্ষরের হতে হবে');
  return s;
};

function sign(user) {
  return jwt.sign({ uid: user.id, role: user.role }, secret(), { expiresIn: user.role === 'student' ? '30d' : '12h' });
}

// টোকেন যাচাই করে ডেটাবেজ থেকে সর্বশেষ ইউজার লোড করে (নিষ্ক্রিয় ইউজার সাথে সাথে আটকে যাবে)
async function requireAuth(req, res, next) {
  try {
    const h = req.headers.authorization || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'লগইন প্রয়োজন' });
    const payload = jwt.verify(token, secret());
    const { rows } = await query(
      'SELECT id, role, username, name, student_id, teacher_id, permissions, active FROM users WHERE id=$1',
      [payload.uid]
    );
    const u = rows[0];
    if (!u || !u.active) return res.status(401).json({ error: 'অ্যাকাউন্ট নিষ্ক্রিয় বা পাওয়া যায়নি' });
    req.user = u;
    next();
  } catch (e) {
    return res.status(401).json({ error: 'সেশন শেষ, আবার লগইন করুন' });
  }
}

// রোল ভিত্তিক অ্যাক্সেস (RBAC)
const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'এই কাজের অনুমতি নেই' });

// শিক্ষকের জন্য অ্যাডমিনের দেওয়া টুল-অনুমতি (admin সবকিছু পারে)
const PERMS = ['students', 'attendance', 'notices', 'media'];
const requirePerm = (key) => (req, res, next) => {
  const u = req.user;
  if (u.role === 'admin') return next();
  if (u.role === 'teacher' && Array.isArray(u.permissions) && u.permissions.includes(key)) return next();
  return res.status(403).json({ error: 'এই টুল ব্যবহারের অনুমতি আপনাকে দেওয়া হয়নি' });
};

module.exports = { sign, requireAuth, requireRole, requirePerm, PERMS };
