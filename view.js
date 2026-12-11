/* HK PROJECT 閲覧画面 */
(function () {
  const { esc, nl, img } = HK;
  const app = document.getElementById('app');
  let DB = null;
  let loadedAt = 0;
  const filt = { group: '', gen: '', q: '' };
  let tlOrder = 'desc';

  const pub = (rows) => rows.filter((r) => r.published !== false);
  const find = (t, id) => DB[t].find((r) => r.id === id);
  const ph = (url, text, cls) => `<div class="ph zoom ${cls || ''}">${url ? img(url) : esc((text || '').slice(0, 1))}</div>`;
  const sortedMembers = () => pub(DB.members).sort(HK.byOrder);
  const gensPub = () => pub(DB.generations).sort(HK.byOrder);
  const noItems = '<p class="empty">まだ登録がありません</p>';
  const back = (href, label) => `<a class="back" href="${href}">← ${label}</a>`;
  const head = (t, sub) => {
    const en = /^[\x20-\x7E]*$/.test(String(t).replace(/&[a-z#0-9]+;/g, ''));
    return `<div class="phead rv"><h1 class="${en ? 'en' : 'jp'}">${t}</h1>${sub ? `<p>${sub}</p>` : ''}<span class="rule"></span></div>`;
  };
  const subH = (t) => `<h2 class="sub rv">${t}</h2>`;
  const viewAll = (href) => `<a class="all" href="${href}">VIEW ALL<i></i></a>`;
  const dateLabel = (d) => (d ? HK.fmtDate(d, 'ymd') : '');

  /* ---------- 部品 ---------- */
  function memberCard(m) {
    return `<a class="card rv" href="#/member/${m.id}">${ph(m.photo, m.stage_name)}
      <div class="nm">${esc(m.stage_name)}</div><div class="sb">${esc(HK.groupLabel(DB, m))}</div></a>`;
  }
  function unitCard(u) {
    return `<a class="card rv" href="#/unit/${u.id}">${ph(u.photo, u.name, 'land')}
      <div class="nm">${esc(u.name)}</div><div class="sb">${esc(HK.fmtDate(u.formed_date, u.formed_date_prec))}${u.formed_date ? ' 結成' : ''}</div></a>`;
  }
  function row(href, th, date, title, sub) {
    return `<a class="row rv" href="${href}"><div class="tx">
      <div class="dt">${esc(date)}</div><div class="tt">${esc(title)}</div>${sub ? `<div class="muted">${esc(sub)}</div>` : ''}</div>${th ? `<div class="th zoom">${img(th)}</div>` : ''}</a>`;
  }
  const newsRows = (arr) => arr.map((n) => row('#/news/' + n.id, n.thumbnail, dateLabel(n.posted_at), n.title)).join('');
  const sortNews = (a, b) => (b.posted_at || '').localeCompare(a.posted_at || '') || (a.sort_order || 0) - (b.sort_order || 0);
  const projectsSorted = () => pub(DB.projects).sort((a, b) => {
    const ka = HK.dateKey(a.event_date, a.event_date_prec), kb = HK.dateKey(b.event_date, b.event_date_prec);
    if (ka && kb) return HK.cmpKey(kb, ka);
    return ka ? -1 : kb ? 1 : 0;
  });
  const projRow = (p) => row('#/project/' + p.id, '', HK.fmtDate(p.event_date, p.event_date_prec), p.title, p.kind);
  const schedSorted = () => pub(DB.schedules).sort((a, b) => (a.starts_at || '').localeCompare(b.starts_at || ''));
  const schedRow = (s) => row('#/schedule/' + s.id, '', HK.fmtDateTime(s.starts_at), s.title, s.place);

  /* ---------- 各ページ ---------- */
  const pages = {};

  pages.home = () => {
    const S = DB.settings;
    const news = pub(DB.news).sort(sortNews).slice(0, 3);
    const mem = sortedMembers().slice(0, 4);
    const units = pub(DB.units).sort(HK.byOrder).slice(0, 4);
    const projs = projectsSorted().slice(0, 3);
    const now = new Date().toISOString();
    const sc = schedSorted();
    const upcoming = sc.filter((s) => (s.starts_at || '') >= now).slice(0, 3);
    const sched = upcoming.length ? upcoming : sc.slice(-3).reverse();
    const logoImg = (window.HK_CONFIG || {}).LOGO_IMAGE;
    const hero = `<section class="hero${S.hero_image ? ' has-img' : ''}">${S.hero_image ? `<div class="bg zoom"><img src="${esc(S.hero_image)}" alt=""></div>` : ''}
      <div class="hero-in"><p class="hero-sub rv">OFFICIAL WEB SITE</p>
      <h1 class="hero-logo rv" style="--d:150ms">${logoImg ? `<img src="${esc(logoImg)}" alt="${esc(S.site_name || 'HK PROJECT')}">` : esc(S.site_name || 'HK PROJECT')}</h1>
      ${S.tagline ? `<p class="hero-tag rv" style="--d:300ms">${esc(S.tagline)}</p>` : ''}</div><div class="scroll">SCROLL</div></section>`;
    const sec = (t, jp, more, body) => `<section class="sec"><div class="sec-head rv"><div><h2>${t}</h2><span class="jp">${jp}</span></div>${viewAll(more)}</div>${body}</section>`;
    const link = (href, label) => `<div class="more-wrap rv"><a class="btn" href="${href}">${label}</a></div>`;
    return hero + '<div class="wrap">'
      + sec('NEWS', 'ニュース', '#/news', news.length ? `<div class="list">${newsRows(news)}</div>` : noItems)
      + sec('MEMBER', 'メンバー', '#/members', mem.length ? `<div class="grid">${mem.map(memberCard).join('')}</div>` : noItems)
      + sec('UNIT', 'ユニット', '#/units', units.length ? `<div class="grid wide">${units.map(unitCard).join('')}</div>` : noItems)
      + sec('PROJECT', '選抜・企画', '#/projects', projs.length ? `<div class="list">${projs.map(projRow).join('')}</div>` : noItems)
      + sec('SCHEDULE', 'スケジュール', '#/schedule', sched.length ? `<div class="list">${sched.map(schedRow).join('')}</div>` : noItems)
      + `<section class="sec"><div class="banners">
          <a class="banner rv" href="#/discography"><b>DISCOGRAPHY</b><span>作品一覧</span></a>
          <a class="banner rv" href="#/history" style="--d:120ms"><b>HISTORY</b><span>沿革・年表</span></a></div></section></div>`;
  };

  pages.news = (id) => {
    if (id) {
      const n = find('news', id);
      if (!n || n.published === false) return head('NEWS') + noItems + back('#/news', 'NEWS一覧');
      return `${head('NEWS', esc(dateLabel(n.posted_at)))}<h2 class="title rv">${esc(n.title)}</h2>
        ${n.thumbnail ? `<div class="photo zoom">${img(n.thumbnail)}</div>` : ''}<div class="body" style="margin-top:16px">${nl(n.body)}</div>${back('#/news', 'NEWS一覧')}`;
    }
    const arr = pub(DB.news).sort(sortNews);
    return head('NEWS', 'ニュース') + (arr.length ? `<div class="list">${newsRows(arr)}</div>` : noItems);
  };

  function memberListHtml() {
    const q = filt.q.trim().toLowerCase();
    const arr = sortedMembers().filter((m) => {
      if (filt.group && m.group_name !== filt.group) return false;
      if (filt.gen && m.generation_id !== filt.gen) return false;
      if (q) {
        const hay = [m.stage_name, m.reading, ...(m.nicknames || [])].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return arr.length ? `<div class="grid">${arr.map(memberCard).join('')}</div>` : '<p class="empty">該当するメンバーがいません</p>';
  }
  pages.members = () => {
    const gens = gensPub();
    const html = `${head('MEMBER', 'メンバー')}
      <div class="filters rv">
        <input id="f_q" type="search" placeholder="名前で検索" value="${esc(filt.q)}">
        <select id="f_g"><option value="">所属グループ：すべて</option>
          <option value="HK PROJECT"${filt.group === 'HK PROJECT' ? ' selected' : ''}>HK PROJECT</option>
          <option value="HK STARS"${filt.group === 'HK STARS' ? ' selected' : ''}>HK STARS</option></select>
        <select id="f_n"><option value="">期生：すべて</option>
          ${gens.map((g) => `<option value="${g.id}"${filt.gen === g.id ? ' selected' : ''}>${esc(g.name)}</option>`).join('')}</select>
      </div>
      <div id="mlist">${memberListHtml()}</div>
      <div class="more-wrap rv"><a class="btn jp" href="#/generations">期生の一覧を見る</a></div>`;
    setTimeout(() => {
      const upd = () => { document.getElementById('mlist').innerHTML = memberListHtml(); if (window.HK_reveal) window.HK_reveal(); };
      document.getElementById('f_q').oninput = (e) => { filt.q = e.target.value; upd(); };
      document.getElementById('f_g').onchange = (e) => { filt.group = e.target.value; upd(); };
      document.getElementById('f_n').onchange = (e) => { filt.gen = e.target.value; upd(); };
    });
    return html;
  };

  pages.member = (id) => {
    const m = find('members', id);
    if (!m || m.published === false) return head('MEMBER') + noItems + back('#/members', 'MEMBER一覧');
    const g = HK.genOf(DB, m);
    const age = HK.age(m.birth_date);
    const tagNames = DB.member_personality_tags.filter((x) => x.member_id === m.id)
      .map((x) => (DB.personality_tags.find((t) => t.id === x.tag_id) || {}).name).filter(Boolean);
    const units = DB.unit_memberships.filter((x) => x.member_id === m.id)
      .map((x) => find('units', x.unit_id)).filter((u) => u && u.published !== false);
    const parts = DB.project_participations.filter((x) => x.member_id === m.id).map((x) => {
      const p = find('projects', x.project_id), c = find('project_categories', x.category_id);
      return p && p.published !== false ? { p, c } : null;
    }).filter(Boolean).sort((a, b) => {
      const ka = HK.dateKey(a.p.event_date, a.p.event_date_prec) || [0, 0, 0];
      const kb = HK.dateKey(b.p.event_date, b.p.event_date_prec) || [0, 0, 0];
      return HK.cmpKey(kb, ka);
    });
    const groupHtml = m.group_name === 'HK STARS' && g
      ? `<a href="#/generation/${g.id}" style="color:var(--accent)">HK STARS ${esc(g.name)}</a>` : esc(HK.groupLabel(DB, m));
    const dl = [
      ['所属', groupHtml],
      ['生年月日', m.birth_date ? esc(HK.fmtDate(m.birth_date, 'ymd')) : ''],
      ['年齢', age != null ? age + '歳' : ''],
      ['星座', esc(HK.zodiac(m.birth_date))],
      ['ニックネーム', esc((m.nicknames || []).join('、'))],
      ['身長', m.height ? esc(m.height) + 'cm' : ''],
      ['出身地', esc(m.hometown)],
      ['MBTI', esc(m.mbti)],
      ['好きなもの', esc(m.likes)], ['嫌いなもの', esc(m.dislikes)],
      ['好きな食べ物', esc(m.fav_food)], ['苦手な食べ物', esc(m.dislike_food)], ['趣味', esc(m.hobby)]
    ].filter((r) => r[1]).map((r) => `<dt>${r[0]}</dt><dd>${r[1]}</dd>`).join('');
    const nameHtml = m.reading && m.reading.trim()
      ? `<ruby>${esc(m.stage_name)}<rp>（</rp><rt>${esc(m.reading.trim())}</rt><rp>）</rp></ruby>` : esc(m.stage_name);
    return `${head(nameHtml, esc(HK.groupLabel(DB, m)))}
      <div class="detail two rv"><div class="photo zoom">${m.photo ? img(m.photo) : ph('', m.stage_name)}</div>
      <div><dl class="prof">${dl}</dl>
        ${tagNames.length ? `<div class="chips" style="margin-top:14px">${tagNames.map((t) => `<span>${esc(t)}</span>`).join('')}</div>` : ''}
        ${m.bio ? `<div class="body" style="margin-top:18px">${nl(m.bio)}</div>` : ''}</div></div>
      ${units.length ? `${subH("UNIT")}<div class="chips">${units.map((u) => `<a href="#/unit/${u.id}">${esc(u.name)}</a>`).join('')}</div>` : ''}
      ${parts.length ? `${subH("選抜・企画 参加履歴")}<div class="list">${parts.map((x) =>
        row('#/project/' + x.p.id, '', HK.fmtDate(x.p.event_date, x.p.event_date_prec), x.p.title, x.c ? x.c.name : '')).join('')}</div>` : ''}
      ${back('#/members', 'MEMBER一覧')}`;
  };

  pages.generations = () => {
    const arr = gensPub();
    return head('GENERATION', '期生') + (arr.length ? `<div class="grid wide">${arr.map((g) => `
      <a class="card rv" href="#/generation/${g.id}">${ph(g.photo, g.name, 'land')}<div class="nm">${esc(g.group_name)} ${esc(g.name)}</div>
      <div class="sb">${g.debut_date ? esc(HK.fmtDate(g.debut_date, g.debut_date_prec)) + ' デビュー' : ''}</div></a>`).join('')}</div>` : noItems);
  };
  pages.generation = (id) => {
    const g = find('generations', id);
    if (!g || g.published === false) return head('GENERATION') + noItems + back('#/generations', '期生一覧');
    const mem = sortedMembers().filter((m) => m.generation_id === g.id);
    return `${head(esc(g.group_name) + ' ' + esc(g.name), g.debut_date ? esc(HK.fmtDate(g.debut_date, g.debut_date_prec)) + ' デビュー' : '')}
      ${g.photo ? `<div class="photo zoom">${img(g.photo)}</div>` : ''}
      ${g.intro ? `<div class="body" style="margin-top:16px">${nl(g.intro)}</div>` : ''}
      ${subH("MEMBER")}${mem.length ? `<div class="grid">${mem.map(memberCard).join('')}</div>` : noItems}
      ${back('#/generations', '期生一覧')}`;
  };

  pages.units = () => {
    const arr = pub(DB.units).sort(HK.byOrder);
    return head('UNIT', 'ユニット') + (arr.length ? `<div class="grid">${arr.map(unitCard).join('')}</div>` : noItems);
  };
  pages.unit = (id) => {
    const u = find('units', id);
    if (!u || u.published === false) return head('UNIT') + noItems + back('#/units', 'UNIT一覧');
    const mem = DB.unit_memberships.filter((x) => x.unit_id === u.id).map((x) => find('members', x.member_id))
      .filter((m) => m && m.published !== false).sort(HK.byOrder);
    const dl = [['読み', esc(u.reading)], ['結成日', esc(HK.fmtDate(u.formed_date, u.formed_date_prec))], ['代表曲', esc(u.signature_song)]]
      .filter((r) => r[1]).map((r) => `<dt>${r[0]}</dt><dd>${r[1]}</dd>`).join('');
    return `${head(esc(u.name), 'UNIT')}${u.photo ? `<div class="photo zoom">${img(u.photo)}</div>` : ''}
      <dl class="prof" style="margin-top:18px">${dl}</dl>
      ${u.concept ? `${subH("CONCEPT")}<div class="body">${nl(u.concept)}</div>` : ''}
      ${u.profile ? `${subH("PROFILE")}<div class="body">${nl(u.profile)}</div>` : ''}
      ${subH("MEMBER")}${mem.length ? `<div class="grid">${mem.map(memberCard).join('')}</div>` : noItems}
      ${back('#/units', 'UNIT一覧')}`;
  };

  pages.projects = () => {
    const arr = projectsSorted();
    return head('PROJECT', '選抜・企画') + (arr.length ? `<div class="list">${arr.map(projRow).join('')}</div>` : noItems);
  };
  pages.project = (id) => {
    const p = find('projects', id);
    if (!p || p.published === false) return head('PROJECT') + noItems + back('#/projects', 'PROJECT一覧');
    const cats = DB.project_categories.filter((c) => c.project_id === p.id).sort(HK.byOrder);
    const body = cats.map((c) => {
      const mem = DB.project_participations.filter((x) => x.category_id === c.id).map((x) => find('members', x.member_id))
        .filter((m) => m && m.published !== false).sort(HK.byOrder);
      return `${subH(esc(c.name))}${mem.length ? `<div class="grid">${mem.map(memberCard).join('')}</div>` : noItems}`;
    }).join('');
    return `${head(esc(p.title), esc([p.kind, HK.fmtDate(p.event_date, p.event_date_prec)].filter(Boolean).join(' ／ ')))}
      ${p.description ? `<div class="body">${nl(p.description)}</div>` : ''}${body}${back('#/projects', 'PROJECT一覧')}`;
  };

  pages.schedule = (id) => {
    if (id) {
      const s = find('schedules', id);
      if (!s || s.published === false) return head('SCHEDULE') + noItems + back('#/schedule', 'SCHEDULE一覧');
      const url = HK.safeUrl(s.url);
      const dl = [['日時', esc(HK.fmtDateTime(s.starts_at))], ['場所', esc(s.place)],
        ['関連URL', url ? `<a href="${esc(url)}" target="_blank" rel="noopener" style="color:var(--accent)">${esc(url)}</a>` : '']]
        .filter((r) => r[1]).map((r) => `<dt>${r[0]}</dt><dd>${r[1]}</dd>`).join('');
      return `${head(esc(s.title), 'SCHEDULE')}<dl class="prof">${dl}</dl>${s.body ? `<div class="body" style="margin-top:16px">${nl(s.body)}</div>` : ''}${back('#/schedule', 'SCHEDULE一覧')}`;
    }
    const now = new Date().toISOString();
    const all = schedSorted();
    const up = all.filter((s) => (s.starts_at || '') >= now);
    const past = all.filter((s) => (s.starts_at || '') < now).reverse();
    return head('SCHEDULE', 'スケジュール')
      + (up.length ? `${subH("これから")}<div class="list">${up.map(schedRow).join('')}</div>` : '')
      + (past.length ? `${subH("過去")}<div class="list">${past.map(schedRow).join('')}</div>` : '')
      + (all.length ? '' : noItems);
  };

  pages.blog = (id) => {
    if (id) {
      const b = find('blogs', id);
      if (!b || b.published === false) return head('BLOG') + noItems + back('#/blog', 'BLOG一覧');
      return `${head('BLOG', esc(dateLabel(b.posted_at)) + (b.author ? ' ／ ' + esc(b.author) : ''))}
        <h2 class="title rv">${esc(b.title)}</h2>${b.photo ? `<div class="photo zoom">${img(b.photo)}</div>` : ''}
        <div class="body" style="margin-top:16px">${nl(b.body)}</div>${back('#/blog', 'BLOG一覧')}`;
    }
    const arr = pub(DB.blogs).sort((a, b) => (b.posted_at || '').localeCompare(a.posted_at || ''));
    return head('BLOG', 'ブログ') + (arr.length ? `<div class="list">${arr.map((b) =>
      row('#/blog/' + b.id, b.photo, dateLabel(b.posted_at), b.title, b.author)).join('')}</div>` : noItems);
  };

  pages.discography = () => {
    const arr = pub(DB.discography).sort((a, b) => {
      const ka = HK.dateKey(a.release_date, a.release_date_prec), kb = HK.dateKey(b.release_date, b.release_date_prec);
      if (ka && kb) return HK.cmpKey(kb, ka);
      return ka ? -1 : kb ? 1 : 0;
    });
    return head('DISCOGRAPHY', '作品') + (arr.length ? `<div class="grid wide">${arr.map((d) => {
      const tr = (d.tracks || '').split('\n').map((s) => s.trim()).filter(Boolean);
      return `<div class="card rv"><div class="ph sq zoom">${d.cover ? img(d.cover) : esc(d.title.slice(0, 1))}</div>
        <div class="nm">${esc(d.title)}</div>
        <div class="sb"><span class="tag">${esc(d.kind || '')}</span>${esc(HK.fmtDate(d.release_date, d.release_date_prec))}</div>
        ${d.description ? `<div class="body" style="font-size:13px">${nl(d.description)}</div>` : ''}
        ${tr.length ? `<ol style="font-size:13px;padding-left:20px;margin:6px 0">${tr.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>` : ''}</div>`;
    }).join('')}</div>` : noItems);
  };

  pages.profile = () => {
    const S = DB.settings;
    const dl = [['事務所', esc(S.office_name)], ['事務所設立', esc(HK.fmtDate(S.founded_date, S.founded_date_prec))],
      ['HK PROJECT結成', esc(HK.fmtDate(S.hkp_date, S.hkp_date_prec))], ['HK STARS結成', esc(HK.fmtDate(S.hks_date, S.hks_date_prec))]]
      .filter((r) => r[1]).map((r) => `<dt>${r[0]}</dt><dd>${r[1]}</dd>`).join('');
    return `${head('PROFILE', '事務所紹介')}${S.profile_text ? `<div class="body">${nl(S.profile_text)}</div>` : ''}
      ${dl ? `<dl class="prof" style="margin-top:20px">${dl}</dl>` : ''}
      <div class="more-wrap rv"><a class="btn fill" href="#/history">HISTORY</a></div>`;
  };

  function timelineHtml() {
    const { events } = HK.buildHistory(DB);
    if (!events.length) return noItems;
    const list = events.slice();
    if (tlOrder === 'desc') list.reverse();
    let year = null, out = '';
    list.forEach((e) => {
      if (e.key[0] !== year) {
        if (year !== null) out += '</div>';
        year = e.key[0];
        out += `<div class="tl-year rv">${year}</div><div class="tl">`;
      }
      const t = e.link ? `<a href="${e.link}" style="color:var(--accent)">${esc(e.title)}</a>` : esc(e.title);
      out += `<div class="e rv"><div class="d">${esc(HK.fmtDate(e.date, e.prec))}${e.category ? ` <span class="tag">${esc(e.category)}</span>` : ''}</div>
        <div class="t">${t}</div>${e.desc ? `<div class="x">${nl(e.desc)}</div>` : ''}${e.photo ? img(e.photo) : ''}</div>`;
    });
    return out + '</div>';
  }
  pages.history = () => {
    setTimeout(() => {
      const upd = () => {
        document.getElementById('tl').innerHTML = timelineHtml(); if (window.HK_reveal) window.HK_reveal();
        document.querySelectorAll('.tl-tools button').forEach((b) => b.classList.toggle('on', b.dataset.o === tlOrder));
      };
      document.querySelectorAll('.tl-tools button').forEach((b) => { b.onclick = () => { tlOrder = b.dataset.o; upd(); }; });
      upd();
    });
    return `${head('HISTORY', '沿革・年表')}
      <div class="tl-tools rv"><button data-o="desc">新しい順</button><button data-o="asc">古い順</button></div><div id="tl"></div>`;
  };

  /* ---------- 見た目の動き（表示のみ。データ処理とは無関係） ---------- */
  const root = document.documentElement;
  const body = document.body;
  const nav = document.getElementById('nav');
  const btn = document.getElementById('menuBtn');
  function setMenu(open) {
    body.classList.toggle('menu-open', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  btn.onclick = () => setMenu(!body.classList.contains('menu-open'));
  nav.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });

  let io = null;
  function reveal() {
    if (io) io.disconnect();
    const els = Array.from(app.querySelectorAll('.rv, .zoom'));
    if (!('IntersectionObserver' in window)) { els.forEach((el) => el.classList.add('in')); return; }
    io = new IntersectionObserver((ents) => {
      ents.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    // 並んだ一覧は少しずつ時間差で表示
    app.querySelectorAll('.list, .grid, .banners, .tl').forEach((box) => {
      Array.from(box.querySelectorAll(':scope > .rv')).forEach((el, i) => { el.style.setProperty('--d', Math.min(i, 8) * 80 + 'ms'); });
    });
    els.forEach((el) => io.observe(el));
  }

  window.HK_reveal = reveal;
  const toTop = document.getElementById('toTop');
  toTop.onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' });
  window.addEventListener('scroll', () => toTop.classList.toggle('show', window.scrollY > 500), { passive: true });

  function renderFooter(S) {
    const links = [['HOME', '#/'], ['NEWS', '#/news'], ['MEMBER', '#/members'], ['UNIT', '#/units'], ['PROJECT', '#/projects'],
      ['SCHEDULE', '#/schedule'], ['BLOG', '#/blog'], ['DISCOGRAPHY', '#/discography'], ['HISTORY', '#/history'], ['PROFILE', '#/profile']];
    document.getElementById('foot').innerHTML = `<div class="f-logo">${esc(S.site_name || 'HK PROJECT')}</div>
      <div class="f-nav">${links.map((l) => `<a href="${l[1]}">${l[0]}</a>`).join('')}</div><small>© ${esc(S.office_name || 'HK PROJECT')}</small>`;
  }

  // オープニング
  const opening = document.getElementById('opening');
  let openingDone = !root.classList.contains('opening-on');
  function endOpening() {
    if (openingDone) return;
    openingDone = true;
    opening.classList.add('out');
    setTimeout(() => { root.classList.remove('opening-on'); }, 950);
  }
  if (!openingDone) {
    const logoImg = (window.HK_CONFIG || {}).LOGO_IMAGE;
    if (logoImg) document.getElementById('opLogo').innerHTML = `<img src="${esc(logoImg)}" alt="HK PROJECT">`;
    setTimeout(endOpening, 3400);
    opening.onclick = endOpening;
  }

  /* ---------- ルーター ---------- */
  let first = true;
  async function route() {
    setMenu(false);
    const hash = (location.hash || '#/').replace(/^#\/?/, '');
    const [name, id] = hash.split('/');
    const key = name || 'home';
    document.querySelectorAll('nav.menu a').forEach((a) => a.classList.toggle('on', a.dataset.r === key));
    if (!HK.client()) { HK.setupScreen(app, () => location.reload()); endOpening(); return; }
    if (!first) { app.classList.add('leaving'); await new Promise((r) => setTimeout(r, 220)); }
    try {
      if (!DB || Date.now() - loadedAt > 8000) {
        DB = await HK.loadAll();
        loadedAt = Date.now();
        const S = DB.settings;
        document.title = S.site_name || 'HK PROJECT';
        const lg = document.getElementById('logo');
        const logoImg = (window.HK_CONFIG || {}).LOGO_IMAGE;
        if (logoImg) lg.innerHTML = `<img src="${esc(logoImg)}" alt="${esc(S.site_name || 'HK PROJECT')}">`;
        else lg.textContent = S.site_name || 'HK PROJECT';
        renderFooter(S);
      }
      const fn = pages[key];
      const html = fn ? fn(id) : head('NOT FOUND') + back('#/', 'HOMEへ');
      app.innerHTML = key === 'home' && fn ? html : `<div class="wrap">${html}</div>`;
      window.scrollTo(0, 0);
      reveal();
    } catch (e) {
      app.innerHTML = `<div class="wrap"><div class="err">データを読み込めませんでした。<br><small>${esc(e.message)}</small><br>
        <small>データベースの設定（schema.sql の実行）と、接続情報を確認してください。</small></div>
        <button class="btn" id="resetCfg">接続情報を入力し直す</button></div>`;
      document.getElementById('resetCfg').onclick = () => {
        localStorage.removeItem('hk_url'); localStorage.removeItem('hk_key'); HK._c = null; location.reload();
      };
    }
    app.classList.remove('leaving');
    first = false;
  }
  window.addEventListener('hashchange', route);
  window.addEventListener('pageshow', (e) => { if (e.persisted) { loadedAt = 0; route(); } });
  route();
})();
