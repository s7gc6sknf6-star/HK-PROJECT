/* HK PROJECT 共通処理（閲覧画面・編集画面で共用） */
(function () {
  const HK = (window.HK = {});

  HK.TABLES = [
    'site_settings', 'generations', 'personality_tags', 'members', 'member_personality_tags',
    'units', 'unit_memberships', 'projects', 'project_categories', 'project_participations',
    'news', 'schedules', 'blogs', 'discography', 'history_categories', 'history_events'
  ];

  /* ---------- 文字の安全処理 ---------- */
  HK.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  HK.nl = (s) => HK.esc(s).replace(/\n/g, '<br>');
  HK.safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : '');

  /* ---------- Supabase 接続 ---------- */
  HK.cfg = () => {
    const c = window.HK_CONFIG || {};
    let u = '', k = '';
    try { u = localStorage.getItem('hk_url') || ''; k = localStorage.getItem('hk_key') || ''; } catch (e) { /* 無視 */ }
    return { url: (c.SUPABASE_URL || u || '').trim(), key: (c.SUPABASE_ANON_KEY || k || '').trim() };
  };
  HK.client = () => {
    if (HK._c) return HK._c;
    const { url, key } = HK.cfg();
    if (!url || !key || !window.supabase) return null;
    HK._c = window.supabase.createClient(url, key);
    return HK._c;
  };
  HK.setupScreen = (root, onDone) => {
    root.innerHTML = `
      <div class="setup">
        <h2>はじめの設定</h2>
        <p>Supabase（データの保存先）の2つの値を貼り付けて「保存」を押してください。この端末のブラウザに保存されます。</p>
        <label>Project URL<input id="s_url" placeholder="https://xxxx.supabase.co" autocapitalize="off" autocorrect="off"></label>
        <label>公開用キー（anon / publishable key）<input id="s_key" placeholder="eyJ... または sb_publishable_..." autocapitalize="off" autocorrect="off"></label>
        <button class="btn primary" id="s_save">保存</button>
      </div>`;
    root.querySelector('#s_save').onclick = () => {
      const u = root.querySelector('#s_url').value.trim();
      const k = root.querySelector('#s_key').value.trim();
      if (!/^https:\/\/.+/.test(u) || k.length < 20) { alert('URLとキーを正しく貼り付けてください。'); return; }
      localStorage.setItem('hk_url', u.replace(/\/+$/, ''));
      localStorage.setItem('hk_key', k);
      HK._c = null;
      onDone();
    };
  };

  HK.loadAll = async () => {
    const c = HK.client();
    if (!c) throw new Error('接続設定がありません');
    const res = await Promise.all(HK.TABLES.map((t) => c.from(t).select('*')));
    const out = {};
    res.forEach((r, i) => {
      if (r.error) throw new Error(HK.TABLES[i] + '：' + r.error.message);
      out[HK.TABLES[i]] = r.data || [];
    });
    out.settings = out.site_settings[0] || {};
    return out;
  };

  /* ---------- 日付 ---------- */
  const pad = (n, w) => String(n).padStart(w || 2, '0');
  HK.pad = pad;
  HK.parseDate = (d) => {
    if (!d) return null;
    const m = String(d).slice(0, 10).split('-').map(Number);
    return { y: m[0], m: m[1], d: m[2] };
  };
  HK.fmtDate = (d, prec) => {
    const p = HK.parseDate(d);
    if (!p) return '';
    if (prec === 'y') return p.y + '年';
    if (prec === 'ym') return p.y + '年' + p.m + '月';
    return p.y + '年' + p.m + '月' + p.d + '日';
  };
  /* 並び替え用：年のみ=年の先頭、年月=月の先頭、年月日=実日付 */
  HK.dateKey = (d, prec) => {
    const p = HK.parseDate(d);
    if (!p) return null;
    if (prec === 'y') return [p.y, 0, 0];
    if (prec === 'ym') return [p.y, p.m, 0];
    return [p.y, p.m, p.d];
  };
  HK.cmpKey = (a, b) => {
    for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i];
    return 0;
  };
  HK.jstNow = () => new Date(Date.now() + 9 * 3600 * 1000);
  HK.todayJST = () => {
    const n = HK.jstNow();
    return `${n.getUTCFullYear()}-${pad(n.getUTCMonth() + 1)}-${pad(n.getUTCDate())}`;
  };
  HK.age = (birth) => {
    const p = HK.parseDate(birth);
    if (!p) return null;
    const n = HK.jstNow();
    const ny = n.getUTCFullYear(), nm = n.getUTCMonth() + 1, nd = n.getUTCDate();
    let a = ny - p.y;
    if (nm < p.m || (nm === p.m && nd < p.d)) a--;
    return a;
  };
  HK.zodiac = (birth) => {
    const p = HK.parseDate(birth);
    if (!p) return '';
    const t = [[1, 20, 'みずがめ座'], [2, 19, 'うお座'], [3, 21, 'おひつじ座'], [4, 20, 'おうし座'],
      [5, 21, 'ふたご座'], [6, 22, 'かに座'], [7, 23, 'しし座'], [8, 23, 'おとめ座'],
      [9, 23, 'てんびん座'], [10, 24, 'さそり座'], [11, 23, 'いて座'], [12, 22, 'やぎ座']];
    let z = 'やぎ座';
    t.forEach((r) => { if (p.m > r[0] || (p.m === r[0] && p.d >= r[1])) z = r[2]; });
    return z;
  };
  /* 日時（日本時間）*/
  HK.fmtDateTime = (ts) => {
    if (!ts) return '';
    const n = new Date(new Date(ts).getTime() + 9 * 3600 * 1000);
    return `${n.getUTCFullYear()}年${n.getUTCMonth() + 1}月${n.getUTCDate()}日 ${pad(n.getUTCHours())}:${pad(n.getUTCMinutes())}`;
  };
  HK.toLocalInput = (ts) => {
    if (!ts) return '';
    const n = new Date(new Date(ts).getTime() + 9 * 3600 * 1000);
    return `${n.getUTCFullYear()}-${pad(n.getUTCMonth() + 1)}-${pad(n.getUTCDate())}T${pad(n.getUTCHours())}:${pad(n.getUTCMinutes())}`;
  };
  HK.fromLocalInput = (v) => (v ? v + ':00+09:00' : null);

  /* ---------- 表示用ラベル ---------- */
  HK.byOrder = (a, b) => ((a.sort_order == null ? 1e9 : a.sort_order) - (b.sort_order == null ? 1e9 : b.sort_order))
    || String(a.created_at || '').localeCompare(String(b.created_at || ''));
  HK.genOf = (DB, m) => DB.generations.find((g) => g.id === m.generation_id) || null;
  HK.groupLabel = (DB, m) => {
    if (m.group_name === 'HK STARS') {
      const g = HK.genOf(DB, m);
      return g ? `HK STARS ${g.name}` : 'HK STARS';
    }
    return m.group_name || 'HK PROJECT';
  };

  /* ---------- 年表の組み立て ----------
     自動生成イベントは元データから毎回作る（コピーを保存しない＝二重登録・古い情報の残りがない）。
     opts.all=true のとき、非掲載の元データも含める（編集画面用）。 */
  HK.buildHistory = (DB, opts) => {
    const all = !!(opts && opts.all);
    const ev = [];
    const missing = [];
    const S = DB.settings || {};
    const ok = (r) => all || r.published !== false;
    const add = (o) => {
      const key = HK.dateKey(o.date, o.prec);
      if (!key) { if (o.kind === 'auto') missing.push(o); return; }
      ev.push(Object.assign({ key }, o));
    };

    [['founded_date', '事務所設立', '事務所'], ['hkp_date', 'HK PROJECT 結成', 'グループ'], ['hks_date', 'HK STARS 結成', 'グループ']]
      .forEach(([k, title, cat]) => add({
        kind: 'auto', src: 'サイト設定', date: S[k], prec: S[k + '_prec'], title, category: cat,
        link: '#/profile', edit: '#/settings'
      }));

    DB.generations.filter(ok).forEach((g) => add({
      kind: 'auto', src: '期生管理', date: g.debut_date, prec: g.debut_date_prec,
      title: `${g.group_name || 'HK STARS'} ${g.name} デビュー`, category: '期生', photo: g.photo,
      desc: g.intro ? g.intro.split('\n')[0] : '', link: '#/generation/' + g.id, edit: '#/generations/edit/' + g.id,
      hidden: g.published === false
    }));

    DB.discography.filter(ok).forEach((d) => add({
      kind: 'auto', src: 'DISCOGRAPHY', date: d.release_date, prec: d.release_date_prec,
      title: `${d.title} リリース`, category: '作品', photo: d.cover, desc: d.kind || '',
      link: '#/discography', edit: '#/discography/edit/' + d.id, hidden: d.published === false
    }));

    DB.units.filter(ok).forEach((u) => add({
      kind: 'auto', src: 'ユニット管理', date: u.formed_date, prec: u.formed_date_prec,
      title: `${u.name} 結成`, category: 'ユニット', photo: u.photo,
      link: '#/unit/' + u.id, edit: '#/units/edit/' + u.id, hidden: u.published === false
    }));

    DB.projects.filter((p) => p.show_in_history && ok(p)).forEach((p) => add({
      kind: 'auto', src: '選抜・企画管理', date: p.event_date, prec: p.event_date_prec,
      title: p.title, category: 'PROJECT', desc: p.kind || '',
      link: '#/project/' + p.id, edit: '#/projects/edit/' + p.id, hidden: p.published === false
    }));

    DB.history_events.filter(ok).forEach((h) => add({
      kind: 'manual', src: 'HISTORY管理', date: h.event_date, prec: h.event_date_prec || 'ymd',
      title: h.title, category: ((DB.history_categories || []).find((c) => c.id === h.category_id) || {}).name || '',
      photo: h.photo, desc: h.description || '',
      edit: '#/history_events/edit/' + h.id, hidden: h.published === false
    }));

    ev.sort((a, b) => HK.cmpKey(a.key, b.key) || String(a.title).localeCompare(String(b.title), 'ja'));
    return { events: ev, missing };
  };

  HK.img = (url, cls) => (url ? `<img class="${cls || ''}" src="${HK.esc(url)}" alt="" loading="lazy">` : '');
})();
