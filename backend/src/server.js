require('dotenv').config();
require('express-async-errors'); // async route এরর ধরার জন্য
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');

const app = express();
app.set('trust proxy', 1); // Render/Vercel এর পেছনে সঠিক IP পেতে

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
      connectSrc: ["'self'"],
    },
  },
}));

const origins = (process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
app.use(cors(origins.length ? { origin: origins } : { origin: false }));
// ছবি আপলোডের রুটে বড় বডি (ক্লায়েন্ট ছবি ছোট করে পাঠায়); Vercel-এর সীমা ~৪.৫MB
app.use(['/api/media', '/api/students', '/api/teachers'], express.json({ limit: '3mb' }));
app.use(express.json({ limit: '1mb' }));

app.get('/health', (req, res) => res.json({ ok: true })); // Render ঘুম ভাঙানো/মনিটরিং

app.use('/api/auth', require('./routes/auth'));
app.use('/api/dashboard', require('./routes/dashboard'));
const media = require('./routes/media');
app.use('/api/public', media.publicRouter);   // লগইন ছাড়াই: হোম, ছবি, নোটিশ
app.use('/api/media', media.adminRouter);     // অ্যাডমিন: ছবি আপলোড/ক্রম/মোছা
app.use('/api/settings', require('./routes/settings'));
app.use('/api/students', require('./routes/students'));
const teachers = require('./routes/teachers');
app.use('/api/public', teachers.publicRouter);
app.use('/api/teachers', teachers.router);
app.use('/api/notices', require('./routes/notices'));
app.use('/api/attendance', require('./routes/attendance'));
app.use('/api/me', require('./routes/me'));

app.use('/api', (req, res) => res.status(404).json({ error: 'পাওয়া যায়নি' }));

// পেজ/JS/CSS প্রতিবার সার্ভারে যাচাই হয় (no-cache + ETag): নতুন ডিপ্লয় করলে সবার ফোনে পরের বার খোলার সময়ই আপডেট চলে আসে।
// লোগো/ছবি ক্যাশ থাকে, তাই ডেটা কম খরচ হয়।
app.use(express.static(path.join(__dirname, '..', 'public'), {
  etag: true,
  extensions: ['html'],   // /admin → admin.html
  setHeaders(res, filePath) {
    if (/\.(html|js|css)$/.test(filePath) || /sw\.js$/.test(filePath)) res.setHeader('Cache-Control', 'no-cache');
    else if (/\/fonts\//.test(filePath)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    else res.setHeader('Cache-Control', 'public, max-age=86400');
  },
}));

// async route-এর এরর ধরার জন্য
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'ছবির সাইজ অনেক বড়' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'অনুরোধের ফরম্যাট ঠিক নয়' });
  console.error(err);
  res.status(500).json({ error: 'সার্ভারে সমস্যা হয়েছে, আবার চেষ্টা করুন' });
});

const port = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(port, () => console.log(`ফুলজান আদর্শ বিদ্যালয় সার্ভার চালু: http://localhost:${port}`));
}
module.exports = app;
