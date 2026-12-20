/* ফুলজান আদর্শ বিদ্যালয় — অ্যাডমিন/শিক্ষক প্যানেল (/admin) */
(() => {
  'use strict';
  const { h, ic, bn, money, fmtDate, fmtDateTime, createApi, msgBox, authPage, loginCard, forgotCard, compressImage, sheet, skeleton, hideSplash, SCHOOL, LOGO } = window.FA;
  const app = document.getElementById('app');
  const ROLE_BN = { admin: 'অ্যাডমিন', teacher: 'শিক্ষক' };
  const KIND_BN = { banner: 'ব্যানার', gallery: 'অনুষ্ঠানের ছবি' };
  const CAT_BN = { general: 'সাধারণ', exam: 'পরীক্ষা', admission: 'ভর্তি', holiday: 'ছুটি', urgent: 'জরুরি' };

  let me = null;
  const api = createApi('fa_admin_token', () => showLogin('সেশন শেষ, আবার লগইন করুন'));
  const mount = (...n) => { app.replaceChildren(...n); window.scrollTo(0, 0); };

  // ================= লগইন =================
  function showLogin(notice, ok) {
    const card = loginCard({ api, onForgot: showForgot, onLogin: (u) => { me = u; route(); } });
    if (notice) { const m = h('div', { class: 'msg ' + (ok ? 'ok' : 'err') }, notice); card.insertBefore(m, card.firstChild); }
    hideSplash();
    mount(authPage(SCHOOL, 'অ্যাডমিন ও শিক্ষক লগইন', card));
  }
  function showForgot() {
    mount(authPage('পাসওয়ার্ড রিসেট', 'অনুরোধ পাঠিয়ে স্কুল অফিস থেকে কোড নিন',
      forgotCard({ api, onBack: () => showLogin(), onDone: () => showLogin('পাসওয়ার্ড বদলানো হয়েছে, এখন লগইন করুন', true) })));
  }

  // ================= কাঠামো =================
  const NAV = [
    { id: 'dashboard', icon: 'layout-dashboard', label: 'ড্যাশবোর্ড' },
    { id: 'students', icon: 'graduation-cap', label: 'শিক্ষার্থী' },
    { id: 'media', icon: 'images', label: 'ব্যানার ও ছবি', admin: true },
    { id: 'school', icon: 'school', label: 'স্কুলের তথ্য', admin: true },
    { id: 'admission', icon: 'notebook-pen', label: 'ভর্তি', soon: true },
    { id: 'attendance', icon: 'calendar-check', label: 'উপস্থিতি', soon: true },
    { id: 'teachers', icon: 'users', label: 'শিক্ষক', soon: true },
    { id: 'exams', icon: 'chart-column', label: 'পরীক্ষা ও ফলাফল', soon: true },
    { id: 'admit', icon: 'id-card', label: 'অ্যাডমিট কার্ড', soon: true },
    { id: 'certs', icon: 'award', label: 'সার্টিফিকেট', soon: true },
    { id: 'notices', icon: 'megaphone', label: 'নোটিশ', soon: true },
    { id: 'fees', icon: 'wallet', label: 'ফি ও হিসাব', soon: true },
    { id: 'account', icon: 'settings', label: 'আমার অ্যাকাউন্ট' },
  ];
  const BOTTOM = ['dashboard', 'students', 'media', 'account'];

  function shell(page, body) {
    const items = NAV.filter((n) => me.role === 'admin' || !n.admin);
    const title = (NAV.find((n) => n.id === page) || {}).label || '';
    const side = h('aside', { class: 'sidebar' },
      h('div', { class: 'brand' }, h('img', { src: LOGO, alt: '' }), h('div', {}, h('b', {}, SCHOOL), h('small', {}, ROLE_BN[me.role] + ' প্যানেল'))),
      h('nav', { class: 'nav' }, items.map((n) => n.soon
        ? h('div', { class: 'soon' }, ic(n.icon), n.label, h('em', {}, 'শীঘ্রই'))
        : h('a', { href: '#/' + n.id, class: n.id === page ? 'active' : '' }, ic(n.icon), n.label))));
    const top = h('header', { class: 'topbar' },
      h('img', { src: LOGO, alt: '' }), h('div', { class: 't' }, title || SCHOOL), h('span', { class: 'who' }, me.name),
      h('button', { onclick: () => { api.store.token = null; me = null; showLogin(); } }, ic('log-out'), 'লগআউট'));
    const bottom = h('nav', { class: 'bottomnav admin-bottom' }, BOTTOM.map((id) => NAV.find((x) => x.id === id)).filter((n) => me.role === 'admin' || !n.admin)
      .map((n) => h('a', { href: '#/' + n.id, class: n.id === page ? 'active' : '' }, ic(n.icon), n.label)));
    mount(h('div', { class: 'shell' }, side, h('div', { class: 'main' }, top, h('main', { class: 'content page-in' }, body)), bottom));
  }
  const loading = () => skeleton(4, 70);

  // ================= ড্যাশবোর্ড =================
  const stat = (n, l, icn, c) => h('div', { class: 'stat' }, h('span', { class: 'si ' + c }, ic(icn)), h('div', {}, h('div', { class: 'n' }, n), h('div', { class: 'l' }, l)));
  async function pageDashboard() {
    if (me.role !== 'admin') {
      return shell('dashboard', h('div', {}, h('h2', { class: 'page' }, 'স্বাগতম, ' + me.name),
        h('div', { class: 'card' }, 'আপনার শিক্ষক প্যানেলের ফিচারগুলো পরের ধাপগুলোতে যুক্ত হবে।')));
    }
    shell('dashboard', loading());
    const d = await api('/dashboard');
    shell('dashboard', h('div', {},
      h('h2', { class: 'page' }, ic('layout-dashboard'), 'ড্যাশবোর্ড'),
      h('div', { class: 'grid' },
        stat(bn(d.students), 'মোট শিক্ষার্থী', 'graduation-cap', 'c1'), stat(bn(d.teachers), 'মোট শিক্ষক', 'users', 'c4'), stat(bn(d.classes), 'মোট শ্রেণি', 'school', 'c6'),
        stat(bn(d.today_present), 'আজ উপস্থিত', 'circle-check', 'c2'), stat(bn(d.today_absent), 'আজ অনুপস্থিত', 'circle-alert', 'c5'),
        stat(bn(d.new_admissions), 'এ মাসে নতুন ভর্তি', 'user-plus', 'c3'),
        stat(money(d.income_month), 'এ মাসের আয়', 'trending-up', 'c2'), stat(money(d.expense_month), 'এ মাসের ব্যয়', 'trending-down', 'c5')),
      h('div', { class: 'two' },
        h('div', { class: 'card' }, h('h3', {}, ic('megaphone'), 'সাম্প্রতিক নোটিশ'),
          d.notices.length ? h('ul', { class: 'list' }, d.notices.map((n) => h('li', {}, n.title, h('small', {}, CAT_BN[n.category] + ' • ' + fmtDateTime(n.created_at)))))
            : h('div', { class: 'empty' }, 'এখনো কোনো নোটিশ নেই')),
        h('div', { class: 'card' }, h('h3', {}, ic('clock'), 'সাম্প্রতিক কার্যক্রম'),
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
    const btn = h('button', { class: 'btn green block', type: 'submit' }, ic('upload'), 'আপলোড করুন');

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
      } catch (err) { msg.set(err.message); btn.disabled = false; btn.textContent = 'আপলোড করুন'; }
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
            h('button', { title: 'আগে আনুন', onclick: () => move(k, list, idx, -1) }, ic('chevron-left')),
            h('button', { title: 'পরে নিন', onclick: () => move(k, list, idx, 1) }, ic('chevron-right')),
            h('button', { title: x.active ? 'লুকান' : 'দেখান', onclick: async () => { try { await api('/media/' + x.id, { method: 'PATCH', body: { active: !x.active } }); pageMedia(); } catch (e) { alert(e.message); } } }, ic(x.active ? 'eye' : 'eye-off')),
            h('button', { title: 'মুছুন', onclick: async () => { if (!confirm('ছবিটি স্থায়ীভাবে মুছে যাবে। নিশ্চিত?')) return; try { await api('/media/' + x.id, { method: 'DELETE' }); pageMedia(); } catch (e) { alert(e.message); } } }, ic('trash-2'))))))
          : h('div', { class: 'card empty' }, 'এখনো কোনো ছবি নেই'));
    };
    shell('media', h('div', {}, h('h2', { class: 'page' }, ic('images'), 'ব্যানার ও অনুষ্ঠানের ছবি'), form, section('banner'), section('gallery')));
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
    } }, fields, h('button', { class: 'btn block', type: 'submit' }, ic('check'), 'সংরক্ষণ করুন'), msg);
    shell('school', h('div', {}, h('h2', { class: 'page' }, ic('school'), 'স্কুলের তথ্য'), form));
  }


  // ================= শিক্ষার্থী =================
  let classList = null;
  async function getClasses() { if (!classList) classList = (await api('/public/classes')).classes; return classList; }
  let stFilter = { class_id: '', q: '' };

  async function pageStudents() {
    shell('students', loading());
    const classes = await getClasses();
    const isAdmin = me.role === 'admin';
    const cls = h('select', { class: 'in', onchange: () => { stFilter.class_id = cls.value; load(); } }, h('option', { value: '' }, 'সব শ্রেণি'), classes.map((c) => h('option', { value: c.id }, c.name)));
    cls.value = stFilter.class_id;
    const q = h('input', { class: 'in', placeholder: 'নাম বা মোবাইল দিয়ে খুঁজুন', value: stFilter.q });
    let tm; q.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => { stFilter.q = q.value; load(); }, 300); });
    const listBox = h('div', {});
    const count = h('small', { class: 'empty' });
    shell('students', h('div', {},
      h('h2', { class: 'page' }, ic('graduation-cap'), 'শিক্ষার্থী'),
      h('div', { class: 'toolbar' }, h('div', { style: 'width:150px' }, cls), h('div', { class: 'grow' }, q),
        isAdmin ? h('button', { class: 'btn', onclick: () => studentForm(null, classes, load) }, ic('user-plus'), 'নতুন শিক্ষার্থী') : null),
      count, listBox));
    async function load() {
      listBox.replaceChildren(skeleton(4, 66));
      try {
        const qs = new URLSearchParams(); if (stFilter.class_id) qs.set('class_id', stFilter.class_id); if (stFilter.q) qs.set('q', stFilter.q);
        const { students } = await api('/students?' + qs);
        count.textContent = 'মোট ' + bn(students.length) + ' জন';
        listBox.replaceChildren(...(students.length ? students.map((s) => {
          const av = h('div', { class: 'avatar' }, ic('user-round'));
          if (s.has_photo) { const im = h('img', { alt: '' }); av.replaceChildren(im); api.img(im, `/students/${s.id}/photo`); }
          return h('div', { class: 'srow', onclick: () => studentForm(s, classes, load) }, av,
            h('div', { class: 'sm' }, h('b', {}, s.name), h('small', {}, (s.class_name || '') + ' • ' + (s.phone || ''))), h('span', { class: 'roll' }, 'রোল ' + bn(s.roll)));
        }) : [h('div', { class: 'card empty' }, 'কোনো শিক্ষার্থী পাওয়া যায়নি' + (isAdmin ? ' — "নতুন শিক্ষার্থী" চেপে যোগ করুন' : ''))]));
      } catch (e) { if (e.message !== 'unauthorized') listBox.replaceChildren(h('div', { class: 'msg err' }, e.message)); }
    }
    load();
  }

  function studentForm(s, classes, onDone) {
    const isAdmin = me.role === 'admin';
    const msg = msgBox();
    const inp = (k, ph, extra = {}) => h('input', { class: 'in', value: (s && s[k]) || '', placeholder: ph || '', ...extra });
    const name = inp('name', 'শিক্ষার্থীর পুরো নাম', { maxlength: 100 });
    const cls = h('select', { class: 'in' }, h('option', { value: '' }, 'শ্রেণি বেছে নিন'), classes.map((c) => h('option', { value: c.id }, c.name)));
    if (s) cls.value = s.class_id;
    const roll = inp('roll', 'যেমন: ৫', { inputmode: 'numeric' });
    const phone = inp('phone', '০১XXXXXXXXX', { inputmode: 'tel' });
    const gender = h('select', { class: 'in' }, h('option', { value: '' }, '—'), h('option', { value: 'male' }, 'ছেলে'), h('option', { value: 'female' }, 'মেয়ে'));
    gender.value = (s && s.gender) || '';
    const dob = h('input', { class: 'in', type: 'date', value: s && s.dob ? String(s.dob).slice(0, 10) : '' });
    const father = inp('father_name', 'পিতার নাম'), mother = inp('mother_name', 'মাতার নাম'), guardian = inp('guardian_name', 'অভিভাবকের নাম (ঐচ্ছিক)');
    const addr = inp('present_address', 'বর্তমান ঠিকানা');
    let photo; // undefined = অপরিবর্তিত, '' = মুছবে, data URL = নতুন
    const av = h('div', { class: 'avatar' }, ic('user-round'));
    if (s && s.has_photo) { const im = h('img', { alt: '' }); av.replaceChildren(im); api.img(im, `/students/${s.id}/photo`); }
    const file = h('input', { type: 'file', accept: 'image/*', capture: false, class: 'hidden', onchange: async () => {
      try { photo = await compressImage(file.files[0], 480, 0.8); av.replaceChildren(h('img', { src: photo, alt: '' })); } catch (e) { msg.set(e.message); }
    } });
    const L = (t, n) => h('div', {}, h('label', { class: 'f' }, t), n);
    const form = h('form', { onsubmit: async (e) => {
      e.preventDefault(); msg.set('');
      const body = { name: name.value, class_id: cls.value, roll: roll.value, phone: phone.value, gender: gender.value, dob: dob.value,
        father_name: father.value, mother_name: mother.value, guardian_name: guardian.value, present_address: addr.value };
      if (photo !== undefined) body.photo = photo;
      save.disabled = true;
      try {
        await api(s ? '/students/' + s.id : '/students', { method: s ? 'PATCH' : 'POST', body });
        bg.close(); onDone();
      } catch (err) { msg.set(err.message); save.disabled = false; }
    } });
    const save = h('button', { class: 'btn block', type: 'submit' }, ic('check'), s ? 'পরিবর্তন সংরক্ষণ' : 'শিক্ষার্থী যোগ করুন');
    form.append(
      h('div', { class: 'photo-pick' }, av, isAdmin ? h('div', { style: 'display:grid;gap:6px' },
        h('button', { type: 'button', class: 'btn ghost sm', onclick: () => file.click() }, ic('camera'), 'ছবি বেছে নিন'),
        s && s.has_photo ? h('button', { type: 'button', class: 'btn danger sm', onclick: () => { photo = ''; av.replaceChildren(ic('user-round')); } }, ic('trash-2'), 'ছবি সরান') : null) : null, file),
      L('নাম *', name), h('div', { class: 'row2' }, h('div', {}, L('শ্রেণি *', cls)), h('div', {}, L('রোল *', roll))),
      L('মোবাইল নম্বর * (এটি দিয়েই লগইন)', phone), h('div', { class: 'row2' }, h('div', {}, L('লিঙ্গ', gender)), h('div', {}, L('জন্ম তারিখ', dob))),
      L('পিতার নাম', father), L('মাতার নাম', mother), L('অভিভাবক', guardian), L('ঠিকানা', addr),
      isAdmin ? save : null, msg);
    if (!isAdmin) form.querySelectorAll('input,select').forEach((i) => { i.disabled = true; });
    if (isAdmin && s) form.append(h('button', { type: 'button', class: 'btn danger block', onclick: async () => {
      if (!confirm(`"${s.name}" কে স্থায়ীভাবে মুছে ফেলবেন? এটি ফেরানো যাবে না।`)) return;
      try { await api('/students/' + s.id, { method: 'DELETE' }); bg.close(); onDone(); } catch (err) { msg.set(err.message); }
    } }, ic('trash-2'), 'মুছে ফেলুন'));
    const bg = sheet(s ? 'শিক্ষার্থীর তথ্য' : 'নতুন শিক্ষার্থী', form);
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
    shell('account', h('div', {}, h('h2', { class: 'page' }, ic('settings'), 'আমার অ্যাকাউন্ট'),
      h('div', { class: 'card', style: 'max-width:420px;margin-bottom:12px' }, h('b', {}, me.name), h('div', { class: 'empty' }, ROLE_BN[me.role] + ' • ' + me.username)), f));
  }

  // ================= রাউটার =================
  async function route() {
    if (!me) return;
    const page = location.hash.replace('#/', '') || 'dashboard';
    try {
      if (page === 'account') pageAccount();
      else if (page === 'students') await pageStudents();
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
      me = u; route(); hideSplash();
    } catch (e) { if (e.message !== 'unauthorized') { api.store.token = null; showLogin(); } }
  })();
})();
