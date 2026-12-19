// 교사 화면. 모든 글은 textContent 로 넣는다. PIN 은 이 페이지 메모리에만 두고 저장하지 않는다.
(() => {
  const $ = (id) => document.getElementById(id);
  const NAVY = '#1F3A5F';
  const BLUE = '#2F6DB5';
  const ORANGE = '#D9822B';
  let pin = '';
  let meta = null;
  let tab = 'progress';
  let students = [];
  let selected = '';
  let filter = 'all';
  let metricKey = 'skip.office';
  let timer = null;
  let lastSummary = null;

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  async function api(method, url) {
    const res = await fetch(url, { method, headers: { 'x-teacher-pin': pin } });
    if (res.status === 401) throw new Error('auth');
    if (!res.ok) throw new Error('fail');
    return res.json();
  }

  const pct = (v) => `${Math.round(v)}%`;
  const total = () => Object.keys(meta.personas).length;

  function status(s) {
    if (s.star) return { key: 'check', label: '확인 필요', cls: 'st check', why: s.reasons.join(', ') };
    if (s.saved >= total()) return { key: 'done', label: '완료', cls: 'st done', why: '' };
    return { key: 'doing', label: '진행 중', cls: 'st', why: '' };
  }

  function statusTag(s) {
    const st = status(s);
    const wrap = el('span');
    wrap.appendChild(el('span', st.cls, st.label));
    if (st.why) wrap.appendChild(el('span', 'st-why', st.why));
    return wrap;
  }

  /* ---------- 진행 현황 ---------- */
  function renderProgress() {
    const box = $('tab-progress');
    if (!students.length) {
      box.replaceChildren(el('p', 'empty', '아직 탐방을 시작한 학생이 없습니다.'));
      return;
    }
    const FILTERS = [['all', '전체'], ['check', '확인 필요'], ['doing', '진행 중'], ['done', '완료']];
    const shown = students.filter((s) => filter === 'all' || status(s).key === filter);
    const bar = el('div', 'toolbar');
    FILTERS.forEach(([k, label]) => {
      const n = k === 'all' ? students.length : students.filter((s) => status(s).key === k).length;
      const b = el('button', k === filter ? 'on' : '', `${label} ${n}`);
      b.type = 'button';
      b.addEventListener('click', () => {
        filter = k;
        renderProgress();
      });
      bar.appendChild(b);
    });
    bar.appendChild(el('span', 'count', `학생 ${shown.length}명 표시 (전체 ${students.length}명)`));

    const t = el('table', 'grid');
    const hr = el('tr');
    ['반-번호', '만난 인물', '수첩 저장', '안내 횟수', '상태'].forEach((h) => hr.appendChild(el('th', '', h)));
    t.appendChild(el('thead')).appendChild(hr);
    const body = el('tbody');
    shown.forEach((s) => {
      const tr = el('tr');
      [s.id, `${s.met} / ${total()}`, `${s.saved} / ${total()}`, `${s.noticeTotal}회`].forEach((c) => tr.appendChild(el('td', '', c)));
      const td = el('td');
      td.appendChild(statusTag(s));
      tr.appendChild(td);
      body.appendChild(tr);
    });
    t.appendChild(body);
    box.replaceChildren(
      el('p', 'sub', `확인 필요 기준: 수첩 3장 미만이면서 탐방을 시작한 지 ${meta.cfg.staleMinutes}분이 지난 학생, 또는 안내가 모두 합쳐 ${meta.cfg.noticeStar}번 이상인 학생`),
      bar,
      t
    );
    box.firstChild.style.margin = '0 0 16px';
    box.firstChild.style.color = '#5b6775';
  }

  /* ---------- 반 전체 요약 ---------- */
  function kpi(title, value, sub) {
    const c = el('div', 'card kpi');
    c.append(el('span', 'k-title', title), el('b', 'k-val', value), el('span', 'k-sub', sub));
    return c;
  }

  function distLine(label, counts, parts) {
    const sum = parts.reduce((a, p) => a + counts[p.key], 0);
    const line = el('div', 'dist-line');
    const bar = el('div', 'sbar');
    const outside = [];
    parts.forEach((p) => {
      const share = sum ? (counts[p.key] / sum) * 100 : 0;
      if (!counts[p.key]) return;
      // 주황 막대는 흰 글자 대비가 모자라 막대 밖에 쓴다.
      const inside = p.color === BLUE && share >= 12;
      const seg = el('span', '', inside ? pct(share) : '');
      seg.style.background = p.color;
      seg.style.width = `${share}%`;
      bar.appendChild(seg);
      if (!inside) outside.push(`${p.key} ${pct(share)}`);
    });
    line.append(el('span', 'lbl', label), bar, el('span', 'n', `n=${sum}`));
    if (outside.length) line.appendChild(el('p', 'outside', outside.join(' · ')));
    return line;
  }

  const METRICS = () => {
    const list = [{ key: 'skip.office', label: '한서진 · 다른 의견을 넘겼다 비율', get: (c) => c.skip.office }];
    meta.order.forEach((id) => list.push({ key: `check.${id}`, label: `${meta.personas[id].name} · 근거를 더 따져 봐야 한다 비율`, get: (c) => c.check[id] }));
    meta.order.forEach((id) => list.push({ key: `share.${id}`, label: `${meta.personas[id].name} · 가장 설득력 있다고 본 비율`, get: (c) => c.share[id] }));
    list.push({ key: 'match', label: '근거 지문 일치율', get: (c) => c.match });
    return list;
  };

  function renderChart(card, cmp) {
    const list = METRICS();
    if (!list.some((m) => m.key === metricKey)) metricKey = list[0].key;
    const m = list.find((x) => x.key === metricKey);
    card.replaceChildren();
    card.append(el('h3', '', '다른 반과 비교 (반별 비율, 단위 %)'));
    const top = el('div', 'cmp-top');
    const lab = el('label', '', '비교할 지표');
    lab.htmlFor = 'metric-select';
    const sel = el('select');
    sel.id = 'metric-select';
    list.forEach((x) => {
      const o = el('option', '', x.label);
      o.value = x.key;
      sel.appendChild(o);
    });
    sel.value = metricKey;
    sel.addEventListener('change', () => {
      metricKey = sel.value;
      renderChart(card, cmp);
    });
    top.append(lab, sel);
    if (cmp.example) top.appendChild(el('span', 'chip', '예시 데이터'));
    card.appendChild(top);

    const classes = [{ ...cmp.ours, ours: true }, ...cmp.others].sort((a, b) => a.label.localeCompare(b.label, 'ko'));
    const others = classes.filter((c) => !c.ours).map((c) => m.get(c)).filter((v) => v !== null && v !== undefined);
    const avg = others.length ? others.reduce((a, b) => a + b, 0) / others.length : null;

    const chart = el('div', 'chart');
    const y = el('div', 'yaxis');
    y.appendChild(el('span', 'unit', '%'));
    [0, 50, 100].forEach((v) => {
      const t = el('span', '', String(v));
      t.style.bottom = `${v}%`;
      y.appendChild(t);
    });
    const plot = el('div', 'plot');
    [50, 100].forEach((v) => {
      const g = el('div', 'grid-line');
      g.style.bottom = `${v}%`;
      plot.appendChild(g);
    });
    classes.forEach((c) => {
      const v = m.get(c);
      const col = el('div', c.ours ? 'bar-col ours' : 'bar-col');
      if (v === null || v === undefined) {
        col.appendChild(el('span', 'none', '자료 없음'));
      } else {
        const f = el('div', 'bf');
        f.style.height = `${Math.max(1, v)}%`;
        f.appendChild(el('span', 'bv', pct(v)));
        col.appendChild(f);
      }
      plot.appendChild(col);
    });
    if (avg !== null) {
      const line = el('div', 'avg-line');
      line.style.bottom = `${avg}%`;
      plot.append(line, el('span', 'avg-label', `점선: 다른 반 평균 ${pct(avg)}`));
    }
    const xl = el('div', 'xlabels');
    classes.forEach((c) => xl.appendChild(el('span', c.ours ? 'ours' : '', `${c.label}${c.ours ? ' (우리 반)' : ''} · ${c.n}명`)));
    chart.append(y, plot, xl);
    card.append(chart, el('p', 'cmp-note', '반 비교는 판단의 분포를 보는 것이며 반의 우열을 뜻하지 않습니다.'));
  }

  function renderSummary(data) {
    lastSummary = data;
    const box = $('tab-summary');
    if (!data.total) {
      box.replaceChildren(el('p', 'empty', '요약할 기록이 아직 없습니다.'));
      return;
    }
    const c = data.cards;
    const matchPct = c.match.total ? (c.match.ok / c.match.total) * 100 : 0;
    const r1 = el('div', 'row c4');
    r1.append(
      kpi('응답 학생', `${c.respondents}명`, '반-번호를 입력하고 탐방을 시작한 학생'),
      kpi('취재 수첩 완성률', `${pct(c.completeRate)} (${c.done}/${c.respondents})`, '세 장을 모두 저장한 학생'),
      kpi('근거 지문 일치율', `${pct(matchPct)} (${c.match.ok}/${c.match.total})`, `나머지 ${c.match.total - c.match.ok}명은 수첩 보기에서 확인하십시오.`),
      kpi('확인 필요 학생', `${c.stars}명`, '진행 현황 탭에서 이유를 볼 수 있습니다.')
    );

    const dist = el('div', 'card');
    dist.appendChild(el('h3', '', '인물별 판단 분포 (응답 학생 기준)'));
    const lg = el('div', 'legend');
    [['인정했다 · 믿을 만하다', BLUE], ['넘겼다 · 더 따져 봐야 한다', ORANGE]].forEach(([t, col]) => {
      const s = el('span', '', t);
      s.style.setProperty('--c', col);
      lg.appendChild(s);
    });
    dist.appendChild(lg);
    meta.order.forEach((id) => {
      const p = data.personas[id];
      const wrap = el('div', 'dist-person');
      wrap.appendChild(el('b', '', `${meta.personas[id].name} (${meta.personas[id].role})`));
      wrap.append(
        distLine('의견을 대하는 방식', p.choice, [{ key: '인정했다', color: BLUE }, { key: '넘겼다', color: ORANGE }]),
        distLine('근거의 신뢰성', p.trust, [{ key: '믿을 만하다', color: BLUE }, { key: '더 따져 봐야 한다', color: ORANGE }])
      );
      dist.appendChild(wrap);
    });

    const pers = el('div', 'card');
    pers.appendChild(el('h3', '', '가장 설득력 있다고 본 글 (인물별 인원, 단위 명)'));
    pers.appendChild(el('p', 'sub', '마지막 칸에 가장 먼저 쓴 인물 기준'));
    const ids = [...meta.order, 'none'].filter((id) => id !== 'none' || data.persuasive.none).sort((a, b) => data.persuasive[b] - data.persuasive[a]);
    const max = Math.max(1, ...ids.map((id) => data.persuasive[id]));
    ids.forEach((id) => {
      const row = el('div', 'hrow');
      row.appendChild(el('span', '', id === 'none' ? '판단 불명' : meta.personas[id].name));
      const track = el('div', 'track');
      const f = el('div', 'fill');
      f.style.width = `${(data.persuasive[id] / max) * 70}%`;
      track.append(f, el('span', 'val', `${data.persuasive[id]}명 (${pct((data.persuasive[id] / data.total) * 100)})`));
      row.appendChild(track);
      pers.appendChild(row);
    });
    const r2 = el('div', 'row c2');
    r2.append(dist, pers);

    const cmpCard = el('div', 'card');
    renderChart(cmpCard, data.compare);

    const tips = el('div', 'card');
    tips.appendChild(el('h3', '', '다음 차시 지도 제안 (다른 반 평균과 10%p 이상 차이)'));
    tips.appendChild(el('p', 'sub', data.suggestionNote));
    if (!data.suggestions.length) tips.appendChild(el('p', 'empty', '다른 반 평균과 10%p 이상 차이 나는 지표가 없습니다.'));
    const ol = el('ol', 'tips');
    data.suggestions.forEach((s) => {
      const li = el('li');
      li.append(el('span', 'tag-diff', `차이 ${s.diff > 0 ? '+' : ''}${s.diff}%p`), el('div', '', s.text));
      ol.appendChild(li);
    });
    tips.appendChild(ol);
    const r3 = el('div', 'row c2b');
    r3.append(cmpCard, tips);

    box.replaceChildren(r1, r2, r3);
  }

  /* ---------- 수첩 보기 ---------- */
  const ROWS = [
    ['① 주장과 가치', '기준 1'],
    ['② 가장 중요한 근거', '기준 2'],
    ['③ 근거가 믿을 만한가', '기준 2'],
    ['④ 다른 의견을 대한 방식', '기준 3'],
  ];

  function renderNotes() {
    const box = $('tab-notes');
    if (!students.length) {
      box.replaceChildren(el('p', 'empty', '볼 수 있는 수첩이 아직 없습니다.'));
      return;
    }
    if (!students.some((s) => s.id === selected)) selected = students[0].id;

    const list = el('div', 'card slist');
    students.forEach((st) => {
      const b = el('button', st.id === selected ? 'on' : '');
      b.type = 'button';
      b.append(el('span', '', st.id), el('span', status(st).cls, status(st).label));
      b.addEventListener('click', () => {
        selected = st.id;
        renderNotes();
      });
      list.appendChild(b);
    });

    const s = students.find((x) => x.id === selected);
    const t = el('table', 'book');
    const hr = el('tr');
    hr.appendChild(el('td'));
    meta.order.forEach((id) => {
      const th = el('th');
      th.scope = 'col';
      th.append(meta.personas[id].name, el('span', 'role', meta.personas[id].role));
      hr.appendChild(th);
    });
    t.appendChild(el('thead')).appendChild(hr);
    const body = el('tbody');
    ROWS.forEach(([label, crit], i) => {
      const tr = el('tr');
      const th = el('th');
      th.scope = 'row';
      th.append(`${label} (${crit})`);
      tr.appendChild(th);
      meta.order.forEach((id) => {
        const n = s.notes[id];
        const td = el('td');
        if (!n) {
          td.appendChild(el('span', 'none', '아직 기록하지 않았습니다'));
        } else if (i === 0) {
          td.textContent = n.value;
        } else if (i === 1) {
          td.append(el('div', 'quote', n.evidence), el('span', n.quoted ? 'mtag ok' : 'mtag warn', n.quoted ? '지문 일치' : '확인 필요'));
        } else {
          const choice = i === 2 ? n.trust : n.choice;
          const good = choice === '믿을 만하다' || choice === '인정했다';
          td.append(el('span', `mtag ${good ? 'ok' : 'warn'}`, choice), el('div', '', i === 2 ? n.trustReason : n.reason));
        }
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });
    t.appendChild(body);

    const memo = (title, text) => {
      const m = el('div', 'memo');
      m.append(el('b', '', title), el('p', text ? '' : 'none', text || '아직 기록하지 않았습니다'));
      if (text) m.lastChild.textContent = text;
      return m;
    };
    const right = el('div');
    const card = el('div', 'card');
    card.appendChild(el('h3', '', `${s.id} 취재 수첩`));
    card.appendChild(t);
    right.append(
      card,
      memo('세 사람 중 누구의 글이 가장 설득력 있었습니까? 이유를 들어 쓰십시오. (기준 3)', s.overall),
      memo('다음 시간 비평문에 쓸 나의 관점을 한 문장으로 쓰십시오.', s.view)
    );
    const split = el('div', 'split');
    split.append(list, right);
    box.replaceChildren(split);
  }

  async function load() {
    const data = await api('GET', '/api/teacher/students');
    students = data.students;
    $('demo-tag').hidden = !data.demo;
    if (tab === 'progress') renderProgress();
    if (tab === 'notes') renderNotes();
    if (tab === 'summary') renderSummary(await api('GET', '/api/teacher/summary'));
  }

  function setTab(name) {
    tab = name;
    document.querySelectorAll('[role=tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
    ['progress', 'summary', 'notes'].forEach((n) => ($(`tab-${n}`).hidden = n !== name));
    load().catch(onError);
  }

  function onError(e) {
    if (e.message === 'auth') return lock('PIN이 올바르지 않습니다.');
    $('msg').textContent = '불러오지 못했습니다. 잠시 뒤 다시 시도하십시오.';
  }

  function lock(message) {
    clearInterval(timer);
    pin = '';
    $('main').hidden = true;
    $('gate').hidden = false;
    $('gate-err').textContent = message || '';
    $('pin').value = '';
    $('pin').focus();
  }

  $('gate').addEventListener('submit', async (e) => {
    e.preventDefault();
    pin = $('pin').value;
    try {
      meta = await api('GET', '/api/teacher/meta');
    } catch (err) {
      return lock(err.message === 'auth' ? 'PIN이 올바르지 않습니다.' : '서버에 연결하지 못했습니다.');
    }
    $('gate').hidden = true;
    $('main').hidden = false;
    setTab('progress');
    timer = setInterval(() => load().catch(onError), 5000);
  });

  document.querySelectorAll('[role=tab]').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
  $('refresh').addEventListener('click', () => load().catch(onError));

  $('wipe-btn').addEventListener('click', async () => {
    if (!window.confirm('서버 메모리의 학생 기록을 모두 지웁니다. 계속할까요?')) return;
    if (!window.confirm('정말 전체 삭제할까요? 되돌릴 수 없습니다.')) return;
    try {
      await api('DELETE', '/api/teacher/all');
      $('msg').textContent = '모든 기록을 지웠습니다.';
      await load();
    } catch (e) {
      onError(e);
    }
  });
})();
