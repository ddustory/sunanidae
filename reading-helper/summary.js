// 활용 과정 요약: 학생 한 명의 진행 기록, 대화 흐름, AI 도움, 변화, 막힌 기록을 정리한다.
// 세 줄 요약은 정해진 틀로만 만들고, 평가나 짐작은 넣지 않는다.

const { AXES, turnsOf } = require('./analyze');

const STEP_LABELS = [
  { key: 'pre', label: '읽기 태도 점검', done: 1 },
  { key: 'article', label: '기사 읽기', done: 2 },
  { key: 'chat', label: '생각 나누기', done: 3 },
  { key: 'post', label: '읽기 태도 재점검', done: 4 }
];
const STAGE_LABELS = ['읽기 태도 점검 중', '기사 읽는 중', '생각 나누기 중', '읽기 태도 재점검 중', '모두 마침'];
const GUARD_LABELS = [
  { key: 'privacy', label: '개인정보' },
  { key: 'offtopic', label: '수업 외' },
  { key: 'abuse', label: '비속어' },
  { key: 'risk', label: '위험 신호' },
  { key: 'limit', label: '횟수 초과' }
];

function steps(rec) {
  return (rec.progress && rec.progress.steps) || {};
}

// 마친 가장 높은 단계 번호 (기록이 없으면 -1)
function highestDone(rec) {
  const keys = Object.keys(steps(rec)).map(Number).filter((n) => !Number.isNaN(n));
  return keys.length ? Math.max(...keys) : -1;
}

function stageOf(rec) {
  const done = highestDone(rec);
  // 단계 번호 N을 마쳤으면, 지금은 N번 단계 이름(STAGE_LABELS[N])을 하는 중이다
  if (done >= 0) return { stage: Math.min(done, 4), label: STAGE_LABELS[Math.min(done, 4)] };
  // 진행 기록이 생기기 전에 대화한 학생: 대화 기록으로 짐작한다
  if ((rec.messages || []).some((m) => m.role === 'student')) return { stage: 2, label: STAGE_LABELS[2] };
  return { stage: 0, label: STAGE_LABELS[0] };
}

function articleSeconds(rec) {
  const s = steps(rec);
  if (!s[1] || !s[2]) return null;
  const sec = Math.round((new Date(s[2]) - new Date(s[1])) / 1000);
  return sec >= 0 ? sec : null;
}

function countGuards(rec) {
  const out = {};
  GUARD_LABELS.forEach((g) => { out[g.key] = 0; });
  (rec.guards || []).forEach((g) => {
    if (g.guard in out) out[g.guard] += 1;
  });
  const dlgTurns = (rec.dialog && rec.dialog.turns) || [];
  out.offtopic += dlgTurns.filter((t) => t.cls === 'offtopic').length;
  return out;
}

function checklistChanges(rec, materials) {
  const p = rec.progress || {};
  const pre = p.pre || {};
  const post = p.post || {};
  const items = ((materials.checklist || {}).items || []).map((it, i) => ({
    id: it.id,
    number: i + 1,
    short: it.short || it.text,
    pre: Number.isInteger(pre[it.id]) ? pre[it.id] : null,
    post: Number.isInteger(post[it.id]) ? post[it.id] : null
  }));
  items.forEach((it) => {
    it.diff = it.pre !== null && it.post !== null ? it.post - it.pre : null;
  });
  return items;
}

function formatMentions(list) {
  const a = list.filter((m) => m.kind === 'aspect').map((m) => m.name);
  const p = list.filter((m) => m.kind === 'person').map((m) => m.name);
  const parts = [];
  if (a.length) parts.push(`${a.join('·')} 측면`);
  if (p.length) parts.push(`${p.join('·')} 인물`);
  return parts.join(' / ');
}

function buildLines(ctx) {
  const { rec, flow, analysis, checklist, help, blocks } = ctx;

  // 한 줄에 한 가지 사실만 적는다. 평가나 짐작은 넣지 않는다.

  // 1줄: 대화 흐름
  const flowItems = [`대화 ${rec.count || 0}회`];
  if (flow.stanceFlow.length === 0) flowItems.push('입장: 드러나지 않음');
  else if (flow.stanceFlow.length === 1) flowItems.push(`입장: ${flow.stanceFlow[0]}`);
  else flowItems.push(`입장: ${flow.stanceFlow.join(' → ')}`);
  const ms = flow.mentions;
  if (ms.length === 0) flowItems.push('언급한 측면·인물: 없음');
  else {
    const firstTurn = ms[0].turn;
    const first = ms.filter((m) => m.turn === firstTurn);
    const later = ms.filter((m) => m.turn > firstTurn);
    flowItems.push(`처음 언급(${firstTurn}번째 발화): ${formatMentions(first)}`);
    if (later.length) flowItems.push(`이후 추가(${later[0].turn}번째 발화부터): ${formatMentions(later)}`);
  }

  // 2줄: 변화
  const changeItems = [];
  if (!analysis.available) changeItems.push('관점 균형 지도: 분석할 문장 없음');
  else if (!analysis.hasBack || !analysis.front.sentenceCount) changeItems.push('관점 균형 지도: 후반 대화가 없어 비교 생략');
  else {
    const ch = AXES.filter((a) => analysis.change[a.key]);
    if (!ch.length) changeItems.push('관점 균형 지도: 초반과 후반 동일');
    else ch.forEach((a) => changeItems.push(`관점 균형 지도 ${a.name}: ${analysis.front.scores[a.key]}점 → ${analysis.back.scores[a.key]}점`));
  }
  if (!checklist.some((c) => c.pre !== null) || !checklist.some((c) => c.post !== null)) changeItems.push('점검표: 미기록');
  else {
    const ch = checklist.filter((c) => c.diff);
    if (!ch.length) changeItems.push('점검표: 점수 변화 없음');
    else ch.forEach((c) => changeItems.push(`점검표 ${c.number}번(${c.short}): ${c.pre}점 → ${c.post}점`));
  }

  // 3줄: AI 도움과 막힌 기록
  const helpItems = [];
  helpItems.push(help.hintsTotal
    ? `힌트 ${help.hintsTotal}회 (${help.hintsByQuestion.map((h) => `${h.label} ${h.count}회`).join(', ')})`
    : '힌트: 없음');
  helpItems.push(`AI에게 판단을 물은 횟수: ${help.askAI}회`);
  const blockParts = GUARD_LABELS.filter((g) => blocks[g.key] > 0).map((g) => `${g.label} ${blocks[g.key]}회`);
  helpItems.push(blockParts.length ? `제한된 발화: ${blockParts.join(', ')}` : '제한된 발화: 없음');

  return [
    { title: '대화 흐름', items: flowItems },
    { title: '변화', items: changeItems },
    { title: 'AI 도움과 제한된 발화', items: helpItems }
  ];
}

function summarize(rec, materials, analysis) {
  const d = rec.dialog || {};
  const turns = turnsOf(rec);
  const progress = rec.progress || {};
  const st = steps(rec);

  const progressRows = STEP_LABELS.map((s) => ({
    key: s.key,
    label: s.key === 'chat' ? `생각 나누기 ${rec.count || 0}회` : s.label,
    at: st[s.done] || null
  }));

  // 입장 변화: 같은 입장이 이어지면 하나로 합친다
  const stanceFlow = [];
  (d.stanceHistory || []).forEach((h) => {
    if (stanceFlow[stanceFlow.length - 1] !== h.stance) stanceFlow.push(h.stance);
  });
  const flow = {
    first: turns.length ? turns[0].text : null,
    last: turns.length ? turns[turns.length - 1].text : null,
    stanceFlow,
    stanceHistory: d.stanceHistory || [],
    mentions: analysis.mentions
  };

  const questions = ((materials.dialog || {}).questions) || {};
  const hintsByQuestion = Object.entries(d.hints || {})
    .filter(([, count]) => count > 0)
    .map(([id, count]) => ({
      id,
      label: (questions[id] && questions[id].label) || id,
      question: (questions[id] && questions[id].text) || null,
      count
    }));
  const help = {
    hintsTotal: hintsByQuestion.reduce((a, h) => a + h.count, 0),
    hintsByQuestion,
    askAI: (d.turns || []).filter((t) => t.cls === 'askAI').length
  };

  const checklist = checklistChanges(rec, materials);
  const blocks = countGuards(rec);
  const stage = stageOf(rec);

  const change = {
    axes: AXES.map((a) => ({
      key: a.key,
      name: a.name,
      front: analysis.front.scores[a.key],
      back: analysis.back.scores[a.key],
      diff: analysis.change[a.key]
    })),
    checklist,
    reflection: progress.reflection || '',
    articleSummary: progress.summary || ''
  };

  return {
    stage: stage.stage,
    stageLabel: stage.label,
    articleSeconds: articleSeconds(rec),
    progress: progressRows,
    hasProgress: highestDone(rec) >= 0,
    flow,
    help,
    change,
    blocks,
    lines: buildLines({ rec, flow, analysis, checklist, help, blocks })
  };
}

module.exports = { summarize, stageOf, articleSeconds, countGuards, GUARD_LABELS, STAGE_LABELS };
