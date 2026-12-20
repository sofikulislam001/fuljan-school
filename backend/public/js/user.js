/* ফুলজান আদর্শ বিদ্যালয় — ইউজার অ্যাপ (পাবলিক হোম + শিক্ষার্থী/অভিভাবক লগইন)
   অ্যাডমিন/শিক্ষকের লগইন এখানে নেই; তাঁরা আলাদা ঠিকানা /admin ব্যবহার করেন। */
(() => {
  'use strict';
  const { h, ic, bn, fmtDate, createApi, authPage, studentLoginCard, skeleton, hideSplash, LOGO, SCHOOL } = window.FA;
  const app = document.getElementById('app');
  const CAT = { general: 'সাধারণ', exam: 'পরীক্ষা', admission: 'ভর্তি', holiday: 'ছুটি', urgent: 'জরুরি' };
  const img = (id) => '/api/public/media/' + id;

  let me = null;          // লগইন করা শিক্ষার্থী/অভিভাবক
  let home = null;        // হোম ডেটা
  let classes = null;     // লগইনের শ্রেণি-তালিকা
  let timer = null;       // স্লাইডশো টাইমার
  let afterLogin = null;  // লগইনের পর কোথায় যাবে
  let photoUrl = null;    // নিজের ছবির blob URL

  const api = createApi('fa_user_token', () => { me = null; photoUrl = null; afterLogin = null; go('/login'); });
  const go = (p) => { location.hash = '#' + p; };
  const mount = (...n) => { const w = h('div', { class: 'page-in' }, ...n); app.replaceChildren(w); window.scrollTo(0, 0); };
  const cached = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const cache = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } };

  // ---------- কাঠামো: হেডার + কনটেন্ট + নিচের নেভিগেশন ----------
  const avatar = (cls) => {
    const a = h('div', { class: cls || 'avatar' }, ic('user-round'));
    if (me && photoUrl) a.replaceChildren(h('img', { src: photoUrl, alt: '' }));
    return a;
  };
  // সরকারি সাইটের মতো লাল নোটিশ-টিকার (ডানে→বামে চলে, চাপলে নোটিশ পেজ)
  function ticker() {
    const list = (home && home.notices) || [];
    if (!list.length) return null;
    const chars = list.reduce((a, n) => a + n.title.length, 0);
    const reps = Math.max(1, Math.ceil(90 / Math.max(1, chars)));   // কম নোটিশ হলেও টিকার ভরা থাকে
    const items = Array.from({ length: reps }, () => list).flat().map((n) => h('span', { class: 'tk-i' + (n.category === 'urgent' ? ' urg' : '') }, ic('megaphone'), n.title));
    const dur = Math.max(14, chars * reps * 0.32);
    const track = h('div', { class: 'tk-track', style: `animation-duration:${dur}s` }, items, items.map((x) => x.cloneNode(true)));
    return h('a', { class: 'ticker', href: '#/notices', 'aria-label': 'সর্বশেষ নোটিশ' }, h('span', { class: 'tk-l' }, h('i', { class: 'live' }), 'নোটিশ'), h('div', { class: 'tk-w' }, track));
  }
  function page(active, { hero, slim, pull } = {}, ...content) {
    const s = (home && home.school) || {};
    const head = h('header', { class: 'uhead' + (slim ? ' slim' : '') },
      h('div', { class: 'utop' },
        h('a', { href: '#/', class: 'ubrand' }, h('img', { src: LOGO, alt: '' }), h('div', {}, h('b', {}, s.name || SCHOOL), h('small', {}, s.tagline || 'আলোকিত ভবিষ্যতের পথে'))),
        h('a', { href: me ? '#/me' : '#/login', class: 'ubtn', 'aria-label': me ? 'আমার তথ্য' : 'লগইন' }, me && photoUrl ? h('img', { src: photoUrl, alt: '' }) : ic(me ? 'user-round' : 'log-in'))));
    const items = [['/', 'house', 'হোম'], ['/notices', 'megaphone', 'নোটিশ'], ['/gallery', 'images', 'ছবি'], [me ? '/me' : '/login', me ? 'user-round' : 'log-in', me ? 'আমার তথ্য' : 'লগইন']];
    const nav = h('nav', { class: 'bottomnav' }, items.map(([to, icn, l]) =>
      h('a', { href: '#' + to, class: to === active ? 'active' : '' }, ic(icn), l)));
    const tk = slim && active === '/notices' ? null : ticker();
    mount(tk, head, h('main', { class: 'uapp' + (pull ? ' pull' : '') }, hero || null, ...content), nav);
  }
  const retry = (fn) => h('div', { class: 'card empty' }, ic('wifi-off', 'big'),
    h('div', { style: 'margin:8px 0' }, 'তথ্য আনা যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।'),
    h('button', { class: 'btn', onclick: fn }, ic('refresh-cw'), 'আবার চেষ্টা করুন'));

  // হোম ডেটা: আগের বারের ক্যাশ থেকে সাথে সাথে দেখায়, পেছনে নতুনটা এনে আপডেট করে
  async function loadHome() {
    const fresh = await api('/public/home'); home = fresh; cache('fa_home', fresh); return fresh;
  }

  // ---------- ব্যানার স্লাইডশো ----------
  function slideshow(banners, s) {
    if (!banners.length) {
      return h('div', { class: 'hero-fallback' }, h('img', { src: LOGO, alt: '' }), h('div', { class: 'hf-name' }, s.name || SCHOOL), h('div', { class: 'hf-tag' }, s.tagline || ''));
    }
    let i = 0;
    const slides = banners.map((b, k) => h('div', { class: 'slide' + (k === 0 ? ' on' : '') },
      h('img', { src: img(b.id), alt: b.title || 'ব্যানার', loading: k === 0 ? 'eager' : 'lazy', decoding: 'async' }),
      (b.title || b.caption) ? h('div', { class: 'cap' }, b.title ? h('b', {}, b.title) : null, b.caption ? h('div', {}, b.caption) : null) : null));
    const dots = banners.map((_, k) => h('i', { class: k === 0 ? 'on' : '' }));
    const show = (n) => {
      i = (n + banners.length) % banners.length;
      slides.forEach((x, k) => x.classList.toggle('on', k === i));
      dots.forEach((d, k) => d.classList.toggle('on', k === i));
    };
    const start = () => { clearInterval(timer); if (banners.length > 1) timer = setInterval(() => show(i + 1), 4500); };
    const box = h('div', { class: 'slides' }, slides, banners.length > 1 ? h('div', { class: 'dots' }, dots) : null);
    let x0 = null;   // সোয়াইপ
    box.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; clearInterval(timer); }, { passive: true });
    box.addEventListener('touchend', (e) => {
      if (x0 != null) { const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) show(i + (dx < 0 ? 1 : -1)); }
      x0 = null; start();
    });
    start();
    return box;
  }

  // ---------- টাইল ----------
  const PUBLIC_TILES = [
    { icn: 'megaphone', t: 'নোটিশ', to: '/notices', c: 'c3' },
    { icn: 'images', t: 'অনুষ্ঠানের ছবি', to: '/gallery', c: 'c5' },
    { icn: 'school', t: 'স্কুল পরিচিতি', to: '/about', c: 'c1' },
    { icn: 'graduation-cap', t: 'শিক্ষকবৃন্দ', to: '/teachers', c: 'c4' },
    { icn: 'notebook-pen', t: 'ভর্তি আবেদন', soon: true, c: 'c2' },
    { icn: 'phone', t: 'যোগাযোগ', to: '/about', c: 'c6' },
  ];
  const PERSONAL = [
    { icn: 'contact', t: 'আমার প্রোফাইল', k: 'profile', c: 'c1' },
    { icn: 'calendar-check', t: 'উপস্থিতি', k: 'attendance', c: 'c2' },
    { icn: 'chart-column', t: 'ফলাফল', k: 'result', c: 'c3', soon: true },
    { icn: 'id-card', t: 'অ্যাডমিট কার্ড', k: 'admit', c: 'c4', soon: true },
    { icn: 'award', t: 'সার্টিফিকেট', k: 'certificate', c: 'c5', soon: true },
    { icn: 'wallet', t: 'ফি ও পেমেন্ট', k: 'fees', c: 'c6', soon: true },
  ];
  let ti = 0;
  const tile = (x, onclick) => h('button', { style: `--i:${ti++ % 9}`, class: 'tile' + (x.soon ? ' soon' : '') + (x.lock ? ' lock' : ''), onclick: x.soon ? () => toast('এই অংশটি শীঘ্রই যুক্ত হবে') : onclick },
    h('span', { class: 'ti ' + x.c }, ic(x.icn)), x.t, x.soon ? h('em', {}, 'শীঘ্রই') : null, x.lock ? ic('lock', 'lk') : null);
  function toast(t) {
    const el = h('div', { style: 'position:fixed;left:50%;bottom:110px;transform:translateX(-50%);background:#111c3a;color:#fff;padding:10px 18px;border-radius:999px;z-index:70;font-size:14px;box-shadow:0 8px 24px rgba(0,0,0,.3)' }, t);
    document.body.append(el); setTimeout(() => el.remove(), 2000);
  }

  // ---------- হোম ----------
  function renderHome() {
    const s = home.school; ti = 0;
    const greet = me
      ? h('a', { class: 'card greet', href: '#/me', style: 'text-decoration:none;color:inherit' }, avatar(),
          h('div', { style: 'flex:1;min-width:0' }, h('div', { class: 'g1' }, 'স্বাগতম, ' + me.name), h('div', { class: 'g2' }, 'আপনার তথ্য দেখুন')), ic('chevron-right'))
      : h('a', { class: 'card cta', href: '#/login' }, h('span', { class: 'ci' }, ic('lock-keyhole')),
          h('div', {}, h('b', {}, 'শিক্ষার্থী ও অভিভাবক লগইন'), h('small', {}, 'শ্রেণি, রোল ও মোবাইল নম্বর দিয়ে নিজের তথ্য দেখুন')), ic('chevron-right'));
    page('/', { pull: true, hero: slideshow(home.banners, s) },
      greet,
      h('h3', { class: 'sec' }, 'সেবাসমূহ'),
      h('div', { class: 'tiles' }, PUBLIC_TILES.map((x) => tile(x, () => go(x.to)))),
      h('h3', { class: 'sec' }, 'আমার তথ্য', me ? null : h('span', { class: 'badge' }, 'লগইন প্রয়োজন')),
      h('div', { class: 'tiles' }, PERSONAL.map((x) => tile({ ...x, lock: !me && !x.soon }, () => { if (!me) { afterLogin = '/me/' + x.k; go('/login'); } else go('/me/' + x.k); }))),
      home.notices.length ? h('div', {},
        h('h3', { class: 'sec' }, 'সাম্প্রতিক নোটিশ', h('a', { href: '#/notices', class: 'more' }, 'সব দেখুন', ic('chevron-right'))),
        h('div', { class: 'card', style: 'padding:6px 16px' }, h('ul', { class: 'list' }, home.notices.map((n) =>
          h('li', { onclick: () => go('/notices'), style: 'cursor:pointer' }, h('span', { class: 'dot c3' }, ic('megaphone')),
            h('div', {}, n.title, h('small', {}, (CAT[n.category] || '') + ' • ' + fmtDate(n.created_at))))))))
        : null,
      home.gallery.length ? h('div', {},
        h('h3', { class: 'sec' }, 'অনুষ্ঠানের ছবি', h('a', { href: '#/gallery', class: 'more' }, 'সব দেখুন', ic('chevron-right'))),
        h('div', { class: 'strip' }, home.gallery.slice(0, 10).map((g) => h('img', { src: img(g.id), alt: g.title || 'ছবি', loading: 'lazy', decoding: 'async', onclick: () => lightbox(g) }))))
        : null,
      footerInfo(s));
  }
  async function pageHome() {
    const c = cached('fa_home');
    if (!home && c) home = c;
    if (home) renderHome();          // ক্যাশ থেকে সাথে সাথে
    else page('/', { slim: true }, skeleton(1, 190), skeleton(2, 96));
    try {
      const before = JSON.stringify(home);
      await loadHome();
      if (JSON.stringify(home) !== before && (location.hash.slice(1) || '/') === '/') renderHome();
    } catch { if (!home) page('/', { slim: true }, retry(pageHome)); }
  }

  const footerInfo = (s) => h('div', { class: 'ufoot' },
    s.address ? h('div', {}, ic('map-pin'), ' ' + s.address) : null,
    s.phone ? h('div', {}, ic('phone'), ' ', h('a', { href: 'tel:' + s.phone.replace(/[^\d+]/g, '') }, s.phone)) : null,
    s.email ? h('div', {}, ic('mail'), ' ', h('a', { href: 'mailto:' + s.email }, s.email)) : null,
    h('div', { class: 'copy' }, '© ' + (s.name || SCHOOL)));

  // ---------- গ্যালারি ----------
  function lightbox(g) {
    const box = h('div', { class: 'lightbox', onclick: () => box.remove() },
      h('img', { src: img(g.id), alt: g.title || '' }),
      (g.title || g.caption) ? h('div', { class: 'lb-cap' }, g.title ? h('b', {}, g.title) : null, g.caption ? h('div', {}, g.caption) : null) : null,
      h('button', { class: 'lb-x', 'aria-label': 'বন্ধ' }, ic('x')));
    document.body.append(box);
  }
  async function ensureHome() { if (!home) home = cached('fa_home'); if (!home) await loadHome(); }
  async function pageGallery() {
    page('/gallery', { slim: true }, skeleton(4, 120));
    try { await ensureHome(); } catch { return page('/gallery', { slim: true }, retry(pageGallery)); }
    page('/gallery', { slim: true }, h('h2', { class: 'page' }, ic('images'), 'অনুষ্ঠানের ছবি'),
      home.gallery.length
        ? h('div', { class: 'photo-grid' }, home.gallery.map((g) => h('figure', { onclick: () => lightbox(g) },
            h('img', { src: img(g.id), alt: g.title || 'ছবি', loading: 'lazy', decoding: 'async' }), g.title ? h('figcaption', {}, g.title) : null)))
        : h('div', { class: 'card empty' }, 'এখনো কোনো ছবি যোগ করা হয়নি'));
  }

  // ---------- নোটিশ ----------
  async function pageNotices() {
    page('/notices', { slim: true }, skeleton(3, 90));
    let d; try { d = await api('/public/notices'); } catch { return page('/notices', { slim: true }, retry(pageNotices)); }
    page('/notices', { slim: true }, h('h2', { class: 'page' }, ic('megaphone'), 'নোটিশ বোর্ড'),
      d.notices.length ? d.notices.map((n) => h('div', { class: 'card notice' + (n.category === 'urgent' ? ' urgent' : '') },
        h('div', { class: 'nmeta' }, h('span', { class: 'badge' + (n.category === 'urgent' ? ' r' : '') }, CAT[n.category] || 'সাধারণ'), h('small', {}, fmtDate(n.created_at))),
        h('b', {}, n.title), n.body ? h('p', {}, n.body) : null))
        : h('div', { class: 'card empty' }, 'এখনো কোনো নোটিশ নেই'));
  }

  // ---------- শিক্ষকবৃন্দ ----------
  async function pageTeachers() {
    page('/', { slim: true }, skeleton(4, 80));
    let d; try { d = await api('/public/teachers'); } catch { return page('/', { slim: true }, retry(pageTeachers)); }
    page('/', { slim: true }, h('h2', { class: 'page' }, ic('graduation-cap'), 'শিক্ষকবৃন্দ'),
      d.teachers.length ? h('div', { class: 'tgrid' }, d.teachers.map((t) => h('div', { class: 'card tcard' },
        h('div', { class: 'avatar big' }, t.has_photo ? h('img', { src: '/api/public/teacher-photo/' + t.id, alt: t.name, loading: 'lazy' }) : ic('user-round')),
        h('b', {}, t.name), t.designation ? h('span', { class: 'badge' }, t.designation) : null,
        t.subject ? h('small', {}, 'বিষয়: ' + t.subject) : null, t.qualification ? h('small', {}, t.qualification) : null)))
        : h('div', { class: 'card empty' }, 'শিক্ষকদের তথ্য শীঘ্রই যুক্ত হবে'));
  }

  // ---------- স্কুল পরিচিতি ----------
  async function pageAbout() {
    page('/', { slim: true }, skeleton(2, 120));
    try { await ensureHome(); } catch { return page('/', { slim: true }, retry(pageAbout)); }
    const s = home.school;
    page('/', { slim: true }, h('h2', { class: 'page' }, ic('school'), 'স্কুল পরিচিতি'),
      h('div', { class: 'card', style: 'text-align:center' }, h('img', { src: LOGO, class: 'login-logo', style: 'width:84px;height:84px;border-color:#eaf0ff', alt: '' }),
        h('h3', { style: 'margin-top:10px;justify-content:center' }, s.name || SCHOOL), s.established ? h('div', { class: 'empty' }, 'স্থাপিত: ' + s.established + ' ইং') : null,
        s.tagline ? h('p', { style: 'margin-top:6px' }, s.tagline) : null),
      footerInfo(s));
  }

  // ---------- লগইন ----------
  async function pageLogin() {
    if (me) return go('/me');
    let cl = classes || cached('fa_classes');
    if (!cl) { mount(authPage(SCHOOL, 'শিক্ষার্থী ও অভিভাবক লগইন', h('div', { class: 'card login-card' }, skeleton(3, 48)))); }
    try { cl = classes = (await api('/public/classes')).classes; cache('fa_classes', cl); }
    catch { if (!cl) return mount(authPage(SCHOOL, '', h('div', { style: 'width:100%;max-width:420px' }, retry(pageLogin)))); }
    mount(authPage(SCHOOL, 'শিক্ষার্থী ও অভিভাবক লগইন',
      studentLoginCard({ api, classes: cl, onLogin: async (u) => { me = u; await loadPhoto(); const to = afterLogin || '/me'; afterLogin = null; go(to); } }),
      h('div', { style: 'text-align:center;margin-top:12px' }, h('a', { href: '#/', class: 'link' }, ic('arrow-left'), 'হোম পেজে ফিরে যান'))));
  }

  // ---------- লগইনের পর ----------
  async function loadPhoto() {
    if (!me) return;
    try {
      const r = await fetch('/api/me/photo', { headers: { Authorization: 'Bearer ' + api.store.token } });
      if (r.ok) photoUrl = URL.createObjectURL(await r.blob());
    } catch { /* ছবি ছাড়াই চলবে */ }
  }
  const SECTION = Object.fromEntries(PERSONAL.map((x) => [x.k, x]));
  const logout = () => { api.store.token = null; me = null; photoUrl = null; go('/'); };

  async function pageMe() {
    if (!me) { afterLogin = '/me'; return go('/login'); }
    page('/me', { slim: true }, skeleton(1, 180), skeleton(3, 56));
    let st; try { st = (await api('/me/profile')).student; } catch (e) { return e.message === 'unauthorized' ? null : page('/me', { slim: true }, retry(pageMe)); }
    page('/me', { slim: true },
      h('div', { class: 'card profile-hero' }, avatar(), h('h2', {}, st.name),
        h('div', { class: 'chips' }, st.class_name ? h('span', { class: 'badge' }, 'শ্রেণি: ' + st.class_name) : null, h('span', { class: 'badge g' }, 'রোল: ' + bn(st.roll)),
          st.section_name ? h('span', { class: 'badge a' }, 'শাখা: ' + st.section_name) : null)),
      h('h3', { class: 'sec' }, 'আমার তথ্য'),
      h('div', { class: 'tiles' }, PERSONAL.map((x) => tile(x, () => go('/me/' + x.k)))),
      h('button', { class: 'btn danger block', onclick: logout }, ic('log-out'), 'লগআউট'));
  }

  async function sectionProfile() {
    page('/me', { slim: true }, skeleton(4, 56));
    let st; try { st = (await api('/me/profile')).student; } catch (e) { return e.message === 'unauthorized' ? null : page('/me', { slim: true }, retry(sectionProfile)); }
    const row = (icn, l, v) => v ? h('div', {}, ic(icn), h('div', {}, h('small', {}, l), h('b', {}, v))) : null;
    page('/me', { slim: true }, backLink(), h('h2', { class: 'page' }, ic('contact'), 'আমার প্রোফাইল'),
      h('div', { class: 'card profile-hero' }, avatar(), h('h2', {}, st.name),
        h('div', { class: 'chips' }, st.class_name ? h('span', { class: 'badge' }, 'শ্রেণি: ' + st.class_name) : null, h('span', { class: 'badge g' }, 'রোল: ' + bn(st.roll)))),
      h('div', { class: 'card', style: 'margin-top:12px' }, h('div', { class: 'kv' },
        row('school', 'শ্রেণি', st.class_name), row('hash', 'রোল নম্বর', bn(st.roll)), row('calendar', 'শিক্ষাবর্ষ', st.year_name),
        row('users', 'পিতার নাম', st.father_name), row('users', 'মাতার নাম', st.mother_name), row('user-round', 'অভিভাবক', st.guardian_name),
        row('smartphone', 'মোবাইল', st.phone), row('calendar', 'জন্ম তারিখ', st.dob ? fmtDate(st.dob) : null),
        row('user-round', 'লিঙ্গ', { male: 'ছেলে', female: 'মেয়ে' }[st.gender]), row('map-pin', 'ঠিকানা', st.present_address))));
  }

  async function sectionAttendance() {
    page('/me', { slim: true }, skeleton(1, 90), skeleton(4, 52));
    let d; try { d = await api('/me/attendance'); } catch (e) { return e.message === 'unauthorized' ? null : page('/me', { slim: true }, retry(sectionAttendance)); }
    const ST = { present: ['উপস্থিত', 'g', 'circle-check'], absent: ['অনুপস্থিত', 'r', 'circle-alert'], leave: ['ছুটি', 'a', 'info'] };
    page('/me', { slim: true }, backLink(), h('h2', { class: 'page' }, ic('calendar-check'), 'উপস্থিতি'),
      h('div', { class: 'stats3' },
        h('div', { class: 's p' }, h('b', {}, bn(d.month.present)), h('span', {}, 'উপস্থিত')),
        h('div', { class: 's a' }, h('b', {}, bn(d.month.absent)), h('span', {}, 'অনুপস্থিত')),
        h('div', { class: 's l' }, h('b', {}, bn(d.month.leave)), h('span', {}, 'ছুটি'))),
      h('div', { class: 'empty', style: 'text-align:center;font-size:13px;margin-top:6px' }, 'চলতি মাসের হিসাব'),
      h('h3', { class: 'sec' }, 'সাম্প্রতিক দিন'),
      d.recent.length ? h('div', { class: 'card', style: 'padding:6px 16px' }, h('ul', { class: 'list' }, d.recent.map((r) => {
        const [t, c, icn] = ST[r.status];
        return h('li', { style: 'align-items:center' }, h('span', { class: 'dot ' + (c === 'g' ? 'c2' : c === 'r' ? 'c5' : 'c3') }, ic(icn)), h('div', { style: 'flex:1' }, fmtDate(r.date)), h('span', { class: 'badge ' + c }, t));
      }))) : h('div', { class: 'card empty' }, 'এখনো উপস্থিতির তথ্য যোগ হয়নি'));
  }

  const backLink = () => h('button', { class: 'link', style: 'margin-top:14px', onclick: () => go('/me') }, ic('arrow-left'), 'আমার তথ্য');
  function sectionSoon(k) {
    const x = SECTION[k] || { t: 'তথ্য', icn: 'info' };
    page('/me', { slim: true }, backLink(), h('h2', { class: 'page' }, ic(x.icn), x.t),
      h('div', { class: 'card empty' }, ic('sparkles'), h('div', { style: 'margin-top:8px' }, 'এই অংশটি শীঘ্রই চালু হবে। স্কুল থেকে তথ্য যুক্ত হলে এখানে দেখতে পাবেন।')));
  }
  function pageSection(k) {
    if (!me) { afterLogin = '/me/' + k; return go('/login'); }
    if (k === 'profile') return sectionProfile();
    if (k === 'attendance') return sectionAttendance();
    sectionSoon(k);
  }

  // ---------- রাউটার ----------
  function route() {
    clearInterval(timer);   // আগের পেজের স্লাইডশো বন্ধ
    document.querySelectorAll('.lightbox').forEach((e) => e.remove());
    const p = location.hash.slice(1) || '/';
    if (p === '/') return pageHome();
    if (p === '/gallery') return pageGallery();
    if (p === '/notices') return pageNotices();
    if (p === '/about') return pageAbout();
    if (p === '/teachers') return pageTeachers();
    if (p === '/login') return pageLogin();
    if (p === '/me') return pageMe();
    if (p.startsWith('/me/')) return pageSection(p.slice(4));
    go('/');
  }
  window.addEventListener('hashchange', route);

  (async function boot() {
    const needMe = location.hash.startsWith('#/me') && api.store.token;
    if (!needMe) route();    // টোকেন যাচাইয়ের জন্য অপেক্ষা না করেই হোম আঁকা শুরু
    if (api.store.token) {
      try {
        const u = (await api('/auth/me')).user;
        if (u.role === 'student') { me = u; loadPhoto().then(() => { if ((location.hash.slice(1) || '/') === '/') renderHome(); }); }
        else api.store.token = null;
      } catch { /* টোকেন অচল হলে পাবলিক হোমই দেখাবে */ }
    }
    if (needMe) route(); else if ((location.hash.slice(1) || '/') === '/' && home) renderHome();
    hideSplash();
  })();
})();
