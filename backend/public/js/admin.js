/* ফুলজান আদর্শ বিদ্যালয় — অ্যাডমিন/শিক্ষক প্যানেল (/admin) */
(() => {
  'use strict';
  const { h, bn, money, fmtDateTime, createApi, msgBox, authPage, loginCard, forgotCard, compressImage, SCHOOL, LOGO } = window.FA;
  const app = document.getElementById('app');
  const ROLE_BN = { admin: 'অ্যাডমিন', teacher: 'শিক্ষক' };
  const KIND_BN = { banner: 'ব্যানার', gallery: 'অনুষ্ঠানের ছবি' };
  const CAT_BN = { general: 'সাধারণ', exam: 'পরীক্ষা', admission: 'ভর্তি', holiday: 'ছুটি', urgent: 'জরুরি' };

  let me = null;
  const api = createApi('fa_admin_token', () => showLogin('সেশন শেষ, আবার লগইন করুন'));
  const mount = (...n) => { app.replaceChildren(...n); window.scrollTo(0, 0); };

  // ================= লগইন =================
  function showLogin(notice, ok) {
    const card = loginCard({ roles: ROLE_BN, api, onForgot: showForgot, onLogin: (u) => { me = u; route(); } });
    if (notice) { const m = h('div', { class: 'msg ' + (ok ? 'ok' : 'err') }, notice); card.insertBefore(m, card.firstChild); }
    mount(authPage(SCHOOL, 'অ্যাডমিন ও শিক্ষক লগইন', card));
  }
  function showForgot() {
    mount(authPage('পাসওয়ার্ড রিসেট', 'অনুরোধ পাঠিয়ে স্কুল অফিস থেকে কোড নিন',
      forgotCard({ api, onBack: () => showLogin(), onDone: () => showLogin('পাসওয়ার্ড বদলানো হয়েছে, এখন লগইন করুন', true) })));
  }

  // ================= কাঠামো =================
  const NAV = [
    { id: 'dashboard', icon: '🏠', label: 'ড্যাশবোর্ড' },
    { id: 'media', icon: '🖼️', label: 'ব্যানার ও ছবি', admin: true },
    { id: 'school', icon: '🏫', label: 'স্কুলের তথ্য', admin: true },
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
  const BOTTOM = ['dashboard', 'media', 'school', 'account'];

  function shell(page, body) {
    const items = NAV.filter((n) => me.role === 'admin' || !n.admin);
    const side = h('aside', { class: 'sidebar' },
      h('div', { class: 'brand' }, h('img', { src: LOGO, alt: '' }), h('div', {}, h('b', {}, SCHOOL), h('small', {}, ROLE_BN[me.role] + ' প্যানেল'))),
      h('nav', { class: 'nav' }, items.map((n) => n.soon
        ? h('div', { class: 'soon' }, n.icon + ' ' + n.label, h('em', {}, 'শীঘ্রই'))
        : h('a', { href: '#/' + n.id, class: n.id === page ? 'active' : '' }, n.icon + ' ' + n.label))));
    const top = h('header', { class: 'topbar' },
      h('img', { src: LOGO, alt: '' }), h('div', { class: 't' }, SCHOOL), h('span', { class: 'who' }, me.name),
      h('button', { onclick: () => { api.store.token = null; me = null; showLogin(); } }, 'লগআউট'));
    const bottom = h('nav', { class: 'bottomnav' }, BOTTOM.map((id) => NAV.find((x) => x.id === id)).filter((n) => me.role === 'admin' || !n.admin)
      .map((n) => h('a', { href: '#/' + n.id, class: n.id === page ? 'active' : '' }, h('span', { class: 'i' }, n.icon), n.label)));
    mount(h('div', { class: 'shell' }, side, h('div', { class: 'main' }, top, h('main', { class: 'content' }, body)), bottom));
  }
  const loading = () => h('div', { class: 'empty' }, 'লোড হচ্ছে…');

  // ================= ড্যাশবোর্ড =================
  const stat = (n, l, cls = '') => h('div', { class: 'stat ' + cls }, h('div', { class: 'n' }, n), h('div', { class: 'l' }, l));
  async function pageDashboard() {
    if (me.role !== 'admin') {
      return shell('dashboard', h('div', {}, h('h2', { class: 'page' }, 'স্বাগতম, ' + me.name),
        h('div', { class: 'card' }, 'আপনার শিক্ষক প্যানেলের ফিচারগুলো পরের ধাপগুলোতে যুক্ত হবে।')));
    }
    shell('dashboard', loading());
    const d = await api('/dashboard');
    shell('dashboard', h('div', {},
      h('h2', { class: 'page' }, 'ড্যাশবোর্ড'),
      h('div', { class: 'grid' },
        stat(bn(d.students), 'মোট শিক্ষার্থী'), stat(bn(d.teachers), 'মোট শিক্ষক'), stat(bn(d.classes), 'মোট শ্রেণি'),
        stat(bn(d.today_present), 'আজ উপস্থিত', 'g'), stat(bn(d.today_absent), 'আজ অনুপস্থিত', 'r'),
        stat(bn(d.new_admissions), 'এ মাসে নতুন ভর্তি', 'a'),
        stat(money(d.income_month), 'এ মাসের আয়', 'g'), stat(money(d.expense_month), 'এ মাসের ব্যয়', 'r')),
      h('div', { class: 'two' },
        h('div', { class: 'card' }, h('h3', {}, '📢 সাম্প্রতিক নোটিশ'),
          d.notices.length ? h('ul', { class: 'list' }, d.notices.map((n) => h('li', {}, n.title, h('small', {}, CAT_BN[n.category] + ' • ' + fmtDateTime(n.created_at)))))
            : h('div', { class: 'empty' }, 'এখনো কোনো নোটিশ নেই')),
        h('div', { class: 'card' }, h('h3', {}, '🕘 সাম্প্রতিক কার্যক্রম'),
          d.recent_activity.length ? h('ul', { class: 'list' }, d.recent_activity.map((a) => h('li', {}, a.action + (a.user_name ? ' — ' + a.user_name : ''), h('small', {}, fmtDateTime(a.created_at)))))
            : h('div', { class: 'empty' }, 'কোনো কার্যক্রম নেই')))));
  }

  // ================= ব্যানার ও ছবি =================
  async function pageMedia() {
    shell('media', loading());
    const { items } = await api('/media');
    const msg = msgBox();
    const kind = h('select', { class: 'in' }, Object.entries(KIND_BN).map(([k, v]) => h('option', { value: k }, v)));
    const title = h('input', { class: 'in', placeholder: 'শিরোনাম (যেমন: বার্ষিক ক্রীড়া প্রতিযোগিতা)', maxlength: 120 });
    const caption = h('input', { class: 'in', placeholder: 'ছোট বিবরণ (ঐচ্ছিক)', maxlength: 300 });
    const file = h('input', { class: 'in', type: 'file', accept: 'image/*', multiple: true });
    const btn = h('button', { class: 'btn green block', type: 'submit' }, '⬆ আপলোড করুন');

    const form = h('form', { class: 'card', onsubmit: async (e) => {
      e.preventDefault(); msg.set('');
      const files = [...file.files];
      if (!files.length) return msg.set('ছবি বেছে নিন');
      btn.disabled = true;
      try {
        let n = 0;
        for (const f of files) {
          btn.textContent = `আপলোড হচ্ছে… (${bn(++n)}/${bn(files.length)})`;
          const data_url = await compressImage(f, 1280, 0.8);
          await api('/media', { method: 'POST', body: { kind: kind.value, title: title.value, caption: caption.value, data_url } });
        }
        pageMedia();
      } catch (err) { msg.set(err.message); btn.disabled = false; btn.textContent = '⬆ আপলোড করুন'; }
    } },
      h('h3', {}, 'নতুন ছবি যোগ করুন'),
      h('div', { class: 'empty' }, 'ব্যানার: হোম পেজের স্লাইডশো (আড়াআড়ি ছবি ভালো)। ছবি নিজে থেকেই ছোট করে আপলোড হয়।'),
      h('label', { class: 'f' }, 'ধরন'), kind, h('label', { class: 'f' }, 'শিরোনাম'), title,
      h('label', { class: 'f' }, 'বিবরণ'), caption, h('label', { class: 'f' }, 'ছবি (একসাথে অনেকগুলো বাছা যায়)'), file, btn, msg);

    const move = async (k, list, idx, dir) => {
      const j = idx + dir; if (j < 0 || j >= list.length) return;
      const ids = list.map((x) => x.id); [ids[idx], ids[j]] = [ids[j], ids[idx]];
      try { await api('/media/reorder', { method: 'POST', body: { kind: k, ids } }); pageMedia(); } catch (e) { alert(e.message); }
    };
    const section = (k) => {
      const list = items.filter((x) => x.kind === k);
      return h('div', {}, h('h3', { class: 'sec' }, `${KIND_BN[k]} (${bn(list.length)}টি)`),
        list.length ? h('div', { class: 'mgrid' }, list.map((x, idx) => h('div', { class: 'mcard' + (x.active ? '' : ' off') },
          h('img', { alt: '', 'data-id': x.id }),
          h('div', { class: 'mmeta' }, h('b', {}, x.title || '(শিরোনাম নেই)'), x.caption ? h('small', {}, x.caption) : null, !x.active ? h('small', { class: 'offtag' }, 'লুকানো') : null),
          h('div', { class: 'mact' },
            h('button', { title: 'আগে আনুন', onclick: () => move(k, list, idx, -1) }, '◀'),
            h('button', { title: 'পরে নিন', onclick: () => move(k, list, idx, 1) }, '▶'),
            h('button', { title: x.active ? 'লুকান' : 'দেখান', onclick: async () => { try { await api('/media/' + x.id, { method: 'PATCH', body: { active: !x.active } }); pageMedia(); } catch (e) { alert(e.message); } } }, x.active ? '👁' : '🚫'),
            h('button', { title: 'মুছুন', onclick: async () => { if (!confirm('ছবিটি স্থায়ীভাবে মুছে যাবে। নিশ্চিত?')) return; try { await api('/media/' + x.id, { method: 'DELETE' }); pageMedia(); } catch (e) { alert(e.message); } } }, '🗑')))))
          : h('div', { class: 'card empty' }, 'এখনো কোনো ছবি নেই'));
    };
    shell('media', h('div', {}, h('h2', { class: 'page' }, 'ব্যানার ও অনুষ্ঠানের ছবি'), form, section('banner'), section('gallery')));
    // অ্যাডমিন প্যানেলে লুকানো ছবিও দেখানো দরকার; পাবলিক এন্ডপয়েন্ট শুধু সক্রিয় ছবি দেয়, তাই টোকেনসহ আনি
    document.querySelectorAll('.mcard img[data-id]').forEach(async (im) => {
      try {
        const r = await fetch('/api/media/view/' + im.dataset.id, { headers: { Authorization: 'Bearer ' + api.store.token } });
        if (r.ok) im.src = URL.createObjectURL(await r.blob());
      } catch { /* ছবি না এলে ফাঁকা থাকবে */ }
    });
  }

  // ================= স্কুলের তথ্য =================
  async function pageSchool() {
    shell('school', loading());
    const { settings: s } = await api('/settings');
    const msg = msgBox();
    const f = (key, label, ph) => { const i = h('input', { class: 'in', value: s[key] || '', placeholder: ph || '', maxlength: 200 }); i.dataset.key = key; return [h('label', { class: 'f' }, label), i]; };
    const fields = [f('school_name', 'স্কুলের নাম'), f('school_tagline', 'স্লোগান / ট্যাগলাইন'), f('school_address', 'ঠিকানা'),
      f('school_phone', 'যোগাযোগের নম্বর', '01XXXXXXXXX'), f('school_email', 'ইমেইল'), f('established', 'প্রতিষ্ঠার সাল', '২০১৮')];
    const form = h('form', { class: 'card', style: 'max-width:520px', onsubmit: async (e) => {
      e.preventDefault(); msg.set('');
      const body = {}; form.querySelectorAll('input[data-key]').forEach((i) => { body[i.dataset.key] = i.value; });
      try { await api('/settings', { method: 'PUT', body }); msg.set('সংরক্ষণ হয়েছে। ইউজার অ্যাপে কয়েক সেকেন্ডের মধ্যে দেখা যাবে।', true); }
      catch (err) { msg.set(err.message); }
    } }, fields, h('button', { class: 'btn block', type: 'submit' }, 'সংরক্ষণ করুন'), msg);
    shell('school', h('div', {}, h('h2', { class: 'page' }, 'স্কুলের তথ্য'), form));
  }

  // ================= আমার অ্যাকাউন্ট =================
  function pageAccount() {
    const msg = msgBox();
    const o = h('input', { class: 'in', type: 'password', autocomplete: 'current-password' });
    const n = h('input', { class: 'in', type: 'password', autocomplete: 'new-password' });
    const f = h('form', { class: 'card', style: 'max-width:420px', onsubmit: async (e) => {
      e.preventDefault(); msg.set('');
      try { await api('/auth/change-password', { method: 'POST', body: { old_password: o.value, new_password: n.value } }); o.value = n.value = ''; msg.set('পাসওয়ার্ড বদলানো হয়েছে', true); }
      catch (err) { msg.set(err.message); }
    } }, h('h3', {}, 'পাসওয়ার্ড পরিবর্তন'),
      h('label', { class: 'f' }, 'পুরনো পাসওয়ার্ড'), o, h('label', { class: 'f' }, 'নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)'), n,
      h('button', { class: 'btn block', type: 'submit' }, 'সংরক্ষণ করুন'), msg);
    shell('account', h('div', {}, h('h2', { class: 'page' }, 'আমার অ্যাকাউন্ট'),
      h('div', { class: 'card', style: 'max-width:420px;margin-bottom:12px' }, h('b', {}, me.name), h('div', { class: 'empty' }, ROLE_BN[me.role] + ' • ' + me.username)), f));
  }

  // ================= রাউটার =================
  async function route() {
    if (!me) return;
    const page = location.hash.replace('#/', '') || 'dashboard';
    try {
      if (page === 'account') pageAccount();
      else if (page === 'media' && me.role === 'admin') await pageMedia();
      else if (page === 'school' && me.role === 'admin') await pageSchool();
      else await pageDashboard();
    } catch (e) { if (e.message !== 'unauthorized') shell('dashboard', h('div', { class: 'msg err' }, e.message)); }
  }
  window.addEventListener('hashchange', route);

  (async function boot() {
    if (!api.store.token) return showLogin();
    try {
      const u = (await api('/auth/me')).user;
      if (u.role !== 'admin' && u.role !== 'teacher') { api.store.token = null; return showLogin(); }
      me = u; route();
    } catch (e) { if (e.message !== 'unauthorized') { api.store.token = null; showLogin(); } }
  })();
})();
