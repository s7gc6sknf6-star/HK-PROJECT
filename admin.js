/* HK PROJECT 編集画面 */
(function () {
  const { esc } = HK;
  const app = document.getElementById('app');
  const drawer = document.getElementById('drawer');
  let DB = null;
  let C = null;
  let ctx = {};

  const MENU = [['dashboard', 'ダッシュボード'], ['members', 'メンバー管理'], ['generations', '期生管理'], ['units', 'ユニット管理'],
    ['projects', '選抜・企画管理'], ['news', 'NEWS管理'], ['schedules', 'SCHEDULE管理'], ['blogs', 'BLOG管理'],
    ['discography', 'DISCOGRAPHY管理'], ['history', 'HISTORY管理'], ['history_categories', '年表カテゴリー管理'], ['settings', 'サイト設定']];
  const normCat = (n) => String(n).normalize('NFKC').replace(/\s+/g, ' ').trim();
  const MBTI = ['', 'INTJ', 'INTP', 'ENTJ', 'ENTP', 'INFJ', 'INFP', 'ENFJ', 'ENFP', 'ISTJ', 'ISFJ', 'ESTJ', 'ESFJ', 'ISTP', 'ISFP', 'ESTP', 'ESFP'];
  const dateDesc = (k) => (a, b) => (b[k] || '').localeCompare(a[k] || '');
  const pdateDesc = (k) => (a, b) => {
    const ka = HK.dateKey(a[k], a[k + '_prec']), kb = HK.dateKey(b[k], b[k + '_prec']);
    return ka && kb ? HK.cmpKey(kb, ka) : ka ? -1 : kb ? 1 : 0;
  };

  /* ---------- 項目の定義 ---------- */
  const E = {
    members: {
      title: 'メンバー', table: 'members', arrows: true, search: true, sort: HK.byOrder,
      label: (r) => r.stage_name,
      sub: (r) => HK.groupLabel(DB, r) + (r.published === false ? '（非掲載）' : ''),
      thumb: (r) => r.photo,
      confirmDelete: (r) => `「${r.stage_name}」を削除します。\nこのメンバーのユニット所属・選抜参加の記録も一緒に消えます。\nよろしいですか？`,
      fields: [
        { k: 'stage_name', l: '芸名', t: 'text', req: true },
        { k: 'reading', l: '芸名の読み', t: 'text', help: 'ひらがなで入力' },
        { k: 'birth_date', l: '生年月日', t: 'bdate', help: '年齢と星座は、ここから自動で計算されます（日本時間）' },
        { k: 'nicknames', l: 'ニックネーム', t: 'lines', help: '複数ある場合は、1行に1つずつ入力' },
        { k: 'height', l: '身長（cm）', t: 'number' },
        { k: 'hometown', l: '出身地', t: 'text' },
        { k: 'mbti', l: 'MBTI', t: 'select', opts: MBTI.map((m) => [m, m || '未設定']) },
        { k: '_tags', t: 'tags' },
        { k: 'likes', l: '好きなもの', t: 'text' },
        { k: 'dislikes', l: '嫌いなもの', t: 'text' },
        { k: 'fav_food', l: '好きな食べ物', t: 'text' },
        { k: 'dislike_food', l: '苦手な食べ物', t: 'text' },
        { k: 'hobby', l: '趣味', t: 'text' },
        { k: 'photo', l: 'プロフィール写真', t: 'image' },
        { k: 'bio', l: 'プロフィール本文', t: 'textarea' },
        { k: 'group_name', l: '所属グループ', t: 'select', req: true, opts: ['HK PROJECT', 'HK STARS'] },
        { k: 'generation_id', l: '所属期生', t: 'gen', help: 'HK STARSのメンバーは必ず選択してください（期生管理で登録した期生から選べます）' },
        { k: 'sort_order', l: '表示順', t: 'number', help: '小さい数字ほど先に表示。一覧の「↑↓」でも変えられます' },
        { k: 'published', l: '閲覧画面への掲載', t: 'bool', text: '閲覧画面に掲載する' }
      ],
      bind(root) {
        const g = root.querySelector('[data-k="group_name"]');
        const w = root.querySelector('#genwrap');
        const sync = () => { w.style.display = g.value === 'HK STARS' ? '' : 'none'; };
        g.onchange = sync; sync();
      },
      validate(v, root, errs) {
        if (v.group_name === 'HK STARS' && !v.generation_id) errs.push('HK STARSのメンバーは、所属期生を選択してください');
        if (v.group_name !== 'HK STARS') v.generation_id = null;
      },
      async afterSave(id, root) {
        const ids = new Set([...root.querySelectorAll('.tagchk:checked')].map((x) => x.value));
        const names = root.querySelector('#newtags').value.split(/[,、，\n]/).map((s) => s.trim()).filter(Boolean);
        for (const n of names) {
          let t = DB.personality_tags.find((x) => x.name === n);
          if (!t) {
            const r = await C.from('personality_tags').insert({ name: n }).select().single();
            if (r.error) throw r.error;
            t = r.data;
          }
          ids.add(t.id);
        }
        const r = await C.rpc('save_member_tags', { p_member: id, p_tags: [...ids] });
        if (r.error) throw r.error;
      }
    },

    personality_tags: {
      title: '性格タグ', table: 'personality_tags', back: 'members', sort: (a, b) => a.name.localeCompare(b.name, 'ja'),
      label: (r) => r.name, sub: () => '',
      confirmDelete: (r) => `タグ「${r.name}」を削除します。\nメンバーに付いているこのタグも外れます。よろしいですか？`,
      fields: [{ k: 'name', l: 'タグ名', t: 'text', req: true }]
    },

    generations: {
      title: '期生', table: 'generations', arrows: true, sort: HK.byOrder,
      label: (r) => `${r.group_name} ${r.name}`,
      sub: (r) => {
        const n = DB.members.filter((m) => m.generation_id === r.id).length;
        return `所属${n}人` + (r.debut_date ? ' ／ デビュー ' + HK.fmtDate(r.debut_date, r.debut_date_prec) : '') + (r.published === false ? '（非掲載）' : '');
      },
      thumb: (r) => r.photo,
      confirmDelete: (r) => `期生「${r.name}」を削除します。よろしいですか？\n（所属メンバーがいる場合は削除できません）`,
      fields: [
        { k: 'name', l: '期生名', t: 'text', req: true, help: '例：1期生、1.5期生' },
        { k: 'group_name', l: '所属グループ', t: 'select', req: true, opts: ['HK STARS'], help: '現在はHK STARS専用です' },
        { k: 'debut_date', l: 'デビュー日', t: 'pdate', help: '年だけ・年月だけでも登録できます。HISTORY（年表）に自動で載ります' },
        { k: 'intro', l: '期生紹介文', t: 'textarea' },
        { k: 'photo', l: 'メイン写真', t: 'image' },
        { k: 'sort_order', l: '表示順', t: 'number' },
        { k: 'published', l: '閲覧画面への掲載', t: 'bool', text: '閲覧画面に掲載する' }
      ],
      extra: (rec) => {
        if (!rec.id) return '';
        const ms = DB.members.filter((m) => m.generation_id === rec.id).sort(HK.byOrder);
        return `<h2>所属メンバー（${ms.length}人）</h2>` + (ms.length
          ? ms.map((m) => `<a class="row" href="#/members/edit/${m.id}"><div class="grow"><div class="nm">${esc(m.stage_name)}</div></div><span class="btn sm">編集</span></a>`).join('')
          : '<p class="muted">まだ所属メンバーがいません。メンバー管理で期生を選ぶと、ここに表示されます。</p>');
      }
    },

    units: {
      title: 'ユニット', table: 'units', arrows: true, sort: HK.byOrder,
      label: (r) => r.name,
      sub: (r) => `メンバー${DB.unit_memberships.filter((x) => x.unit_id === r.id).length}人` + (r.formed_date ? ' ／ 結成 ' + HK.fmtDate(r.formed_date, r.formed_date_prec) : '') + (r.published === false ? '（非掲載）' : ''),
      thumb: (r) => r.photo,
      confirmDelete: (r) => `ユニット「${r.name}」を削除します。\n所属メンバーの記録も一緒に消えます。よろしいですか？`,
      fields: [
        { k: 'name', l: 'ユニット名', t: 'text', req: true },
        { k: 'reading', l: '読み', t: 'text' },
        { k: 'formed_date', l: '結成日', t: 'pdate', help: '結成日が、全メンバーの加入日になります。HISTORYに自動で載ります' },
        { k: 'concept', l: 'コンセプト', t: 'textarea' },
        { k: 'profile', l: 'プロフィール', t: 'textarea' },
        { k: 'signature_song', l: '代表曲', t: 'text' },
        { k: 'photo', l: 'メイン写真', t: 'image' },
        { k: 'sort_order', l: '表示順', t: 'number' },
        { k: 'published', l: '閲覧画面への掲載', t: 'bool', text: '閲覧画面に掲載する' }
      ],
      extra: (rec) => {
        const cur = new Set(DB.unit_memberships.filter((x) => x.unit_id === rec.id).map((x) => x.member_id));
        return `<h2>所属メンバー</h2><p class="help">チェックを入れたメンバーが所属します。外して保存すると所属の記録が削除されます。</p>
          <input class="filter" data-filter="#umlist" placeholder="名前で絞り込み">
          <div class="mlist" id="umlist">${memberChecks(cur, 'mchk')}</div>`;
      },
      confirmSave(id, root) {
        if (!id) return null;
        const sel = new Set([...root.querySelectorAll('.mchk:checked')].map((x) => x.value));
        const gone = DB.unit_memberships.filter((x) => x.unit_id === id && !sel.has(x.member_id))
          .map((x) => (DB.members.find((m) => m.id === x.member_id) || {}).stage_name).filter(Boolean);
        return gone.length ? `次のメンバーのユニット所属を解除します。\n${gone.join('、')}\n\nよろしいですか？` : null;
      },
      async afterSave(id, root) {
        const sel = [...root.querySelectorAll('.mchk:checked')].map((x) => x.value);
        const r = await C.rpc('save_unit_members', { p_unit: id, p_members: sel });
        if (r.error) throw r.error;
      }
    },

    projects: {
      title: '選抜・企画', table: 'projects', sort: pdateDesc('event_date'),
      label: (r) => r.title,
      sub: (r) => [r.kind, HK.fmtDate(r.event_date, r.event_date_prec)].filter(Boolean).join(' ／ ') + (r.published === false ? '（非掲載）' : ''),
      confirmDelete: (r) => `「${r.title}」を削除します。\n選抜メンバーの記録も一緒に消えます。よろしいですか？`,
      fields: [
        { k: 'title', l: 'タイトル', t: 'text', req: true },
        { k: 'kind', l: '種類', t: 'select', req: true, opts: ['楽曲', '企画', 'その他'] },
        { k: 'event_date', l: '実施日', t: 'pdate', help: '年だけ・年月だけでも登録できます' },
        { k: 'description', l: '説明', t: 'textarea' },
        { k: 'show_in_history', l: '年表（HISTORY）', t: 'bool', text: '重要な出来事として年表に載せる（実施日が必要）' },
        { k: 'published', l: '閲覧画面への掲載', t: 'bool', text: '閲覧画面に掲載する' }
      ],
      extra: (rec) => {
        const cats = DB.project_categories.filter((c) => c.project_id === rec.id).sort(HK.byOrder).map((c) => ({
          name: c.name,
          members: new Set(DB.project_participations.filter((x) => x.category_id === c.id).map((x) => x.member_id))
        }));
        ctx.cats = cats;
        return `<h2>カテゴリーと参加メンバー</h2><p class="help">カテゴリー（センター・福神など）ごとにメンバーを選びます。同じメンバーを複数のカテゴリーに入れられます。</p>
          <div class="presets">${['センター', '福神', '選抜', 'アンダー'].map((n) => `<button type="button" class="btn sm" data-preset="${n}">＋${n}</button>`).join('')}
          <button type="button" class="btn sm" data-preset="">＋その他</button></div><div id="catbox"></div>`;
      },
      bind(root) {
        const box = root.querySelector('#catbox');
        const draw = () => {
          box.innerHTML = ctx.cats.map((c, i) => `<div class="cat" data-i="${i}">
            <div class="head"><input class="catname" value="${esc(c.name)}" placeholder="カテゴリー名"><button type="button" class="btn sm danger catdel">削除</button></div>
            <details><summary>メンバーを選ぶ（<span class="cnt">${c.members.size}</span>人選択中）</summary>
              <input class="filter" data-filter="#cl${i}" placeholder="名前で絞り込み"><div class="mlist" id="cl${i}">${memberChecks(c.members, 'pchk')}</div></details></div>`).join('')
            || '<p class="muted">カテゴリーがまだありません。上のボタンで追加してください。</p>';
        };
        draw();
        root.querySelectorAll('[data-preset]').forEach((b) => { b.onclick = () => { ctx.cats.push({ name: b.dataset.preset, members: new Set() }); draw(); }; });
        box.addEventListener('input', (e) => {
          const i = +e.target.closest('.cat').dataset.i;
          if (e.target.classList.contains('catname')) ctx.cats[i].name = e.target.value;
        });
        box.addEventListener('change', (e) => {
          if (!e.target.classList.contains('pchk')) return;
          const cat = e.target.closest('.cat'); const c = ctx.cats[+cat.dataset.i];
          if (e.target.checked) c.members.add(e.target.value); else c.members.delete(e.target.value);
          cat.querySelector('.cnt').textContent = c.members.size;
        });
        box.addEventListener('click', (e) => {
          if (!e.target.classList.contains('catdel')) return;
          const i = +e.target.closest('.cat').dataset.i;
          if (confirm('このカテゴリーと、選択したメンバーの記録を削除します（保存したときに反映）。よろしいですか？')) { ctx.cats.splice(i, 1); draw(); }
        });
      },
      validate(v, root, errs) {
        if (v.show_in_history && !v.event_date) errs.push('年表に載せるには、実施日（年だけでも可）を入力してください');
      },
      confirmSave(id) {
        if (!id) return null;
        const now = new Map();
        ctx.cats.forEach((c) => { const n = c.name.trim(); if (n) now.set(n, new Set([...(now.get(n) || []), ...c.members])); });
        const lines = [];
        DB.project_categories.filter((c) => c.project_id === id).forEach((c) => {
          if (!now.has(c.name)) return; /* カテゴリーごとの削除は、削除ボタンで確認済み */
          DB.project_participations.filter((x) => x.category_id === c.id && !now.get(c.name).has(x.member_id)).forEach((x) => {
            const m = DB.members.find((mm) => mm.id === x.member_id);
            if (m) lines.push(`${c.name}：${m.stage_name}`);
          });
        });
        return lines.length ? `次の参加メンバーを解除します。\n${lines.join('\n')}\n\nよろしいですか？` : null;
      },
      async afterSave(id) {
        /* データベース側の1つの処理でまとめて入れ替える。途中で失敗した場合は全部元に戻る（重複・中途半端にならない） */
        const cats = ctx.cats.filter((c) => c.name.trim()).map((c) => ({ name: c.name.trim(), members: [...c.members] }));
        const r = await C.rpc('save_project_cats', { p_project: id, p_cats: cats });
        if (r.error) throw r.error;
      }
    },

    news: {
      title: 'NEWS', table: 'news', sort: dateDesc('posted_at'),
      label: (r) => r.title, sub: (r) => HK.fmtDate(r.posted_at, 'ymd') + (r.published === false ? '（非掲載）' : ''), thumb: (r) => r.thumbnail,
      confirmDelete: (r) => `「${r.title}」を削除します。よろしいですか？`,
      fields: [
        { k: 'title', l: 'タイトル', t: 'text', req: true },
        { k: 'body', l: '本文', t: 'textarea' },
        { k: 'thumbnail', l: 'サムネイル', t: 'image' },
        { k: 'posted_at', l: '投稿日', t: 'bdate', def: 'today' },
        { k: 'sort_order', l: '表示順', t: 'number', help: '同じ日付の記事の並び順（小さいほど先）' },
        { k: 'published', l: '閲覧画面への掲載', t: 'bool', text: '閲覧画面に掲載する' }
      ]
    },

    schedules: {
      title: 'SCHEDULE', table: 'schedules', sort: dateDesc('starts_at'),
      label: (r) => r.title, sub: (r) => HK.fmtDateTime(r.starts_at) + (r.published === false ? '（非掲載）' : ''),
      confirmDelete: (r) => `「${r.title}」を削除します。よろしいですか？`,
      fields: [
        { k: 'title', l: 'イベント名', t: 'text', req: true },
        { k: 'starts_at', l: '日時', t: 'dtl', help: '日本時間で入力' },
        { k: 'place', l: '場所', t: 'text' },
        { k: 'body', l: '内容', t: 'textarea' },
        { k: 'url', l: '関連URL', t: 'text', help: 'https:// から始まるアドレス' },
        { k: 'published', l: '閲覧画面への掲載', t: 'bool', text: '閲覧画面に掲載する' }
      ]
    },

    blogs: {
      title: 'BLOG', table: 'blogs', sort: dateDesc('posted_at'),
      label: (r) => r.title, sub: (r) => [HK.fmtDate(r.posted_at, 'ymd'), r.author].filter(Boolean).join(' ／ ') + (r.published === false ? '（非掲載）' : ''), thumb: (r) => r.photo,
      confirmDelete: (r) => `「${r.title}」を削除します。よろしいですか？`,
      fields: [
        { k: 'title', l: 'タイトル', t: 'text', req: true },
        { k: 'author', l: '投稿者', t: 'text' },
        { k: 'body', l: '本文', t: 'textarea' },
        { k: 'photo', l: '写真', t: 'image' },
        { k: 'posted_at', l: '投稿日', t: 'bdate', def: 'today' },
        { k: 'published', l: '閲覧画面への掲載', t: 'bool', text: '閲覧画面に掲載する' }
      ]
    },

    discography: {
      title: 'DISCOGRAPHY', table: 'discography', sort: pdateDesc('release_date'),
      label: (r) => r.title, sub: (r) => [r.kind, HK.fmtDate(r.release_date, r.release_date_prec)].filter(Boolean).join(' ／ ') + (r.published === false ? '（非掲載）' : ''), thumb: (r) => r.cover,
      confirmDelete: (r) => `「${r.title}」を削除します。よろしいですか？`,
      fields: [
        { k: 'title', l: '作品名', t: 'text', req: true },
        { k: 'kind', l: '種類', t: 'select', req: true, opts: ['シングル', 'アルバム', 'EP', '配信', 'その他'] },
        { k: 'release_date', l: '発売日', t: 'pdate', help: '年表に自動で載ります' },
        { k: 'cover', l: 'ジャケット写真', t: 'image' },
        { k: 'tracks', l: '収録曲', t: 'textarea', help: '1行に1曲ずつ入力' },
        { k: 'description', l: '説明', t: 'textarea' },
        { k: 'published', l: '閲覧画面への掲載', t: 'bool', text: '閲覧画面に掲載する' }
      ]
    },

    history_events: {
      title: '年表イベント', table: 'history_events', back: 'history', sort: pdateDesc('event_date'),
      label: (r) => r.title, sub: () => '',
      confirmDelete: (r) => `年表イベント「${r.title}」を削除します。よろしいですか？`,
      fields: [
        { k: 'title', l: 'タイトル', t: 'text', req: true },
        { k: 'event_date', l: '日付', t: 'pdate', req: true, help: '年だけ・年月だけでも登録できます。入力していない月や日は補われません' },
        { k: 'description', l: '説明', t: 'textarea' },
        { k: 'photo', l: '写真', t: 'image' },
        { k: 'category_id', l: 'イベントカテゴリー', t: 'hcat', help: '登録済みのカテゴリーから選びます。増やす・名前を変えるのは「年表カテゴリー管理」で行います' },
        { k: 'published', l: '表示設定', t: 'bool', text: '年表に表示する' }
      ],
      defaults: () => ({ event_date_prec: 'ymd' })
    },

    history_categories: {
      title: '年表カテゴリー', table: 'history_categories', arrows: true, sort: HK.byOrder,
      label: (r) => r.name,
      sub: (r) => `年表イベント ${DB.history_events.filter((h) => h.category_id === r.id).length}件`,
      confirmDelete: (r) => `カテゴリー「${r.name}」を削除します。\nこのカテゴリーの年表イベント（${DB.history_events.filter((h) => h.category_id === r.id).length}件）は削除されず、「未分類」になります。\n\nよろしいですか？`,
      fields: [{ k: 'name', l: 'カテゴリー名', t: 'text', req: true, help: '同じ名前は登録できません（全角・半角、英字の大文字・小文字、余分な空白は同じものとして扱います）' }],
      validate(v, root, errs, cur) {
        if (!v.name) return;
        v.name = normCat(v.name);
        const key = v.name.toLowerCase();
        if (DB.history_categories.some((c) => c.id !== cur && normCat(c.name).toLowerCase() === key)) errs.push(`「${v.name}」はすでに登録されています`);
        if (!cur) v.sort_order = DB.history_categories.reduce((m, c) => Math.max(m, c.sort_order || 0), 0) + 10;
      }
    },

    settings: {
      title: 'サイト設定',
      fields: [
        { k: 'site_name', l: 'サイト名', t: 'text' },
        { k: 'office_name', l: '事務所名', t: 'text' },
        { k: 'tagline', l: 'キャッチコピー', t: 'text', help: 'トップページの画像の上に表示' },
        { k: 'hero_image', l: 'トップのメイン画像', t: 'image' },
        { k: 'profile_text', l: '事務所紹介（PROFILE）', t: 'textarea' },
        { k: 'founded_date', l: '事務所設立日', t: 'pdate', help: '年表に自動で載ります。年だけでも可' },
        { k: 'hkp_date', l: 'HK PROJECT結成日', t: 'pdate' },
        { k: 'hks_date', l: 'HK STARS結成日', t: 'pdate' }
      ]
    }
  };
  
  function memberChecks(sel, cls) {
    return DB.members.slice().sort(HK.byOrder).map((m) => `<label class="chk" data-name="${esc((m.stage_name + ' ' + (m.reading || '')).toLowerCase())}">
      <input type="checkbox" class="${cls}" value="${m.id}"${sel.has(m.id) ? ' checked' : ''}><span>${esc(m.stage_name)}</span><small class="muted">${esc(HK.groupLabel(DB, m))}</small></label>`).join('')
      || '<p class="muted">先にメンバーを登録してください。</p>';
  }

  /* ---------- 画像 ---------- */
  function resizeImage(file, max) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file);
      const im = new Image();
      im.onload = () => {
        const s = Math.min(1, max / Math.max(im.width, im.height));
        const w = Math.round(im.width * s), h = Math.round(im.height * s);
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(im, 0, 0, w, h);
        URL.revokeObjectURL(url);
        cv.toBlob((b) => (b ? res(b) : rej(new Error('画像を変換できませんでした'))), 'image/jpeg', 0.85);
      };
      im.onerror = () => rej(new Error('画像を読み込めませんでした'));
      im.src = url;
    });
  }
  async function uploadImage(file) {
    const blob = await resizeImage(file, 1600);
    const name = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;
    const r = await C.storage.from('images').upload(name, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
    if (r.error) throw r.error;
    return C.storage.from('images').getPublicUrl(name).data.publicUrl;
  }

  /* ---------- フォーム生成 ---------- */
  function fieldHtml(f, rec) {
    const v = rec[f.k];
    const help = f.help ? `<div class="help">${esc(f.help)}</div>` : '';
    const lab = `<span class="lb">${esc(f.l || '')}${f.req ? '<em>必須</em>' : ''}</span>`;
    switch (f.t) {
      case 'text': {
        const dl = f.list ? `<datalist id="dl_${f.k}">${f.list().map((o) => `<option value="${esc(o)}">`).join('')}</datalist>` : '';
        return `<label class="fld">${lab}<input type="text" data-k="${f.k}" value="${esc(v)}"${f.list ? ` list="dl_${f.k}"` : ''}>${dl}${help}</label>`;
      }
      case 'textarea': return `<label class="fld">${lab}<textarea data-k="${f.k}">${esc(v)}</textarea>${help}</label>`;
      case 'number': return `<label class="fld">${lab}<input type="number" step="any" inputmode="decimal" data-k="${f.k}" value="${v == null ? '' : esc(v)}">${help}</label>`;
      case 'bdate': return `<label class="fld">${lab}<input type="date" data-k="${f.k}" value="${esc(v || (f.def === 'today' && !rec.id ? HK.todayJST() : ''))}">${help}</label>`;
      case 'dtl': return `<label class="fld">${lab}<input type="datetime-local" data-k="${f.k}" value="${esc(HK.toLocalInput(v))}">${help}</label>`;
      case 'lines': return `<label class="fld">${lab}<textarea data-k="${f.k}">${esc((v || []).join('\n'))}</textarea>${help}</label>`;
      case 'select': {
        const opts = f.opts.map((o) => (Array.isArray(o) ? o : [o, o]));
        const cur = v == null ? (f.req ? opts[0][0] : '') : v;
        return `<label class="fld">${lab}<select data-k="${f.k}">${opts.map((o) => `<option value="${esc(o[0])}"${o[0] === cur ? ' selected' : ''}>${esc(o[1])}</option>`).join('')}</select>${help}</label>`;
      }
      case 'bool': {
        const on = v == null ? true : !!v;
        return `<div class="fld">${lab}<label class="chk"><input type="checkbox" data-k="${f.k}"${on ? ' checked' : ''}><span>${esc(f.text || '')}</span></label>${help}</div>`;
      }
      case 'pdate': {
        const p = HK.parseDate(v); const prec = rec[f.k + '_prec'];
        const y = p ? p.y : '', m = p && prec !== 'y' ? p.m : '', d = p && (prec === 'ymd' || !prec) ? p.d : '';
        return `<div class="fld">${lab}<div class="pd" data-k="${f.k}">
          <input class="y" type="number" inputmode="numeric" placeholder="年" value="${y}">年
          <input class="m" type="number" inputmode="numeric" placeholder="月" min="1" max="12" value="${m}">月
          <input class="d" type="number" inputmode="numeric" placeholder="日" min="1" max="31" value="${d}">日</div>${help}</div>`;
      }
      case 'image':
        return `<div class="fld">${lab}<div class="imgbox" data-k="${f.k}" data-url="${esc(v || '')}">
          ${v ? `<img src="${esc(v)}" alt="">` : ''}<input type="file" accept="image/*">
          <button type="button" class="btn sm rm" style="${v ? '' : 'display:none'}">画像を外す</button><span class="st"></span></div>${help}</div>`;
      case 'gen': {
        const gens = DB.generations.slice().sort(HK.byOrder);
        return `<div class="fld" id="genwrap"><label>${lab}<select data-k="${f.k}"><option value="">選択してください</option>
          ${gens.map((g) => `<option value="${g.id}"${g.id === v ? ' selected' : ''}>${esc(g.group_name)} ${esc(g.name)}</option>`).join('')}</select></label>${help}</div>`;
      }
      case 'hcat': {
        const cs = DB.history_categories.slice().sort(HK.byOrder);
        return `<label class="fld">${lab}<select data-k="${f.k}"><option value="">未分類</option>
          ${cs.map((c) => `<option value="${c.id}"${c.id === v ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select>${help}
          <a href="#/history_categories/new" style="color:var(--accent);font-size:13px">＋ カテゴリーを追加する</a></label>`;
      }
      case 'tags': {
        const cur = new Set(DB.member_personality_tags.filter((x) => x.member_id === rec.id).map((x) => x.tag_id));
        return `<div class="fld"><span class="lb">性格タグ</span>
          ${DB.personality_tags.slice().sort((a, b) => a.name.localeCompare(b.name, 'ja')).map((t) => `<label class="chk"><input type="checkbox" class="tagchk" value="${t.id}"${cur.has(t.id) ? ' checked' : ''}><span>${esc(t.name)}</span></label>`).join('')}
          <input type="text" id="newtags" placeholder="新しいタグを追加（複数は「、」で区切る）" style="margin-top:6px;width:100%;padding:11px;border:1px solid #d9ccc5;border-radius:8px;font-size:16px">
          <div class="help">タグの名前変更・削除は <a href="#/personality_tags" style="color:var(--accent)">性格タグ管理</a> から</div></div>`;
      }
      default: return '';
    }
  }

  function readPDate(el, label) {
    const y = el.querySelector('.y').value.trim(), m = el.querySelector('.m').value.trim(), d = el.querySelector('.d').value.trim();
    if (!y) { if (m || d) return { err: label + '：年を入力してください' }; return { date: null, prec: null }; }
    const Y = +y, M = +m, D = +d;
    if (!(Y >= 1 && Y <= 9999)) return { err: label + '：年が正しくありません' };
    if (!m) { if (d) return { err: label + '：日を入れるには月も入力してください' }; return { date: `${HK.pad(Y, 4)}-01-01`, prec: 'y' }; }
    if (!(M >= 1 && M <= 12)) return { err: label + '：月が正しくありません' };
    if (!d) return { date: `${HK.pad(Y, 4)}-${HK.pad(M)}-01`, prec: 'ym' };
    const t = new Date(Date.UTC(Y, M - 1, D));
    if (t.getUTCMonth() !== M - 1 || t.getUTCDate() !== D) return { err: label + '：存在しない日付です' };
    return { date: `${HK.pad(Y, 4)}-${HK.pad(M)}-${HK.pad(D)}`, prec: 'ymd' };
  }

  function collect(root, fields) {
    const out = {}; const errs = [];
    fields.forEach((f) => {
      if (f.t === 'tags') return;
      const el = root.querySelector(`[data-k="${f.k}"]`);
      if (!el) return;
      switch (f.t) {
        case 'pdate': {
          const r = readPDate(el, f.l);
          if (r.err) errs.push(r.err);
          if (f.req && !r.date && !r.err) errs.push(f.l + 'を入力してください');
          out[f.k] = r.date || null; out[f.k + '_prec'] = r.prec || null; break;
        }
        case 'bool': out[f.k] = el.checked; break;
        case 'number': out[f.k] = el.value === '' ? null : Number(el.value); break;
        case 'lines': out[f.k] = el.value.split('\n').map((s) => s.trim()).filter(Boolean); break;
        case 'dtl': out[f.k] = HK.fromLocalInput(el.value); break;
        case 'image': out[f.k] = el.dataset.url || null; break;
        default: {
          const val = el.value.trim();
          if (f.req && !val) errs.push(f.l + 'を入力してください');
          out[f.k] = val === '' ? null : val;
        }
      }
    });
    return { vals: out, errs };
  }

  function bindCommon(root) {
    root.querySelectorAll('.imgbox').forEach((box) => {
      const file = box.querySelector('input[type=file]'), st = box.querySelector('.st'), rm = box.querySelector('.rm');
      const show = (url) => {
        box.dataset.url = url || '';
        let im = box.querySelector('img');
        if (url) { if (!im) { im = document.createElement('img'); box.prepend(im); } im.src = url; rm.style.display = ''; }
        else { if (im) im.remove(); rm.style.display = 'none'; }
      };
      file.onchange = async () => {
        if (!file.files[0]) return;
        st.textContent = 'アップロード中…';
        try { show(await uploadImage(file.files[0])); st.textContent = '完了（保存ボタンで確定）'; }
        catch (e) { st.textContent = ''; toast('画像のアップロードに失敗：' + e.message, true); }
        file.value = '';
      };
      rm.onclick = () => show('');
    });
    root.oninput = (e) => {
      const inp = e.target;
      if (!inp.classList || !inp.classList.contains('filter') || !inp.dataset.filter) return;
      const q = inp.value.trim().toLowerCase();
      root.querySelectorAll(inp.dataset.filter + ' .chk').forEach((l) => { l.style.display = !q || l.dataset.name.includes(q) ? '' : 'none'; });
    };
  }

  /* ---------- 画面 ---------- */
  function toast(msg, err) {
    const t = document.createElement('div');
    t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), err ? 4500 : 2200);
  }
  const friendly = (e) => {
    const m = (e && e.message) || String(e);
    if (e && e.code === '23503') return 'この項目には関連するデータがあるため、削除できません。先に関連データを外してください。';
    if (e && e.code === '23505') return '同じ名前がすでに登録されています。';
    return m;
  };
  const reload = async () => { DB = await HK.loadAll(); };

  function renderList(name, q) {
    const ent = E[name];
    const items = DB[ent.table].slice().sort(ent.sort);
    const shown = q ? items.filter((r) => (ent.label(r) + ' ' + (r.reading || '')).toLowerCase().includes(q.toLowerCase())) : items;
    const arrows = ent.arrows && !q;
    app.innerHTML = `<div class="bar"><h1>${esc(ent.title)}管理</h1><a class="btn primary" href="#/${name}/new">＋ 追加</a></div>
      ${ent.back ? `<p><a href="#/${ent.back}" class="muted">← 戻る</a></p>` : ''}
      ${name === 'members' ? '<p><a class="btn sm" href="#/personality_tags">性格タグを管理</a></p>' : ''}
      ${ent.search ? `<input class="filter" id="q" placeholder="名前で検索" value="${esc(q || '')}" style="margin-bottom:12px">` : ''}
      ${shown.length ? shown.map((r, i) => `<div class="row">
        ${ent.thumb ? `<div class="th">${ent.thumb(r) ? `<img src="${esc(ent.thumb(r))}" alt="">` : ''}</div>` : ''}
        <a class="grow" href="#/${name}/edit/${r.id}"><div class="nm">${esc(ent.label(r))}</div><small>${esc(ent.sub(r))}</small></a>
        <div class="ops">${arrows ? `<button class="btn sm up" data-id="${r.id}" ${i === 0 ? 'disabled' : ''}>↑</button><button class="btn sm dn" data-id="${r.id}" ${i === shown.length - 1 ? 'disabled' : ''}>↓</button>` : ''}
        <a class="btn sm" href="#/${name}/edit/${r.id}">編集</a></div></div>`).join('')
        : '<p class="muted">まだ登録がありません。「＋ 追加」から登録してください。</p>'}`;
    const qi = app.querySelector('#q');
    if (qi) qi.oninput = () => { const v = qi.value; renderList(name, v); const n = app.querySelector('#q'); n.focus(); n.setSelectionRange(v.length, v.length); };
    app.querySelectorAll('.up,.dn').forEach((b) => {
      b.onclick = async () => {
        const dir = b.classList.contains('up') ? -1 : 1;
        const list = DB[ent.table].slice().sort(ent.sort);
        const i = list.findIndex((r) => r.id === b.dataset.id), j = i + dir;
        if (j < 0 || j >= list.length) return;
        [list[i], list[j]] = [list[j], list[i]];
        try {
          const rs = await Promise.all(list.map((r, idx) => C.from(ent.table).update({ sort_order: (idx + 1) * 10 }).eq('id', r.id)));
          const bad = rs.find((r) => r.error); if (bad) throw bad.error;
          await reload(); renderList(name, q);
        } catch (e) { toast(friendly(e), true); }
      };
    });
  }

  function renderForm(name, id) {
    const ent = E[name];
    ctx = {};
    const rec = id ? (DB[ent.table].find((r) => r.id === id) || null) : Object.assign({}, ent.defaults ? ent.defaults() : {});
    if (!rec) { app.innerHTML = '<p>見つかりませんでした。</p><a class="btn" href="#/' + name + '">一覧へ</a>'; return; }
    const backTo = ent.back || name;
    app.innerHTML = `<h1>${esc(ent.title)}を${id ? '編集' : '追加'}</h1>
      <div class="card" id="form">${ent.fields.map((f) => fieldHtml(f, rec)).join('')}</div>
      ${ent.extra ? `<div class="card">${ent.extra(rec)}</div>` : ''}
      <div class="sticky"><a class="btn" href="#/${backTo}">戻る</a>${id ? '<button class="btn danger" id="del">削除</button>' : ''}<button class="btn primary" id="save">保存</button></div>`;
    bindCommon(app);
    if (ent.bind) ent.bind(app, rec);
    let cur = id; /* 新規作成の途中で失敗しても、やり直しで二重に作られないよう記録 */
    app.querySelector('#save').onclick = async (ev) => {
      const btn = ev.target;
      const { vals, errs } = collect(app.querySelector('#form'), ent.fields);
      if (ent.validate) ent.validate(vals, app, errs, cur);
      if (errs.length) { toast(errs[0], true); return; }
      if (ent.confirmSave) { const msg = ent.confirmSave(cur, app); if (msg && !confirm(msg)) return; }
      btn.disabled = true; btn.textContent = '保存中…';
      try {
        let rid = cur;
        if (cur) { const r = await C.from(ent.table).update(vals).eq('id', cur); if (r.error) throw r.error; }
        else { const r = await C.from(ent.table).insert(vals).select().single(); if (r.error) throw r.error; rid = r.data.id; cur = rid; }
        if (ent.afterSave) await ent.afterSave(rid, app);
        await reload();
        toast('保存しました');
        location.hash = '#/' + backTo;
      } catch (e) { toast('保存できませんでした（元の記録は変わっていません）：' + friendly(e), true); btn.disabled = false; btn.textContent = '保存'; }
    };
    const del = app.querySelector('#del');
    if (del) del.onclick = async () => {
      if (!confirm(ent.confirmDelete(rec))) return;
      try {
        const r = await C.from(ent.table).delete().eq('id', id); if (r.error) throw r.error;
        await reload(); toast('削除しました'); location.hash = '#/' + backTo;
      } catch (e) {
        toast(e && e.code === '23503' && name === 'generations'
          ? 'この期生には所属メンバーがいるため削除できません。先にメンバーの期生を変更してください。' : '削除できませんでした：' + friendly(e), true);
      }
    };
  }

  function renderSettings() {
    const ent = E.settings; const rec = DB.settings || {};
    app.innerHTML = `<h1>サイト設定</h1><div class="card" id="form">${ent.fields.map((f) => fieldHtml(f, rec)).join('')}</div>
      <div class="sticky"><button class="btn primary" id="save">保存</button></div>
      <h2>バックアップ</h2><div class="card"><p class="help">全データをファイルとして保存します。大きな変更の前や、ときどき実行してください。【注意】画像ファイルそのものは含まれません。画像のアドレス（場所）だけが記録されます。画像はSupabaseの保存場所に残ります。</p>
      <button class="btn" id="bk">バックアップをダウンロード</button></div>`;
    bindCommon(app);
    app.querySelector('#bk').onclick = backup;
    app.querySelector('#save').onclick = async (ev) => {
      const { vals, errs } = collect(app.querySelector('#form'), ent.fields);
      if (errs.length) { toast(errs[0], true); return; }
      ev.target.disabled = true;
      try {
        const r = await C.from('site_settings').upsert(Object.assign({ id: 1 }, vals)); if (r.error) throw r.error;
        await reload(); toast('保存しました');
      } catch (e) { toast('保存できませんでした：' + friendly(e), true); }
      ev.target.disabled = false;
    };
  }

  async function backup() {
    try {
      const data = await HK.loadAll(); delete data.settings; /* settings は site_settings と同じ内容の作業用コピー。site_settings は含めて保存する */
      const blob = new Blob([JSON.stringify({ exported_at: new Date().toISOString(), tables: data }, null, 1)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = `hk-project-backup-${HK.todayJST()}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      toast('バックアップを作成しました');
    } catch (e) { toast('バックアップに失敗：' + friendly(e), true); }
  }

  function renderHistory() {
    const { events, missing } = HK.buildHistory(DB, { all: true });
    const list = events.slice().reverse();
    app.innerHTML = `<div class="bar"><h1>HISTORY管理</h1><a class="btn primary" href="#/history_events/new">＋ 手動で追加</a></div>
      <p><a class="btn sm" href="#/history_categories">年表カテゴリーを管理</a></p>
      <p class="help">年表は「自動」と「手動」を合わせて表示されます。「自動」は元データ（期生・ユニット・作品など）から作られるため、日付やタイトルを変えるには元データを編集してください。</p>
      ${missing.length ? `<div class="warn"><b>日付が未入力のため、年表に出ていない項目</b><br>${missing.map((m) => `<a href="${m.edit}" style="color:var(--accent)">${esc(m.title)}（${esc(m.src)}）</a>`).join('<br>')}</div>` : ''}
      ${list.length ? list.map((e) => `<div class="tl-row"><div class="d">${esc(HK.fmtDate(e.date, e.prec))}</div>
        <div class="grow" style="flex:1;min-width:0"><div class="nm" style="font-weight:600">${esc(e.title)}${e.kind === 'auto' ? '<span class="badge">自動</span>' : '<span class="badge">手動</span>'}${e.hidden ? '<span class="badge off">非掲載</span>' : ''}</div>
        <small class="muted">${e.kind === 'auto' ? '元データ：' + esc(e.src) : esc(e.category || '未分類')}</small></div>
        <a class="btn sm" href="${e.edit}">${e.kind === 'auto' ? '元データを編集' : '編集'}</a></div>`).join('')
        : '<p class="muted">年表に載る項目がまだありません。期生のデビュー日・ユニットの結成日などを登録すると自動で載ります。</p>'}`;
  }

  function renderDashboard() {
    const cnt = (t) => DB[t].length;
    const items = [['members', 'メンバー'], ['generations', '期生'], ['units', 'ユニット'], ['projects', '選抜・企画'], ['news', 'NEWS'], ['schedules', 'SCHEDULE'], ['blogs', 'BLOG'], ['discography', 'DISCOGRAPHY']];
    app.innerHTML = `<h1>ダッシュボード</h1>
      <div class="stats">${items.map(([t, l]) => `<a href="#/${t}"><b>${cnt(t)}</b>${l}</a>`).join('')}</div>
      <h2>よく使う操作</h2>
      <div class="card"><a class="btn primary" href="#/members/new" style="margin:0 6px 8px 0">＋ メンバーを追加</a>
        <a class="btn" href="#/units/new" style="margin:0 6px 8px 0">＋ ユニットを追加</a>
        <a class="btn" href="#/news/new" style="margin:0 6px 8px 0">＋ NEWSを追加</a></div>
      <h2>バックアップ</h2><div class="card"><p class="help">【注意】画像ファイルそのものは含まれません。画像のアドレス（場所）だけが記録されます。</p><button class="btn" id="bk">バックアップをダウンロード</button></div>
      <p><a class="muted" href="./">公開サイトを見る</a></p>`;
    app.querySelector('#bk').onclick = backup;
  }

  async function route() {
    drawer.classList.remove('open');
    const parts = (location.hash || '#/dashboard').replace(/^#\/?/, '').split('/');
    const name = parts[0] || 'dashboard';
    drawer.innerHTML = MENU.map(([k, l]) => `<a href="#/${k}" class="${k === name || (k === 'history' && name === 'history_events') || (k === 'members' && name === 'personality_tags') ? 'on' : ''}">${l}</a>`).join('');
    if (!C) {
      if (!HK.client()) { HK.setupScreen(app, () => { C = HK.client(); route(); }); return; }
      C = HK.client();
    }
    try {
      if (!DB) { app.innerHTML = '<p>読み込み中…</p>'; await reload(); }
      window.scrollTo(0, 0);
      if (name === 'dashboard') renderDashboard();
      else if (name === 'settings') renderSettings();
      else if (name === 'history') renderHistory();
      else if (E[name]) {
        if (parts[1] === 'new') renderForm(name, null);
        else if (parts[1] === 'edit' && parts[2]) renderForm(name, parts[2]);
        else renderList(name);
      } else renderDashboard();
    } catch (e) {
      app.innerHTML = `<div class="err">データを読み込めませんでした。<br><small>${esc(e.message)}</small><br>
        <small>Supabaseで schema.sql を実行したか、接続情報が正しいかを確認してください。</small></div>
        <button class="btn" id="resetCfg">接続情報を入力し直す</button>`;
      app.querySelector('#resetCfg').onclick = () => { localStorage.removeItem('hk_url'); localStorage.removeItem('hk_key'); HK._c = null; C = null; DB = null; route(); };
    }
  }
  document.getElementById('menuBtn').onclick = () => drawer.classList.toggle('open');
  window.addEventListener('hashchange', route);
  route();
})();
