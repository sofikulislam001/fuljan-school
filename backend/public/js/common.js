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
          headers: { 'Content-Type': 'application/json', ...(store.token ? { Authorization: 'Bearer ' + store.token } : {}) },
          body: opts.body ? JSON.stringify(opts.body) : undefined,
        });
      } catch { throw new Error('ইন্টারনেট সংযোগ পাওয়া যাচ্ছে না'); }
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 && store.token && !path.startsWith('/auth/login')) {
        store.token = null; onUnauthorized && onUnauthorized(); throw new Error('unauthorized');
      }
      if (!res.ok) throw new Error(data.error || 'কিছু একটা সমস্যা হয়েছে');
      return data;
    }
    api.store = store;
    return api;
  }

  function msgBox() {
    const box = h('div');
    box.set = (t, ok) => box.replaceChildren(t ? h('div', { class: 'msg ' + (ok ? 'ok' : 'err') }, t) : '');
    return box;
  }

  // লোগো + নাম সহ লগইন-পেজের কাঠামো
  function authPage(title, sub, ...nodes) {
    return h('div', { class: 'login-wrap' },
      h('img', { class: 'login-logo', src: LOGO, alt: 'লোগো' }),
      h('div', { class: 'login-title' }, title || SCHOOL),
      sub ? h('div', { class: 'login-sub' }, sub) : null,
      ...nodes);
  }

  // লগইন কার্ড: roles = { student: 'শিক্ষার্থী', ... }
  function loginCard({ roles, api, onLogin, onForgot }) {
    const keys = Object.keys(roles);
    let role = keys[0];
    const msg = msgBox();
    const user = h('input', { class: 'in', placeholder: 'ইউজারনেম', autocomplete: 'username', autocapitalize: 'none' });
    const pass = h('input', { class: 'in', type: 'password', placeholder: 'পাসওয়ার্ড', autocomplete: 'current-password' });
    const btn = h('button', { class: 'btn block', type: 'submit' }, 'লগইন করুন');
    const roleBtns = keys.map((k) => h('button', { type: 'button', class: 'role-btn' + (k === role ? ' active' : ''), onclick: () => {
      role = k; roleBtns.forEach((b, i) => b.classList.toggle('active', keys[i] === k));
    } }, roles[k]));
    return h('form', { class: 'card login-card', onsubmit: async (e) => {
      e.preventDefault(); msg.set('');
      btn.disabled = true; btn.textContent = 'অপেক্ষা করুন…';
      try {
        const r = await api('/auth/login', { method: 'POST', body: { role, username: user.value, password: pass.value } });
        api.store.token = r.token; onLogin(r.user);
      } catch (err) { msg.set(err.message); }
      btn.disabled = false; btn.textContent = 'লগইন করুন';
    } },
      h('div', { class: 'roles', style: `grid-template-columns:repeat(${keys.length},1fr)` }, roleBtns),
      h('label', { class: 'f' }, 'ইউজারনেম'), user,
      h('label', { class: 'f' }, 'পাসওয়ার্ড'), pass,
      btn, msg,
      h('div', { style: 'text-align:center;margin-top:6px' }, h('button', { type: 'button', class: 'link', onclick: onForgot }, 'পাসওয়ার্ড ভুলে গেছেন?')));
  }

  // পাসওয়ার্ড ভুলে গেলে: ১) অনুরোধ ২) স্কুল অফিস থেকে কোড নিয়ে রিসেট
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
      h('hr', { style: 'border:0;border-top:1px solid #e3e9f3;margin:18px 0 4px' }),
      h('label', { class: 'f' }, 'অফিস থেকে পাওয়া কোড'), code,
      h('label', { class: 'f' }, 'নতুন পাসওয়ার্ড'), np,
      h('button', { type: 'button', class: 'btn green block', onclick: async () => {
        msg.set('');
        try { await api('/auth/reset', { method: 'POST', body: { username: user.value, code: code.value, new_password: np.value } }); onDone(); }
        catch (e) { msg.set(e.message); }
      } }, 'পাসওয়ার্ড রিসেট করুন'),
      msg,
      h('div', { style: 'text-align:center;margin-top:6px' }, h('button', { type: 'button', class: 'link', onclick: onBack }, '← লগইনে ফিরে যান')));
  }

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

  window.FA = { SCHOOL, LOGO, bn, money, fmtDate, fmtDateTime, h, createApi, msgBox, authPage, loginCard, forgotCard, compressImage };
})();
