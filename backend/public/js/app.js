/* ফুলজান আদর্শ বিদ্যালয় — ওয়েব/মোবাইল অ্যাপ (ধাপ ১: লগইন + অ্যাডমিন ড্যাশবোর্ড) */
(() => {
  'use strict';
  const app = document.getElementById('app');
  const SCHOOL = 'ফুলজান আদর্শ বিদ্যালয়';
  const LOGO = '/assets/logo.jpg';
  const ROLE_BN = { admin: 'অ্যাডমিন', teacher: 'শিক্ষক', student: 'শিক্ষার্থী', guardian: 'অভিভাবক' };
  const bn = (n) => Number(n || 0).toLocaleString('bn-BD');
  const money = (n) => '৳ ' + bn(Math.round(n || 0));

  // ---- ছোট DOM হেল্পার (textContent ব্যবহার করে — XSS নিরাপদ) ----
  function h(tag, attrs = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat()) if (k != null && k !== false) el.append(k.nodeType ? k : document.createTextNode(String(k)));
    return el;
  }
  const mount = (...nodes) => { app.replaceChildren(...nodes); window.scrollTo(0, 0); };

  // ---- API ----
  const store = {
    get token() { try { return localStorage.getItem('fa_token'); } catch { return null; } },
    set token(v) { try { v ? localStorage.setItem('fa_token', v) : localStorage.removeItem('fa_token'); } catch {} },
  };
  async function api(path, opts = {}) {
    const res = await fetch('/api' + path, {
      method: opts.method || 'GET',
      headers: { 'Content-Type': 'application/json', ...(store.token ? { Authorization: 'Bearer ' + store.token } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && store.token && !path.startsWith('/auth/login')) { store.token = null; showLogin('সেশন শেষ, আবার লগইন করুন'); throw new Error('unauthorized'); }
    if (!res.ok) throw new Error(data.error || 'কিছু একটা সমস্যা হয়েছে');
    return data;
  }

  // ================= লগইন =================
  function showLogin(notice, ok) {
    let role = 'admin';
    const msg = h('div');
    const setMsg = (t, ok) => msg.replaceChildren(t ? h('div', { class: 'msg ' + (ok ? 'ok' : 'err') }, t) : '');
    if (notice) setMsg(notice, ok);

    const user = h('input', { class: 'in', placeholder: 'ইউজারনেম', autocomplete: 'username', autocapitalize: 'none' });
    const pass = h('input', { class: 'in', type: 'password', placeholder: 'পাসওয়ার্ড', autocomplete: 'current-password' });
    const btn = h('button', { class: 'btn block', type: 'submit' }, 'লগইন করুন');

    const roleBtns = Object.entries(ROLE_BN).map(([k, v]) =>
      h('button', { type: 'button', class: 'role-btn' + (k === role ? ' active' : ''), onclick: () => {
        role = k; roleBtns.forEach((b, i) => b.classList.toggle('active', Object.keys(ROLE_BN)[i] === k));
      } }, v));

    const form = h('form', { class: 'card login-card', onsubmit: async (e) => {
      e.preventDefault(); setMsg('');
      btn.disabled = true; btn.textContent = 'অপেক্ষা করুন…';
      try {
        const r = await api('/auth/login', { method: 'POST', body: { role, username: user.value, password: pass.value } });
        store.token = r.token; boot();
      } catch (err) { setMsg(err.message); }
      btn.disabled = false; btn.textContent = 'লগইন করুন';
    } },
      h('div', { class: 'roles' }, roleBtns),
      h('label', { class: 'f' }, 'ইউজারনেম'), user,
      h('label', { class: 'f' }, 'পাসওয়ার্ড'), pass,
      btn, msg,
      h('div', { style: 'text-align:center;margin-top:6px' }, h('button', { type: 'button', class: 'link', onclick: showForgot }, 'পাসওয়ার্ড ভুলে গেছেন?')));

    mount(h('div', { class: 'login-wrap' },
      h('img', { class: 'login-logo', src: LOGO, alt: 'লোগো' }),
      h('div', { class: 'login-title' }, SCHOOL),
      h('div', { class: 'login-sub' }, 'স্বাগতম! লগইন করুন'),
      form));
  }

  // ---- পাসওয়ার্ড ভুলে গেলে: ১) অনুরোধ ২) স্কুল অফিস থেকে কোড নিয়ে রিসেট ----
  function showForgot() {
    const msg = h('div');
    const setMsg = (t, ok) => msg.replaceChildren(t ? h('div', { class: 'msg ' + (ok ? 'ok' : 'err') }, t) : '');
    const user = h('input', { class: 'in', placeholder: 'ইউজারনেম' });
    const code = h('input', { class: 'in', placeholder: '৬ ডিজিটের কোড', inputmode: 'numeric' });
    const np = h('input', { class: 'in', type: 'password', placeholder: 'নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)' });

    const reqBtn = h('button', { type: 'button', class: 'btn ghost block', onclick: async () => {
      setMsg('');
      try { const r = await api('/auth/forgot', { method: 'POST', body: { username: user.value } }); setMsg(r.message, true); }
      catch (e) { setMsg(e.message); }
    } }, 'রিসেটের অনুরোধ পাঠান');
    const resetBtn = h('button', { type: 'button', class: 'btn green block', onclick: async () => {
      setMsg('');
      try { await api('/auth/reset', { method: 'POST', body: { username: user.value, code: code.value, new_password: np.value } });
        showLogin('পাসওয়ার্ড বদলানো হয়েছে, এখন লগইন করুন', true); }
      catch (e) { setMsg(e.message); }
    } }, 'পাসওয়ার্ড রিসেট করুন');

    mount(h('div', { class: 'login-wrap' },
      h('img', { class: 'login-logo', src: LOGO, alt: 'লোগো' }),
      h('div', { class: 'login-title' }, 'পাসওয়ার্ড রিসেট'),
      h('div', { class: 'login-sub' }, 'অনুরোধ পাঠিয়ে স্কুল অফিস থেকে কোড নিন'),
      h('div', { class: 'card login-card' },
        h('label', { class: 'f' }, 'ইউজারনেম'), user, reqBtn,
        h('hr', { style: 'border:0;border-top:1px solid #e3e9f3;margin:18px 0 4px' }),
        h('label', { class: 'f' }, 'অফিস থেকে পাওয়া কোড'), code,
        h('label', { class: 'f' }, 'নতুন পাসওয়ার্ড'), np, resetBtn, msg,
        h('div', { style: 'text-align:center;margin-top:6px' }, h('button', { type: 'button', class: 'link', onclick: () => showLogin() }, '← লগইনে ফিরে যান')))));
  }

  // ================= মূল কাঠামো =================
  const NAV = [
    { id: 'dashboard', icon: '🏠', label: 'ড্যাশবোর্ড' },
    { id: 'students', icon: '🎓', label: 'শিক্ষার্থী', soon: true },
    { id: 'admission', icon: '📝', label: 'ভর্তি', soon: true },
    { id: 'attendance', icon: '📅', label: 'উপস্থিতি', soon: true },
    { id: 'teachers', icon: '👩‍🏫', label: 'শিক্ষক', soon: true },
    { id: 'exams', icon: '📊', label: 'পরীক্ষা ও ফলাফল', soon: true },
    { id: 'admit', icon: '🪪', label: 'অ্যাডমিট কার্ড', soon: true },
    { id: 'certs', icon: '🏅', label: 'সার্টিফিকেট', soon: true },
    { id: 'notices', icon: '📢', label: 'নোটিশ', soon: true },
    { id: 'fees', icon: '💰', label: 'ফি ও হিসাব', soon: true },
    { id: 'account', icon: '⚙️', label: 'আমার অ্যাকাউন্ট' },
  ];
  const BOTTOM = ['dashboard', 'notices', 'account'];

  function shell(user, page, body) {
    const items = NAV.filter((n) => user.role === 'admin' || n.id === 'dashboard' || n.id === 'account');
    const side = h('aside', { class: 'sidebar' },
      h('div', { class: 'brand' }, h('img', { src: LOGO, alt: '' }), h('div', {}, h('b', {}, SCHOOL), h('small', {}, ROLE_BN[user.role] + ' প্যানেল'))),
      h('nav', { class: 'nav' }, items.map((n) => n.soon
        ? h('div', { class: 'soon' }, n.icon + ' ' + n.label, h('em', {}, 'শীঘ্রই'))
        : h('a', { href: '#/' + n.id, class: n.id === page ? 'active' : '' }, n.icon + ' ' + n.label))));

    const top = h('header', { class: 'topbar' },
      h('img', { src: LOGO, alt: '' }), h('div', { class: 't' }, SCHOOL), h('span', { class: 'who' }, user.name),
      h('button', { onclick: () => { store.token = null; showLogin(); } }, 'লগআউট'));

    const bottom = h('nav', { class: 'bottomnav' }, BOTTOM.map((id) => {
      const n = NAV.find((x) => x.id === id);
      return h('a', { href: n.soon ? '#/' + page : '#/' + id, class: id === page ? 'active' : '', onclick: n.soon ? (e) => { e.preventDefault(); alert('এই অংশটি পরের ধাপে যুক্ত হবে'); } : null },
        h('span', { class: 'i' }, n.icon), n.label);
    }));

    mount(h('div', { class: 'shell' }, side, h('div', { class: 'main' }, top, h('main', { class: 'content' }, body)), bottom));
  }

  // ================= ড্যাশবোর্ড =================
  const CAT_BN = { general: 'সাধারণ', exam: 'পরীক্ষা', admission: 'ভর্তি', holiday: 'ছুটি', urgent: 'জরুরি' };
  const stat = (n, l, cls = '') => h('div', { class: 'stat ' + cls }, h('div', { class: 'n' }, n), h('div', { class: 'l' }, l));

  async function pageDashboard(user) {
    if (user.role !== 'admin') {
      return shell(user, 'dashboard', h('div', {}, h('h2', { class: 'page' }, 'স্বাগতম, ' + user.name),
        h('div', { class: 'card' }, 'আপনার ' + ROLE_BN[user.role] + ' প্যানেলের ফিচারগুলো পরের ধাপগুলোতে যুক্ত হবে।')));
    }
    shell(user, 'dashboard', h('div', { class: 'empty' }, 'লোড হচ্ছে…'));
    const d = await api('/dashboard');
    const fmt = (t) => new Date(t).toLocaleString('bn-BD', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dhaka' });
    shell(user, 'dashboard', h('div', {},
      h('h2', { class: 'page' }, 'ড্যাশবোর্ড'),
      h('div', { class: 'grid' },
        stat(bn(d.students), 'মোট শিক্ষার্থী'), stat(bn(d.teachers), 'মোট শিক্ষক'), stat(bn(d.classes), 'মোট শ্রেণি'),
        stat(bn(d.today_present), 'আজ উপস্থিত', 'g'), stat(bn(d.today_absent), 'আজ অনুপস্থিত', 'r'),
        stat(bn(d.new_admissions), 'এ মাসে নতুন ভর্তি', 'a'),
        stat(money(d.income_month), 'এ মাসের আয়', 'g'), stat(money(d.expense_month), 'এ মাসের ব্যয়', 'r')),
      h('div', { class: 'two' },
        h('div', { class: 'card' }, h('h3', {}, '📢 সাম্প্রতিক নোটিশ'),
          d.notices.length ? h('ul', { class: 'list' }, d.notices.map((n) => h('li', {}, n.title, h('small', {}, CAT_BN[n.category] + ' • ' + fmt(n.created_at)))))
            : h('div', { class: 'empty' }, 'এখনো কোনো নোটিশ নেই')),
        h('div', { class: 'card' }, h('h3', {}, '🕘 সাম্প্রতিক কার্যক্রম'),
          d.recent_activity.length ? h('ul', { class: 'list' }, d.recent_activity.map((a) => h('li', {}, a.action + (a.user_name ? ' — ' + a.user_name : ''), h('small', {}, fmt(a.created_at)))))
            : h('div', { class: 'empty' }, 'কোনো কার্যক্রম নেই')))));
  }

  // ================= আমার অ্যাকাউন্ট (পাসওয়ার্ড পরিবর্তন) =================
  function pageAccount(user) {
    const msg = h('div');
    const setMsg = (t, ok) => msg.replaceChildren(t ? h('div', { class: 'msg ' + (ok ? 'ok' : 'err') }, t) : '');
    const o = h('input', { class: 'in', type: 'password', autocomplete: 'current-password' });
    const n = h('input', { class: 'in', type: 'password', autocomplete: 'new-password' });
    const f = h('form', { class: 'card', style: 'max-width:420px', onsubmit: async (e) => {
      e.preventDefault(); setMsg('');
      try { await api('/auth/change-password', { method: 'POST', body: { old_password: o.value, new_password: n.value } }); o.value = n.value = ''; setMsg('পাসওয়ার্ড বদলানো হয়েছে', true); }
      catch (err) { setMsg(err.message); }
    } }, h('h3', {}, 'পাসওয়ার্ড পরিবর্তন'),
      h('label', { class: 'f' }, 'পুরনো পাসওয়ার্ড'), o, h('label', { class: 'f' }, 'নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)'), n,
      h('button', { class: 'btn block', type: 'submit' }, 'সংরক্ষণ করুন'), msg);
    shell(user, 'account', h('div', {}, h('h2', { class: 'page' }, 'আমার অ্যাকাউন্ট'),
      h('div', { class: 'card', style: 'max-width:420px;margin-bottom:12px' }, h('b', {}, user.name), h('div', { class: 'empty' }, ROLE_BN[user.role] + ' • ' + user.username)), f));
  }

  // ================= রাউটার =================
  let me = null;
  async function route() {
    if (!me) return;
    const page = (location.hash.replace('#/', '') || 'dashboard');
    try {
      if (page === 'account') pageAccount(me); else await pageDashboard(me);
    } catch (e) { if (e.message !== 'unauthorized') shell(me, 'dashboard', h('div', { class: 'msg err' }, e.message)); }
  }
  window.addEventListener('hashchange', route);

  async function boot() {
    if (!store.token) return showLogin();
    try { me = (await api('/auth/me')).user; route(); }
    catch (e) { if (e.message !== 'unauthorized') { store.token = null; showLogin(); } }
  }
  boot();
})();
