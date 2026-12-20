/* দুই অ্যাপের (ইউজার অ্যাপ ও অ্যাডমিন প্যানেল) সাধারণ কোড */
(() => {
  'use strict';
  const SCHOOL = 'ফুলজান আদর্শ বিদ্যালয়';
  const LOGO = '/assets/logo.jpg';
  const bn = (n) => Number(n || 0).toLocaleString('bn-BD');
  const money = (n) => '৳ ' + bn(Math.round(n || 0));
  const fmtDate = (t) => new Date(t).toLocaleDateString('bn-BD', { dateStyle: 'medium', timeZone: 'Asia/Dhaka' });
  const fmtDateTime = (t) => new Date(t).toLocaleString('bn-BD', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dhaka' });

  // ছোট DOM হেল্পার (textContent ব্যবহার করে — XSS নিরাপদ)
  function h(tag, attrs = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat(Infinity)) if (k != null && k !== false) el.append(k.nodeType ? k : document.createTextNode(String(k)));
    return el;
  }

  // আইকন (Lucide SVG) — নাম দিলেই <svg> আসে; রঙ বর্তমান টেক্সট রঙ থেকে নেয়
  const ICONS = window.FA_ICONS || {};
  function ic(name, extra) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '2'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
    s.setAttribute('class', 'ic' + (extra ? ' ' + extra : '')); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ICONS[name] || '';   // শুধু আমাদের নিজস্ব স্থির আইকন-ডেটা
    return s;
  }

  // API ক্লায়েন্ট: প্রতি অ্যাপের আলাদা টোকেন-কী, যাতে দুই অ্যাপের লগইন মিশে না যায়
  function createApi(tokenKey, onUnauthorized) {
    const store = {
      get token() { try { return localStorage.getItem(tokenKey); } catch { return null; } },
      set token(v) { try { v ? localStorage.setItem(tokenKey, v) : localStorage.removeItem(tokenKey); } catch { /* ignore */ } },
    };
    async function api(path, opts = {}) {
      let res;
      try {
        res = await fetch('/api' + path, {
          method: opts.method || 'GET',
          headers: { ...(opts.body ? { 'Content-Type': 'application/json' } : {}), ...(store.token ? { Authorization: 'Bearer ' + store.token } : {}) },
          body: opts.body ? JSON.stringify(opts.body) : undefined,
        });
      } catch { throw new Error('ইন্টারনেট সংযোগ পাওয়া যাচ্ছে না'); }
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 && store.token && !path.includes('login')) {
        store.token = null; onUnauthorized && onUnauthorized(); throw new Error('unauthorized');
      }
      if (!res.ok) throw new Error(data.error || 'কিছু একটা সমস্যা হয়েছে');
      return data;
    }
    // টোকেন লাগে এমন ছবি (শিক্ষার্থীর ছবি) <img>-এ বসানো
    api.img = async (imgEl, path) => {
      try {
        const r = await fetch('/api' + path, { headers: { Authorization: 'Bearer ' + store.token } });
        if (r.ok) imgEl.src = URL.createObjectURL(await r.blob());
      } catch { /* ছবি না এলে ফাঁকা থাকবে */ }
    };
    api.store = store;
    return api;
  }

  function msgBox() {
    const box = h('div');
    box.set = (t, ok) => box.replaceChildren(t ? h('div', { class: 'msg ' + (ok ? 'ok' : 'err') }, ic(ok ? 'circle-check' : 'circle-alert'), h('span', {}, t)) : '');
    return box;
  }

  const field = (icon, input) => h('div', { class: 'field' }, ic(icon), input);

  // লগইন-পেজের কাঠামো (ওপরে নীল ব্যাকগ্রাউন্ড, লোগো)
  function authPage(title, sub, ...nodes) {
    return h('div', { class: 'login-wrap page-in' },
      h('img', { class: 'login-logo', src: LOGO, alt: 'লোগো' }),
      h('div', { class: 'login-title' }, title || SCHOOL),
      sub ? h('div', { class: 'login-sub' }, sub) : null,
      ...nodes);
  }

  // অ্যাডমিন/শিক্ষক লগইন: ইউজারনেম + পাসওয়ার্ড
  function loginCard({ api, onLogin, onForgot }) {
    const msg = msgBox();
    const user = h('input', { class: 'in', placeholder: 'ইউজারনেম', autocomplete: 'username', autocapitalize: 'none' });
    const pass = h('input', { class: 'in', type: 'password', placeholder: 'পাসওয়ার্ড', autocomplete: 'current-password' });
    const btn = h('button', { class: 'btn block', type: 'submit' }, ic('log-in'), 'লগইন করুন');
    return h('form', { class: 'card login-card', onsubmit: async (e) => {
      e.preventDefault(); msg.set('');
      btn.disabled = true;
      try {
        const r = await api('/auth/login', { method: 'POST', body: { username: user.value, password: pass.value } });
        api.store.token = r.token; onLogin(r.user);
      } catch (err) { msg.set(err.message); }
      btn.disabled = false;
    } },
      h('h3', {}, 'অ্যাডমিন ও শিক্ষক লগইন'),
      h('label', { class: 'f' }, 'ইউজারনেম'), field('user-round', user),
      h('label', { class: 'f' }, 'পাসওয়ার্ড'), field('lock-keyhole', pass),
      btn, msg,
      h('div', { style: 'text-align:center;margin-top:6px' }, h('button', { type: 'button', class: 'link', onclick: onForgot }, 'পাসওয়ার্ড ভুলে গেছেন?')));
  }

  // শিক্ষার্থী/অভিভাবক লগইন: শ্রেণি + রোল + মোবাইল নম্বর
  function studentLoginCard({ api, classes, onLogin }) {
    const msg = msgBox();
    let saved = {}; try { saved = JSON.parse(localStorage.getItem('fa_last_login') || '{}'); } catch { /* ignore */ }
    const cls = h('select', { class: 'in' }, h('option', { value: '' }, 'শ্রেণি বেছে নিন'), classes.map((c) => h('option', { value: c.id }, c.name)));
    if (saved.class_id) cls.value = saved.class_id;
    const roll = h('input', { class: 'in', inputmode: 'numeric', placeholder: 'যেমন: ৫', autocomplete: 'off', value: saved.roll || '' });
    const phone = h('input', { class: 'in', inputmode: 'tel', placeholder: '০১…', autocomplete: 'tel', value: saved.phone || '' });
    const btn = h('button', { class: 'btn block', type: 'submit' }, ic('log-in'), 'লগইন করুন');
    return h('form', { class: 'card login-card', onsubmit: async (e) => {
      e.preventDefault(); msg.set('');
      if (!cls.value) return msg.set('শ্রেণি বেছে নিন');
      btn.disabled = true;
      try {
        const r = await api('/auth/student-login', { method: 'POST', body: { class_id: cls.value, roll: roll.value, phone: phone.value } });
        api.store.token = r.token;
        try { localStorage.setItem('fa_last_login', JSON.stringify({ class_id: cls.value, roll: roll.value, phone: phone.value })); } catch { /* ignore */ }
        onLogin(r.user);
      } catch (err) { msg.set(err.message); }
      btn.disabled = false;
    } },
      h('h3', {}, 'আপনার তথ্য দিয়ে প্রবেশ করুন'),
      h('div', { class: 'empty', style: 'padding:0 0 2px;font-size:14px' }, 'শিক্ষার্থী ও অভিভাবক একই তথ্য দিয়ে ঢুকবেন।'),
      h('label', { class: 'f' }, 'শ্রেণি'), field('school', cls),
      h('div', { class: 'row2' }, h('div', {}, h('label', { class: 'f' }, 'রোল নম্বর'), field('hash', roll)),
        h('div', {}, h('label', { class: 'f' }, 'মোবাইল নম্বর'), field('smartphone', phone))),
      btn, msg,
      h('div', { class: 'empty', style: 'text-align:center;font-size:13px;margin-top:10px' }, 'স্কুলে জমা দেওয়া মোবাইল নম্বরটিই দিন।'));
  }

  // পাসওয়ার্ড ভুলে গেলে (অ্যাডমিন/শিক্ষক): ১) অনুরোধ ২) স্কুল অফিস থেকে কোড নিয়ে রিসেট
  function forgotCard({ api, onBack, onDone }) {
    const msg = msgBox();
    const user = h('input', { class: 'in', placeholder: 'ইউজারনেম' });
    const code = h('input', { class: 'in', placeholder: '৬ ডিজিটের কোড', inputmode: 'numeric' });
    const np = h('input', { class: 'in', type: 'password', placeholder: 'নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)' });
    return h('div', { class: 'card login-card' },
      h('label', { class: 'f' }, 'ইউজারনেম'), user,
      h('button', { type: 'button', class: 'btn ghost block', onclick: async () => {
        msg.set('');
        try { const r = await api('/auth/forgot', { method: 'POST', body: { username: user.value } }); msg.set(r.message, true); }
        catch (e) { msg.set(e.message); }
      } }, 'রিসেটের অনুরোধ পাঠান'),
      h('hr', { style: 'border:0;border-top:1px solid var(--line);margin:18px 0 4px' }),
      h('label', { class: 'f' }, 'অফিস থেকে পাওয়া কোড'), code,
      h('label', { class: 'f' }, 'নতুন পাসওয়ার্ড'), np,
      h('button', { type: 'button', class: 'btn green block', onclick: async () => {
        msg.set('');
        try { await api('/auth/reset', { method: 'POST', body: { username: user.value, code: code.value, new_password: np.value } }); onDone(); }
        catch (e) { msg.set(e.message); }
      } }, 'পাসওয়ার্ড রিসেট করুন'),
      msg,
      h('div', { style: 'text-align:center;margin-top:6px' }, h('button', { type: 'button', class: 'link', onclick: onBack }, ic('arrow-left'), 'লগইনে ফিরে যান')));
  }

  // নিচ থেকে ওঠা ফর্ম/শিট
  function sheet(title, ...body) {
    const bg = h('div', { class: 'sheet-bg', onclick: (e) => { if (e.target === bg) bg.remove(); } },
      h('div', { class: 'sheet' }, h('h3', {}, title, h('button', { class: 'x', type: 'button', onclick: () => bg.remove(), 'aria-label': 'বন্ধ' }, ic('x'))), ...body));
    document.body.append(bg);
    bg.close = () => bg.remove();
    return bg;
  }

  const skeleton = (n = 3, hgt = 64) => h('div', { style: 'display:grid;gap:10px;margin-top:14px' }, Array.from({ length: n }, () => h('div', { class: 'sk', style: `height:${hgt}px` })));

  // ছবি ছোট করে JPEG data URL বানায় (আপলোডের আগে; মোবাইলের ৩–৫MB ছবি → ~২০০KB)
  async function compressImage(file, maxW = 1280, quality = 0.8) {
    if (!file || !/^image\//.test(file.type)) throw new Error('ছবির ফাইল বেছে নিন');
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => {
        const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('ছবিটি পড়া যায়নি')); i.src = url;
      });
      const s = Math.min(1, maxW / img.naturalWidth);
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * s)); c.height = Math.max(1, Math.round(img.naturalHeight * s));
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);   // PNG-র স্বচ্ছ অংশ সাদা হবে
      ctx.drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', quality);
    } finally { URL.revokeObjectURL(url); }
  }

  // স্প্ল্যাশ স্ক্রিন সরানো (কমপক্ষে কিছুক্ষণ দেখানো হয়, যাতে ঝলক না লাগে)
  const t0 = performance.now();
  function hideSplash() {
    const s = document.getElementById('splash'); if (!s) return;
    setTimeout(() => { s.classList.add('out'); setTimeout(() => s.remove(), 400); }, Math.max(0, 650 - (performance.now() - t0)));
  }

  // সার্ভিস ওয়ার্কার: স্ট্যাটিক ফাইল ও ছবি ক্যাশ করে অ্যাপ দ্রুত খোলে, নেট না থাকলেও শেষ দেখা হোম দেখায়
  if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));

  window.FA = { SCHOOL, LOGO, bn, money, fmtDate, fmtDateTime, h, ic, createApi, msgBox, field, authPage, loginCard, studentLoginCard, forgotCard, sheet, skeleton, compressImage, hideSplash };
})();
