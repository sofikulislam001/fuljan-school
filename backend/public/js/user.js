/* ফুলজান আদর্শ বিদ্যালয় — ইউজার অ্যাপ (পাবলিক হোম + শিক্ষার্থী/অভিভাবক লগইন)
   অ্যাডমিন/শিক্ষকের লগইন এখানে নেই; তাঁরা আলাদা ঠিকানা /admin ব্যবহার করেন। */
(() => {
  'use strict';
  const { h, bn, fmtDate, createApi, authPage, loginCard, forgotCard, LOGO, SCHOOL } = window.FA;
  const app = document.getElementById('app');
  const ROLES = { student: 'শিক্ষার্থী', guardian: 'অভিভাবক' };
  const CAT = { general: 'সাধারণ', exam: 'পরীক্ষা', admission: 'ভর্তি', holiday: 'ছুটি', urgent: 'জরুরি' };
  const img = (id) => '/api/public/media/' + id;

  let me = null;          // লগইন করা শিক্ষার্থী/অভিভাবক
  let home = null;        // হোম ডেটা (ক্যাশ)
  let timer = null;       // স্লাইডশো টাইমার
  let afterLogin = null;  // লগইনের পর কোথায় যাবে

  const api = createApi('fa_user_token', () => { me = null; afterLogin = null; go('/login'); });
  const go = (p) => { location.hash = '#' + p; };
  const mount = (...n) => { app.replaceChildren(...n); window.scrollTo(0, 0); };

  // ---------- কাঠামো: হেডার + কনটেন্ট + নিচের নেভিগেশন ----------
  function page(active, ...content) {
    const header = h('header', { class: 'uhdr' },
      h('a', { href: '#/', class: 'ubrand' }, h('img', { src: LOGO, alt: '' }), h('span', {}, (home && home.school.name) || SCHOOL)),
      h('a', { href: me ? '#/me' : '#/login', class: 'ulogin' }, me ? '👤 ' + me.name.split(' ')[0] : '🔐 লগইন'));
    const items = [['/', '🏠', 'হোম'], ['/notices', '📢', 'নোটিশ'], ['/gallery', '🖼️', 'ছবি'], [me ? '/me' : '/login', '👤', me ? 'আমার তথ্য' : 'লগইন']];
    const nav = h('nav', { class: 'bottomnav always' }, items.map(([to, ic, l]) =>
      h('a', { href: '#' + to, class: to === active ? 'active' : '' }, h('span', { class: 'i' }, ic), l)));
    mount(header, h('main', { class: 'uapp' }, ...content), nav);
  }
  const loading = () => h('div', { class: 'empty', style: 'text-align:center;padding:40px 0' }, 'লোড হচ্ছে…');
  const retry = (fn) => h('div', { class: 'card', style: 'text-align:center' },
    h('div', {}, '📡 তথ্য আনা যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।'),
    h('button', { class: 'btn block', onclick: fn }, 'আবার চেষ্টা করুন'));

  async function loadHome(force) {
    if (!home || force) home = await api('/public/home');
    return home;
  }

  // ---------- ব্যানার স্লাইডশো ----------
  function slideshow(banners) {
    if (!banners.length) {
      return h('div', { class: 'hero-fallback' }, h('img', { src: LOGO, alt: '' }),
        h('div', { class: 'hf-name' }, home.school.name || SCHOOL), h('div', { class: 'hf-tag' }, home.school.tagline || ''));
    }
    let i = 0;
    const slides = banners.map((b, k) => h('div', { class: 'slide' + (k === 0 ? ' on' : '') },
      h('img', { src: img(b.id), alt: b.title || 'ব্যানার', loading: k === 0 ? 'eager' : 'lazy' }),
      (b.title || b.caption) ? h('div', { class: 'cap' }, b.title ? h('b', {}, b.title) : null, b.caption ? h('div', {}, b.caption) : null) : null));
    const dots = banners.map((_, k) => h('i', { class: k === 0 ? 'on' : '' }));
    const show = (n) => {
      i = (n + banners.length) % banners.length;
      slides.forEach((s, k) => s.classList.toggle('on', k === i));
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

  // ---------- হোম ----------
  const PUBLIC_TILES = [
    { ic: '📢', t: 'নোটিশ', to: '/notices' },
    { ic: '🖼️', t: 'অনুষ্ঠানের ছবি', to: '/gallery' },
    { ic: '🏫', t: 'স্কুল পরিচিতি', to: '/about' },
    { ic: '👩‍🏫', t: 'শিক্ষকবৃন্দ', soon: true },
    { ic: '📝', t: 'ভর্তি আবেদন', soon: true },
  ];
  const PERSONAL_TILES = [
    { ic: '👤', t: 'আমার প্রোফাইল', k: 'profile' }, { ic: '📅', t: 'উপস্থিতি', k: 'attendance' },
    { ic: '📊', t: 'ফলাফল', k: 'result' }, { ic: '🪪', t: 'অ্যাডমিট কার্ড', k: 'admit' },
    { ic: '🏅', t: 'সার্টিফিকেট', k: 'certificate' }, { ic: '💰', t: 'ফি ও পেমেন্ট', k: 'fees' },
  ];
  const tile = (x, onclick) => h('button', { class: 'tile' + (x.soon ? ' soon' : '') + (x.lock ? ' lock' : ''), onclick: x.soon ? () => alert('এই অংশটি শীঘ্রই যুক্ত হবে') : onclick },
    h('span', { class: 'ic' }, x.ic), x.t, x.soon ? h('em', {}, 'শীঘ্রই') : null);

  async function pageHome() {
    page('/', loading());
    try { await loadHome(true); } catch { return page('/', retry(pageHome)); }
    const s = home.school;
    page('/',
      slideshow(home.banners),
      h('div', { class: 'welcome card' }, h('b', {}, 'স্বাগতম!'), h('div', {}, s.tagline || 'শিক্ষা, শৃঙ্খলা, উন্নয়ন')),
      h('div', { class: 'tiles' }, PUBLIC_TILES.map((x) => tile(x, () => go(x.to)))),
      h('h3', { class: 'sec' }, me ? 'আমার তথ্য' : 'আমার তথ্য (লগইন করে দেখুন)'),
      h('div', { class: 'tiles' }, PERSONAL_TILES.map((x) => tile({ ...x, lock: !me }, () => {
        if (!me) { afterLogin = '/me/' + x.k; go('/login'); } else go('/me/' + x.k);
      }))),
      home.notices.length ? h('div', {},
        h('h3', { class: 'sec' }, 'সাম্প্রতিক নোটিশ'),
        h('div', { class: 'card' }, h('ul', { class: 'list' }, home.notices.map((n) =>
          h('li', { onclick: () => go('/notices'), style: 'cursor:pointer' }, n.title, h('small', {}, (CAT[n.category] || '') + ' • ' + fmtDate(n.created_at)))))))
        : null,
      home.gallery.length ? h('div', {},
        h('h3', { class: 'sec' }, 'অনুষ্ঠানের ছবি', h('a', { href: '#/gallery', class: 'more' }, 'সব দেখুন →')),
        h('div', { class: 'strip' }, home.gallery.slice(0, 8).map((g) => h('img', { src: img(g.id), alt: g.title || 'ছবি', loading: 'lazy', onclick: () => lightbox(g) }))))
        : null,
      footerInfo(s));
  }

  const footerInfo = (s) => h('div', { class: 'ufoot' },
    s.address ? h('div', {}, '📍 ' + s.address) : null,
    s.phone ? h('div', {}, '📞 ', h('a', { href: 'tel:' + s.phone.replace(/[^\d+]/g, '') }, s.phone)) : null,
    s.email ? h('div', {}, '✉️ ', h('a', { href: 'mailto:' + s.email }, s.email)) : null,
    h('div', { class: 'copy' }, '© ' + (s.name || SCHOOL)));

  // ---------- গ্যালারি ----------
  function lightbox(g) {
    const box = h('div', { class: 'lightbox', onclick: () => box.remove() },
      h('img', { src: img(g.id), alt: g.title || '' }),
      (g.title || g.caption) ? h('div', { class: 'lb-cap' }, g.title ? h('b', {}, g.title) : null, g.caption ? h('div', {}, g.caption) : null) : null,
      h('button', { class: 'lb-x', 'aria-label': 'বন্ধ' }, '✕'));
    document.body.append(box);
  }
  async function pageGallery() {
    page('/gallery', loading());
    try { await loadHome(true); } catch { return page('/gallery', retry(pageGallery)); }
    page('/gallery', h('h2', { class: 'page' }, 'অনুষ্ঠানের ছবি'),
      home.gallery.length
        ? h('div', { class: 'photo-grid' }, home.gallery.map((g) => h('figure', { onclick: () => lightbox(g) },
            h('img', { src: img(g.id), alt: g.title || 'ছবি', loading: 'lazy' }), g.title ? h('figcaption', {}, g.title) : null)))
        : h('div', { class: 'card empty' }, 'এখনো কোনো ছবি যোগ করা হয়নি'));
  }

  // ---------- নোটিশ ----------
  async function pageNotices() {
    page('/notices', loading());
    let d; try { d = await api('/public/notices'); } catch { return page('/notices', retry(pageNotices)); }
    page('/notices', h('h2', { class: 'page' }, 'নোটিশ বোর্ড'),
      d.notices.length ? d.notices.map((n) => h('div', { class: 'card notice' + (n.category === 'urgent' ? ' urgent' : '') },
        h('div', { class: 'nmeta' }, h('span', { class: 'badge' }, CAT[n.category] || 'সাধারণ'), h('small', {}, fmtDate(n.created_at))),
        h('b', {}, n.title), n.body ? h('p', {}, n.body) : null))
        : h('div', { class: 'card empty' }, 'এখনো কোনো নোটিশ নেই'));
  }

  // ---------- স্কুল পরিচিতি ----------
  async function pageAbout() {
    page('/', loading());
    try { await loadHome(); } catch { return page('/', retry(pageAbout)); }
    const s = home.school;
    page('/', h('h2', { class: 'page' }, 'স্কুল পরিচিতি'),
      h('div', { class: 'card', style: 'text-align:center' }, h('img', { src: LOGO, class: 'login-logo', alt: '' }),
        h('h3', { style: 'margin-top:8px' }, s.name || SCHOOL), s.established ? h('div', { class: 'empty' }, 'স্থাপিত: ' + s.established + ' ইং') : null,
        s.tagline ? h('p', { style: 'margin-top:8px' }, s.tagline) : null),
      footerInfo(s));
  }

  // ---------- লগইন ----------
  function pageLogin() {
    if (me) return go('/me');
    mount(authPage(SCHOOL, 'শিক্ষার্থী ও অভিভাবক লগইন',
      loginCard({ roles: ROLES, api, onForgot: () => go('/forgot'), onLogin: (u) => { me = u; const to = afterLogin || '/me'; afterLogin = null; go(to); } }),
      h('div', { style: 'text-align:center;margin-top:10px' }, h('a', { href: '#/', class: 'link' }, '← হোম পেজে ফিরে যান'))));
  }
  function pageForgot() {
    mount(authPage('পাসওয়ার্ড রিসেট', 'অনুরোধ পাঠিয়ে স্কুল অফিস থেকে কোড নিন',
      forgotCard({ api, onBack: () => go('/login'), onDone: () => { alert('পাসওয়ার্ড বদলানো হয়েছে, এখন লগইন করুন'); go('/login'); } })));
  }

  // ---------- লগইনের পর: আমার তথ্য ----------
  const SECTION_NAME = Object.fromEntries(PERSONAL_TILES.map((x) => [x.k, x.t]));
  function pageMe() {
    if (!me) { afterLogin = '/me'; return go('/login'); }
    page('/me',
      h('div', { class: 'card', style: 'display:flex;align-items:center;gap:12px' },
        h('div', { style: 'font-size:36px' }, '👤'),
        h('div', { style: 'flex:1' }, h('b', {}, me.name), h('div', { class: 'empty' }, ROLES[me.role] + ' • ' + me.username)),
        h('button', { class: 'btn ghost', onclick: () => { api.store.token = null; me = null; go('/'); } }, 'লগআউট')),
      h('h3', { class: 'sec' }, 'আমার তথ্য'),
      h('div', { class: 'tiles' }, PERSONAL_TILES.map((x) => tile(x, () => go('/me/' + x.k)))));
  }
  function pageSection(k) {
    if (!me) { afterLogin = '/me/' + k; return go('/login'); }
    page('/me', h('button', { class: 'link', onclick: () => go('/me') }, '← আমার তথ্য'),
      h('h2', { class: 'page' }, SECTION_NAME[k] || 'তথ্য'),
      h('div', { class: 'card empty' }, 'স্কুল অফিস থেকে এই তথ্য যুক্ত করা হলে এখানে দেখা যাবে।'));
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
    if (p === '/login') return pageLogin();
    if (p === '/forgot') return pageForgot();
    if (p === '/me') return pageMe();
    if (p.startsWith('/me/')) return pageSection(p.slice(4));
    go('/');
  }
  window.addEventListener('hashchange', route);

  (async function boot() {
    if (api.store.token) {
      try {
        const u = (await api('/auth/me')).user;
        if (u.role === 'student' || u.role === 'guardian') me = u; else api.store.token = null;
      } catch { /* টোকেন অচল হলে পাবলিক হোমই দেখাবে */ }
    }
    route();
  })();
})();
