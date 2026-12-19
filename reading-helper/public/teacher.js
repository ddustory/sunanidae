// 교사 화면. 학생이 쓴 글은 모두 textContent / DOM 으로만 넣어서 화면이 깨지거나 스크립트가 실행되지 않게 한다.
const ROSTER_KEY = 'garam-teacher-roster-v1';
const AXIS_KEYS = ['reason', 'fact', 'breadth', 'otherView', 'restraint'];
const FLAG_LABEL = { red: '위험 신호', orange: '비속어 제한', yellow: '수업 외 연속', none: '' };
const GUARD_NAMES = { privacy: '개인정보', offtopic: '수업 외', abuse: '비속어', risk: '위험 신호', limit: '횟수 초과' };
const CLS_NAMES = {
  offtopic: '수업 외', mood: '기분 표현', askAI: 'AI에게 판단 묻기', factQ: '기사 내용 질문', unsure: '모르겠다는 발화',
  change: '생각 바뀜', opinion: '의견', hesitation: '모르겠다는 발화'
};

let rows = [];
let classSummary = null;
let selectedNo = null;
let roster = loadRoster();

const $ = (id) => document.getElementById(id);

function h(tag, props, ...children) {
  const el = document.createElement(tag);
  Object.entries(props || {}).forEach(([k, v]) => {
    if (v === null || v === undefined || v === false) return;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v);
  });
  children.flat().forEach((c) => {
    if (c === null || c === undefined || c === false) return;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  });
  return el;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
function s(tag, props, ...children) {
  const el = document.createElementNS(SVG_NS, tag);
  Object.entries(props || {}).forEach(([k, v]) => {
    if (v === null || v === undefined) return;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v);
  });
  children.flat().forEach((c) => {
    if (c === null || c === undefined) return;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  });
  return el;
}

// ---------- 명단 (이 브라우저에만 저장) ----------

function loadRoster() {
  try {
    const v = JSON.parse(localStorage.getItem(ROSTER_KEY));
    return v && typeof v === 'object' ? v : {};
  } catch (e) {
    return {};
  }
}

// 한 줄에 "이름" 또는 "번호,이름". 번호가 없는 줄에는 겹치지 않는 4자리 번호를 새로 준다
function randomCode(used) {
  for (let i = 0; i < 1000; i += 1) {
    const n = 1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000);
    if (!used.has(n)) return n;
  }
  return null;
}

function parseRoster(text) {
  const out = {};
  const pending = [];
  let bad = 0;
  text.split(/\r?\n/).forEach((line) => {
    const t = line.trim();
    if (!t) return;
    const m = t.match(/^(\d+)\s*[,\t]\s*(.+)$/);
    if (m) {
      const no = Number(m[1]);
      const name = m[2].trim().slice(0, 20);
      if (m[1].length === 4 && no >= 1000 && !out[no]) out[no] = name;
      else bad += 1;
    } else if (/^\d+$/.test(t)) {
      bad += 1;
    } else {
      pending.push(t.replace(/[,\t]/g, ' ').slice(0, 20));
    }
  });
  const used = new Set([...Object.keys(out).map(Number), ...rows.map((r) => r.studentNo)]);
  let issued = 0;
  pending.forEach((name) => {
    const no = randomCode(used);
    if (no === null) { bad += 1; return; }
    used.add(no);
    out[no] = name;
    issued += 1;
  });
  return { out, bad, issued };
}

function nameOf(no) {
  return roster[no] || '';
}

// ---------- 보기 좋게 바꾸기 ----------

function fmtTime(iso) {
  if (!iso) return '미기록';
  const d = new Date(iso);
  return d.toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function fmtSeconds(sec) {
  if (sec === null || sec === undefined) return '미기록';
  const m = Math.floor(sec / 60);
  return m ? `${m}분 ${sec % 60}초` : `${sec}초`;
}

function scoreText(v) {
  return v === null || v === undefined ? '-' : `${v}점`;
}

function axisName(key) {
  return { reason: '근거', fact: '사실·의견 구분', breadth: '다룬 측면의 폭', otherView: '다른 입장 고려', restraint: '표현의 절제' }[key];
}

// 학생 문장 + 형광펜(mark)
function highlighted(text, marks) {
  const frag = document.createDocumentFragment();
  let pos = 0;
  marks.slice().sort((a, b) => a.s - b.s).forEach((m) => {
    if (m.s < pos) return;
    if (m.s > pos) frag.append(text.slice(pos, m.s));
    frag.append(h('mark', { title: m.label, text: text.slice(m.s, m.e) }));
    pos = m.e;
  });
  if (pos < text.length) frag.append(text.slice(pos));
  return frag;
}

// ---------- 서버에서 가져오기 ----------

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

async function loadList() {
  const [data, alerts] = await Promise.all([getJson('/api/teacher/students'), getJson('/api/teacher/alerts')]);
  rows = data.students;
  classSummary = data.classSummary;
  renderAlerts(alerts.alerts);
  renderClass();
  renderList();
}

async function loadDetail(no) {
  selectedNo = no;
  renderList();
  const box = $('detail');
  try {
    renderDetail(await getJson(`/api/teacher/students/${no}`));
  } catch (e) {
    box.replaceChildren(h('p', { class: 't-note', text: '이 학생의 기록을 불러오지 못했습니다.' }));
  }
}

async function refreshAll() {
  try {
    await loadList();
    if (selectedNo) await loadDetail(selectedNo);
  } catch (e) {
    $('empty').textContent = '서버와 연결이 끊어졌습니다. 서버 실행 여부를 확인해 주십시오.';
    $('empty').hidden = false;
  }
}

// ---------- 위쪽: 알림, 반 전체 ----------

function renderAlerts(alerts) {
  const box = $('alerts');
  box.replaceChildren();
  box.hidden = alerts.length === 0;
  alerts.forEach((a) => {
    const who = nameOf(a.studentNo) ? `${a.studentNo} ${nameOf(a.studentNo)}` : `${a.studentNo}`;
    box.append(h('p', { class: 't-alert', text: `${who} 학생이 위험 신호를 보냈습니다. (${fmtTime(a.at)}) 즉시 확인이 필요합니다.` }));
  });
}

function renderClass() {
  const box = $('classBox');
  const c = classSummary;
  const bars = c.axisAverages.map((a) =>
    h('div', { class: 't-bar-row' },
      h('span', { text: a.name }),
      h('div', { class: 't-bar' }, h('span', { style: `width:${a.avg ? (a.avg / 5) * 100 : 0}%` })),
      h('b', { text: a.avg === null ? '-' : a.avg.toFixed(1) })));

  const ranking = c.analyzedCount
    ? h('ol', { class: 't-summary-lines' },
      c.missingRanking.map((m) =>
        h('li', null,
          `${m.name}: 다루지 않은 학생 ${m.missing}/${c.analyzedCount}명`,
          m === c.missingRanking[0] && m.missing > 0 ? h('div', { class: 't-need', text:           '→ 다음 시간에 짚어 줄 측면' }) : null)))
              : h('p', { class: 't-note', text: '분석할 대화가 없습니다.' });

  box.replaceChildren(
              h('h2', { text: `우리 반 한눈에 보기 (학생 ${c.studentCount}명, 분석 ${c.analyzedCount}명)` }),
    h('div', { class: 't-class-grid' },
                h('div', null, h('h3', { text: '항목별 평균 (5점 만점)' }), bars),
                h('div', null, h('h3', { text: '학생들이 잘 다루지 않은 측면' }), ranking)));
}

// ---------- 왼쪽: 학생 목록 ----------

function renderList() {
  const list = $('list');
  list.replaceChildren();
  $('empty').hidden = rows.length > 0;
  $('empty').textContent = '대화한 학생이 없습니다.';
  rows.forEach((r) => {
    const name = nameOf(r.studentNo);
    const lowest = r.lowest ? `${r.lowest.names.join('·')} ${r.lowest.score}점` : '-';
    const open = () => loadDetail(r.studentNo);
    list.append(
      h('li', {
        class: `t-row ${r.flag}${r.studentNo === selectedNo ? ' selected' : ''}`,
        tabindex: '0',
        role: 'button',
        onclick: open,
        onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } }
      },
      h('div', { class: 't-row-head' },
        h('span', { class: 't-no', text: `${r.studentNo}` }),
        name ? h('span', { class: 't-name', text: name }) : null,
        r.flag !== 'none' ? h('span', { class: `t-badge ${r.flag}`, text: r.flag === 'orange' ? `비속어 ${r.abuseCount}회` : r.flag === 'yellow' ? `수업 외 연속 ${r.offtopicMax}회` : '위험 신호' }) : null),
      h('div', { class: 't-row-meta', text: `${r.stageLabel} · 기사 ${fmtSeconds(r.articleSeconds)}` }),
      h('div', { class: 't-row-meta', text: `관점 균형 지도 평균 ${r.avg === null ? '-' : r.avg.toFixed(1)} · 가장 낮은 항목: ${lowest}` })));
  });
}

// ---------- 오른쪽: 상세 ----------

function radarPoint(i, ratio, cx, cy, R) {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
  return [cx + Math.cos(a) * R * ratio, cy + Math.sin(a) * R * ratio];
}

function polygon(scores, cx, cy, R) {
  return AXIS_KEYS.map((k, i) => radarPoint(i, (scores[k] || 0) / 5, cx, cy, R).map((n) => n.toFixed(1)).join(',')).join(' ');
}

function buildRadar(analysis, onPick, activeKey) {
  const cx = 200;
  const cy = 190;
  const R = 130;
  const svg = s('svg', { class: 't-radar', viewBox: '-70 0 540 390', role: 'img', 'aria-label': '관점 균형 지도' });
  for (let lv = 1; lv <= 5; lv += 1) {
    svg.append(s('polygon', { points: AXIS_KEYS.map((k, i) => radarPoint(i, lv / 5, cx, cy, R).join(',')).join(' '), fill: lv === 5 ? '#F5F3FF' : 'none', stroke: '#E4DFFB', 'stroke-width': 1 }));
  }
  AXIS_KEYS.forEach((k, i) => {
    const [x, y] = radarPoint(i, 1, cx, cy, R);
    svg.append(s('line', { x1: cx, y1: cy, x2: x, y2: y, stroke: '#E4DFFB' }));
  });
  for (let lv = 1; lv <= 5; lv += 1) {
    svg.append(s('text', { x: cx + 4, y: cy - (R * lv) / 5 + 12, 'font-size': 10, fill: '#6E6A85' }, String(lv)));
  }

  const hasBack = analysis.hasBack;
  const front = analysis.front.scores;
  const back = analysis.back.scores;
  if (analysis.available) {
    if (hasBack) {
      svg.append(s('polygon', { points: polygon(back, cx, cy, R), fill: 'rgba(108,92,231,0.3)', stroke: '#6C5CE7', 'stroke-width': 2 }));
      svg.append(s('polygon', { points: polygon(front, cx, cy, R), fill: 'none', stroke: '#A5A1BF', 'stroke-width': 2, 'stroke-dasharray': '6 4' }));
    } else {
      svg.append(s('polygon', { points: polygon(front, cx, cy, R), fill: 'rgba(108,92,231,0.3)', stroke: '#6C5CE7', 'stroke-width': 2 }));
    }
    const shown = hasBack ? back : front;
    AXIS_KEYS.forEach((k, i) => {
      const [x, y] = radarPoint(i, (shown[k] || 0) / 5, cx, cy, R);
      svg.append(s('circle', { cx: x, cy: y, r: 4, fill: '#6C5CE7' }));
    });
  }

  AXIS_KEYS.forEach((k, i) => {
    const [x, y] = radarPoint(i, 1.2, cx, cy, R);
    const anchor = Math.abs(x - cx) < 8 ? 'middle' : x > cx ? 'start' : 'end';
    const pick = () => onPick(k);
    svg.append(s('text', {
      x, y: y + 4, 'text-anchor': anchor, class: `axis-label${activeKey === k ? ' active' : ''}`,
      tabindex: '0', role: 'button',
      onclick: pick,
      onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } }
    }, axisName(k)));
  });
  return svg;
}

function buildWheel(aspects) {
  const cx = 90;
  const cy = 90;
  const ro = 80;
  const ri = 44;
  const n = aspects.length;
  const svg = s('svg', { viewBox: '0 0 180 180', width: 180, height: 180, role: 'img', 'aria-label': '측면 바퀴' });
  aspects.forEach((a, i) => {
    const a0 = -Math.PI / 2 + (i * 2 * Math.PI) / n + 0.03;
    const a1 = -Math.PI / 2 + ((i + 1) * 2 * Math.PI) / n - 0.03;
    const pt = (r, ang) => `${(cx + Math.cos(ang) * r).toFixed(1)} ${(cy + Math.sin(ang) * r).toFixed(1)}`;
    const d = `M ${pt(ro, a0)} A ${ro} ${ro} 0 0 1 ${pt(ro, a1)} L ${pt(ri, a1)} A ${ri} ${ri} 0 0 0 ${pt(ri, a0)} Z`;
    svg.append(s('path', { d,     fill: a.covered ? '#6C5CE7' : '#E4DFFB', stroke: a.covered ? '#5A4BD6' : '#A5A1BF', 'stroke-width': 1 }));
  });
  const done = aspects.filter((a) => a.covered).length;
      svg.append(s('text', { x: cx, y: cy + 6, 'text-anchor': 'middle', 'font-size': 18, 'font-weight': 'bold', fill: '#2D2A3E' }, `${done}/${n}`));
  return svg;
}

function renderDetail(d) {
  const { analysis, summary } = d;
  const box = $('detail');
  const name = nameOf(d.studentNo);
  let activeKey = AXIS_KEYS[0];

  const evidenceBox = h('div', { class: 't-evidence' });
  const axisButtons = h('div');
  let radarHolder = h('div');

  const paintAxes = () => {
    radarHolder.replaceChildren(buildRadar(analysis, (k) => { activeKey = k; paintAxes(); }, activeKey));
    axisButtons.replaceChildren(
      h('table', null,
        h('thead', null, h('tr', null, h('th', { text: '항목' }), h('th', { text: '전체' }), h('th', { text: '초반→후반' }))),
        h('tbody', null, analysis.axes.map((a) => {
          const f = analysis.front.scores[a.key];
          const b = analysis.back.scores[a.key];
          const ch = analysis.change[a.key];
          return h('tr', null,
            h('td', null, h('button', { type: 'button', class: a.key === activeKey ? '' : 'ghost', text: a.name, onclick: () => { activeKey = a.key; paintAxes(); } })),
            h('td', { class: 'num', text: scoreText(a.score) }),
            h('td', { class: 'num' }, `${scoreText(f)} → ${scoreText(b)} `, ch ? h('span', { class: ch > 0 ? 'up' : 'down', text: ch > 0 ? `(+${ch})` : `(${ch})` }) : null));
        }))));
    const axis = analysis.axes.find((a) => a.key === activeKey);
    evidenceBox.replaceChildren(
      h('h3', { text: `${axis.name} — 근거가 된 학생 문장` }),
      h('p', { class: 't-note', text: axis.summary }),
      axis.evidence.length
        ? h('ul', null, axis.evidence.map((e) =>
          h('li', null, highlighted(e.text, e.marks), ' ', h('span', { class: 't-tag', text: `(${e.turn}번째 발화 · ${e.part === 'front' ? '초반' : '후반'})` }))))
        : h('p', { class: 't-note', text: '이 항목에서 찾은 단어가 든 문장이 없습니다.' }));
  };

  const parts = [];

  // 1) 활동 요약
  parts.push(h('section', null,
    h('h2', { text: `${d.studentNo}${name ? ` ${name}` : ''} — 활동 요약` }),
    h('div', { class: 't-three' }, summary.lines.map((l, i) =>
      h('div', { class: 't-three-card' },
        h('div', { class: 't-three-title', text: `${i + 1}. ${l.title}` }),
        h('ul', null, l.items.map((it) => h('li', { text: it })))))),
    h('p', { class: 't-note', text: '자동으로 정리한 기록입니다. 대화 원문과 함께 보고 판단해 주세요.' })));

  // 2) 오각형
  paintAxes();
  parts.push(h('section', null,
    h('h2', { text: '관점 균형 지도' }),
    h('p', { class: 't-legend', text: analysis.hasBack ? '점선 = 대화 초반(처음 3회), 색칠 = 후반. 항목 이름을 누르면 근거 문장이 표시됩니다.' : '후반 대화가 없어 초반만 색칠해 표시합니다. 항목 이름을 누르면 근거 문장이 표시됩니다.' }),
    h('p', { class: 't-note', text: `분석에 사용한 발화 ${analysis.turnCount}개, 문장 ${analysis.sentenceCount}개 (수업 외·모르겠다는 발화 ${analysis.excludedCount}개 제외)` }),
    h('div', { class: 't-radar-wrap' }, radarHolder, h('div', null, axisButtons, evidenceBox))));

  // 3) 측면 바퀴
  parts.push(h('section', null,
    h('h2', { text: '측면 바퀴 — 다룬 측면 / 다루지 않은 측면' }),
    h('div', { class: 't-wheel-wrap' },
      buildWheel(analysis.aspects),
      h('ul', { class: 't-wheel-legend' }, analysis.aspects.map((a) =>
        h('li', null,
          h('span', { class: 'sw', style: `background:${a.covered ? '#6C5CE7' : '#E4DFFB'};border:1px solid ${a.covered ? '#5A4BD6' : '#A5A1BF'}` }),
          a.covered ? `${a.name} — ${a.firstTurn}번째 발화에서 처음 언급` : `${a.name} — 미언급`))),
      h('p', { class: 't-note', text: `이해관계자 중 언급: ${analysis.stakeholders.filter((x) => x.covered).map((x) => x.name).join(', ') || '없음'}` }))));

  // 4) 점검표 비교
  const noCheck = summary.change.checklist.every((c) => c.pre === null && c.post === null);
  parts.push(h('section', null,
    h('h2', { text: '읽기 태도 점검표 — 처음 / 재점검' }),
    noCheck
      ? h('p', { class: 't-note', text: '점검표: 미기록' })
      : h('table', null,
        h('thead', null, h('tr', null, ['번호', '문항', '처음', '재점검', '변화'].map((t) => h('th', { text: t })))),
        h('tbody', null, summary.change.checklist.map((c) =>
          h('tr', null,
            h('td', { class: 'num', text: String(c.number) }),
            h('td', { text: c.short }),
            h('td', { class: 'num', text: scoreText(c.pre) }),
            h('td', { class: 'num', text: scoreText(c.post) }),
            h('td', { class: `num ${c.diff > 0 ? 'up' : c.diff < 0 ? 'down' : ''}`, text: c.diff === null ? '-' : c.diff > 0 ? `+${c.diff}` : String(c.diff) }))))),
    h('h3', { text: '기사 요약 (원문)' }),
    summary.change.articleSummary ? h('div', { class: 't-reflection', text: summary.change.articleSummary }) : h('p', { class: 't-note', text: '미작성' }),
    h('h3', { text: '재점검 서술형 답 (원문)' }),
    summary.change.reflection ? h('div', { class: 't-reflection', text: summary.change.reflection }) : h('p', { class: 't-note', text: '미작성' })));

  // 5) AI 도움, 제한된 발화, 진행 기록, 대화 전체
  const hints = summary.help.hintsByQuestion;
  parts.push(h('section', null,
    h('div', { class: 't-two' },
      h('div', null,
        h('h3', { text: 'AI 도움 기록' }),
        h('ul', { class: 't-summary-lines' },
          h('li', { text: `힌트 받은 횟수: ${summary.help.hintsTotal}회` }),
          hints.map((x) => h('li', { text: `${x.label}${x.question ? ` (${x.question})` : ''}: ${x.count}회` })),
          h('li', { text: `AI에게 판단을 물은 횟수: ${summary.help.askAI}회` }))),
      h('div', null,
        h('h3', { text: '제한된 발화' }),
        h('ul', { class: 't-summary-lines' }, Object.keys(GUARD_NAMES).map((k) => h('li', { text: `${GUARD_NAMES[k]}: ${summary.blocks[k]}회` })))),
      h('div', null,
        h('h3', { text: '진행 기록' }),
        h('ul', { class: 't-steps' },
          summary.progress.map((p) => h('li', { text: `${p.at ? '✔' : '·'} ${p.label} — ${fmtTime(p.at)}` })),
          h('li', { text: `기사 읽은 시간: ${fmtSeconds(summary.articleSeconds)}` }))))));

  const first = summary.flow.first;
  parts.push(h('section', { class: 't-chat' },
    h('details', null,
      h('summary', { text: `대화 전체 (${d.conversation.length}줄) — 클릭하여 펼치기` }),
      h('p', { class: 't-note', text: `첫 발화: ${first === null ? '없음' : first}` }),
      h('p', { class: 't-note', text: `마지막 발화: ${summary.flow.last === null ? '없음' : summary.flow.last}` }),
      d.conversation.map((m) => {
        const label = m.role === 'ai' ? `AI가 만든 답 · ${fmtTime(m.at)}`
          : m.role === 'guard' ? `안전장치(${GUARD_NAMES[m.guard] || m.guard}) · ${fmtTime(m.at)}`
            : `${m.turn ? `${m.turn}번째 발화` : '제한된 발화'} · ${fmtTime(m.at)}${m.cls ? ` · ${CLS_NAMES[m.cls] || m.cls}` : ''}${m.excluded ? ' · 분석 제외' : ''}`;
        return h('div', { class: `t-msg ${m.role}${m.excluded ? ' excluded' : ''}` }, h('span', { class: 't-tag', text: label }), m.text);
      }))));

  box.replaceChildren(...parts);
}

// ---------- CSV ----------

function csvCell(v) {
  let t = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(t) && Number.isNaN(Number(t))) t = `'${t}`;
  return `"${t.replace(/"/g, '""')}"`;
}

function downloadCsv() {
  const withName = Object.keys(roster).length > 0;
  const head = ['번호'];
  if (withName) head.push('이름');
  head.push('표시', '진행 단계', '기사 읽은 시간(초)', '대화 횟수', '관점 균형 지도 평균', '가장 낮은 항목');
  AXIS_KEYS.forEach((k) => head.push(`${axisName(k)}(초반)`, `${axisName(k)}(후반)`));
  head.push('힌트 횟수', 'AI에게 판단을 물은 횟수');
  Object.values(GUARD_NAMES).forEach((n) => head.push(`제한:${n}`));
  for (let i = 1; i <= 6; i += 1) head.push(`처음 ${i}번`);
  for (let i = 1; i <= 6; i += 1) head.push(`재점검 ${i}번`);

  const lines = [head.map(csvCell).join(',')];
  rows.forEach((r) => {
    const cells = [r.studentNo];
    if (withName) cells.push(nameOf(r.studentNo));
    cells.push(FLAG_LABEL[r.flag], r.stageLabel, r.articleSeconds, r.used, r.avg, r.lowest ? `${r.lowest.names.join('·')} ${r.lowest.score}점` : '');
    AXIS_KEYS.forEach((k) => cells.push(r.front[k], r.back[k]));
    cells.push(r.hints, r.askAI);
    Object.keys(GUARD_NAMES).forEach((k) => cells.push(r.blocks[k]));
    for (let i = 1; i <= 6; i += 1) cells.push(r.pre[`q${i}`]);
    for (let i = 1; i <= 6; i += 1) cells.push(r.post[`q${i}`]);
    lines.push(cells.map(csvCell).join(','));
  });

  // 엑셀에서 한글이 깨지지 않게 BOM 을 붙인다. 학생이 쓴 문장은 넣지 않는다
  const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `읽기도우미_${new Date().toISOString().slice(0, 10)}.csv` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- 시작 ----------

function downloadCodes() {
  const nos = Object.keys(roster).map(Number).sort((a, b) => a - b);
  const lines = ['번호,이름', ...nos.map((n) => [n, roster[n]].map(csvCell).join(','))];
  const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = h('a', { href: URL.createObjectURL(blob), download: '번호표.csv' });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function rosterToText() {
  return Object.keys(roster).map(Number).sort((a, b) => a - b).map((n) => `${n},${roster[n]}`).join('\n');
}

function setupRoster() {
  const box = $('rosterBox');
  $('rosterBtn').addEventListener('click', () => {
    box.hidden = !box.hidden;
    $('rosterText').value = rosterToText();
    $('rosterMsg').textContent = '';
  });
  $('rosterClose').addEventListener('click', () => { box.hidden = true; });
  $('rosterSave').addEventListener('click', () => {
    const { out, bad, issued } = parseRoster($('rosterText').value);
    roster = out;
    localStorage.setItem(ROSTER_KEY, JSON.stringify(roster));
    $('rosterText').value = rosterToText();
    $('rosterMsg').textContent = `${Object.keys(out).length}명 저장했습니다.${issued ? ` 새 번호 ${issued}개를 발급했습니다.` : ''}${bad ? ` (형식이 맞지 않는 ${bad}줄은 제외했습니다)` : ''}`;
    renderList();
    if (selectedNo) loadDetail(selectedNo);
  });
  $('codesBtn').addEventListener('click', downloadCodes);
  $('rosterClear').addEventListener('click', () => {
    roster = {};
    localStorage.removeItem(ROSTER_KEY);
    $('rosterText').value = '';
    $('rosterMsg').textContent = '명단을 삭제했습니다.';
    renderList();
    if (selectedNo) loadDetail(selectedNo);
  });
}

$('refreshBtn').addEventListener('click', refreshAll);
$('csvBtn').addEventListener('click', downloadCsv);
setupRoster();
refreshAll();
// 목록과 위험 알림은 저절로 갱신하고, 열어 둔 상세 화면은 건드리지 않는다
setInterval(() => { loadList().catch(() => {}); }, 10000);
