// app-url.txt থেকে URL পড়ে capacitor.config.json বানায়।
// সাইটের ঠিকানা বদলালে শুধু app-url.txt বদলান ও নতুন APK বিল্ড করুন।
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const url = fs.readFileSync(path.join(root, 'app-url.txt'), 'utf8').trim().replace(/\/+$/, '');

if (!/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(url) || url.includes('REPLACE-WITH')) {
  console.error('✖ mobile/app-url.txt-এ সঠিক https:// ঠিকানা দিন (যেমন https://fuljan-school.vercel.app)');
  process.exit(1);
}

const config = {
  appId: 'com.fuljan.school',
  appName: 'ফুলজান আদর্শ বিদ্যালয়',
  webDir: 'www',
  server: {
    url,
    androidScheme: 'https',
    errorPath: 'offline.html',
    allowNavigation: [new URL(url).hostname],
  },
  backgroundColor: '#0e2f8f',   // সাইট লোড হওয়ার সময় সাদা ঝলক এড়াতে
  android: { allowMixedContent: false, backgroundColor: '#0e2f8f' },
};

fs.writeFileSync(path.join(root, 'capacitor.config.json'), JSON.stringify(config, null, 2));
console.log('✔ capacitor.config.json তৈরি:', url);
