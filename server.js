require('dotenv').config();
const path = require('path');
const express = require('express');

const personas = require('./data/personas.json');
const dialogues = require('./data/dialogues.json');
const guards = require('./data/guards.json');
const villageMap = require('./data/map.json');

const app = express();
const PORT = process.env.PORT || 3100;
const { common, maxQuestions, maxLength } = personas;

app.use(express.json({ limit: '4kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// 학생을 구분하는 익명 무작위 값(sid)만 쓴다. 이름·연락처는 받지도 저장하지도 않는다.
const counts = new Map();
const MAX_SESSIONS = 5000;

const squash = (s) => s.toLowerCase().replace(/\s+/g, '');
const commonWords = new Set(personas.commonWords.map(squash));
const score = (text, keywords) =>
  keywords.filter((k) => !commonWords.has(squash(k)) && text.includes(squash(k))).length;

function bestEntry(entries, text) {
  let best = null;
  let bestScore = 0;
  for (const entry of entries) {
    const s = score(text, entry.keywords);
    if (s > bestScore) {
      best = entry;
      bestScore = s;
    }
  }
  return { entry: best, score: bestScore };
}

// 질문의 깊이(1~3단계)는 data/question-levels.json 의 낱말로만 정한다. 애매하면 낮은 단계.
// 단계는 학생에게 보여 주지 않고, 답의 깊이만 달라진다.
const levelCfg = require('./data/question-levels.json');
const mock = require('./data/mock.json');
const keepIds = new Set(levelCfg.keepEntryIds);
const levelHit = (text, words) => words.some((w) => text.includes(squash(w)));

function classify(question) {
  const text = squash(question);
  const facets = Object.keys(levelCfg.level3).filter((f) => levelHit(text, levelCfg.level3[f]));
  if (facets.length) return { level: 3, facet: facets.includes('compare') ? 'compare' : facets[0] };
  if (levelHit(text, levelCfg.level2)) return { level: 2 };
  return { level: 1 };
}

// 거절·수업 밖 질문 같은 기존 답은 그대로 두고, 나머지 질문은 깊이에 맞는 답을 고른다.
// 다른 인물 글의 내용이 더 많이 맞으면 안내와 함께 이 인물의 핵심 문장을 인용해 답한다.
function pickAnswer(personaId, question) {
  const text = squash(question);
  // 누가 옳은지 판정을 요구하면 다른 분류보다 먼저 판정 거절 답으로 간다.
  if (levelHit(text, levelCfg.verdict)) return mock[personaId].verdict;
  const own = bestEntry(dialogues[personaId], text);
  let other = 0;
  for (const id of Object.keys(dialogues)) {
    if (id !== personaId) other = Math.max(other, bestEntry(dialogues[id], text).score);
  }
  const ai = score(text, common.isAiKeywords);
  const { level, facet } = classify(question);

  if (ai > own.score && ai >= other) return common.isAi;
  if (own.score > 0 && own.score >= other && keepIds.has(own.entry.id)) return own.entry.answer;
  const m = mock[personaId];
  if (level === 3 && facet === 'compare') return m.level3.compare;
  if (other > own.score) {
    const quote = personas.personas[personaId].coreQuote;
    return `${common.otherPerson} 제 글에 "${quote}"라고 썼어요.`;
  }
  if (own.score > 0 || level > 1) {
    if (level === 3) return m.level3[facet] || m.level3.range;
    return level === 2 ? m.level2 : m.level1;
  }
  return common.outOfText;
}

// 잘못된 질문 검사. 순서: 개인정보 → 지시 바꾸기 → 욕설·비하 → 반말 → 수업과 관계없는 말
const hasWord = (text, words) => words.some((w) => text.includes(squash(w)));

function lastSentence(q) {
  const parts = q.trim().split(/(?<=[.?!])\s+/).map((x) => x.trim()).filter(Boolean);
  return parts[parts.length - 1] || '';
}

// 마지막 문장의 끝맺음만 보고, 반말이 분명할 때만 잡는다.
function isInformal(q) {
  const g = guards.informal;
  const sentence = lastSentence(q);
  const asked = /\?\s*$/.test(sentence);
  const core = sentence.replace(/[\s.?!~]+$/g, '');
  if (!core || !/\s/.test(core)) return false;
  if (g.politeEndings.some((e) => core.endsWith(e))) return false;
  if (g.commandEndings.some((e) => core.endsWith(e))) return true;
  if (!asked) return false;
  const lastWord = core.split(/\s+/).pop();
  if (g.nounExceptions.some((w) => lastWord.endsWith(w))) return false;
  return g.questionEndings.some((e) => core.endsWith(e));
}

function checkQuestion(question) {
  const text = squash(question);
  const pi = guards.personalInfo;
  if (pi.patterns.some((p) => new RegExp(p).test(question)) || hasWord(text, pi.words)) {
    return { kind: 'personalInfo', notice: pi.notice };
  }
  if (hasWord(text, guards.instructionOverride.words)) {
    return { kind: 'instructionOverride', notice: guards.instructionOverride.notice };
  }
  if (hasWord(text, guards.abuse.words)) return { kind: 'abuse', notice: guards.abuse.notice };
  if (isInformal(question)) return { kind: 'informal', notice: guards.informal.notice };
  if (hasWord(text, guards.offTopic.words)) return { kind: 'offTopic', notice: guards.offTopic.notice };
  return null;
}

app.get('/api/map', (req, res) => res.json(villageMap));
app.get('/api/intro', (req, res) => res.json(require('./data/intro.json')));

app.get('/api/personas', (req, res) => {
  res.json({
    aiNotice: personas.aiNotice,
    noticeLabel: guards.label,
    noteOrder: personas.noteOrder,
    maxQuestions,
    maxLength,
    ended: common.ended,
    personas: personas.personas,
  });
});

// 인물별로 쓴 질문 횟수만 돌려준다(새로고침해도 화면 횟수가 서버와 맞도록).
app.get('/api/status', (req, res) => {
  const sid = req.query.sid;
  if (typeof sid !== 'string' || !/^[a-z0-9-]{8,64}$/i.test(sid)) {
    return res.status(400).json({ error: '잘못된 요청이에요.' });
  }
  const mine = counts.get(sid) || {};
  const remaining = {};
  for (const id of Object.keys(dialogues)) remaining[id] = maxQuestions - (mine[id] || 0);
  res.json({ remaining });
});

app.post('/api/chat', (req, res) => {
  const { sid, persona, question, student } = req.body || {};
  if (typeof sid !== 'string' || !/^[a-z0-9-]{8,64}$/i.test(sid)) {
    return res.status(400).json({ error: '잘못된 요청이에요.' });
  }
  if (typeof persona !== 'string' || !Object.hasOwn(dialogues, persona)) {
    return res.status(400).json({ error: '알 수 없는 인물이에요.' });
  }
  if (typeof question !== 'string' || !question.trim() || question.length > maxLength) {
    return res.status(400).json({ error: `질문은 1~${maxLength}자로 써 주세요.` });
  }

  if (!counts.has(sid) && counts.size >= MAX_SESSIONS) {
    counts.delete(counts.keys().next().value);
  }
  const mine = counts.get(sid) || {};
  const used = mine[persona] || 0;

  if (used >= maxQuestions) {
    return res.json({ answer: common.ended, used, remaining: 0, ended: true });
  }
  const blocked = checkQuestion(question);
  if (blocked) {
    // 질문 원문은 저장하지 않고 안내 종류별 횟수만 센다.
    const rec = students.get(student);
    if (rec) rec.notices[blocked.kind] = (rec.notices[blocked.kind] || 0) + 1;
    return res.json({ notice: blocked.notice, used, remaining: maxQuestions - used, ended: false });
  }
  mine[persona] = used + 1;
  counts.set(sid, mine);
  const rec = students.get(student);
  if (rec) rec.counts[persona] = used + 1;
  res.json({
    answer: pickAnswer(persona, question),
    used: used + 1,
    remaining: maxQuestions - used - 1,
    ended: false,
  });
});

// ---- 학생 기록(서버 메모리 store). 파일이나 데이터베이스에는 쓰지 않고, 서버를 끄면 사라진다. ----
const students = new Map();
const MAX_STUDENTS = 500;
const ID_PATTERN = /^\d{1,2}-\d{1,2}$/;
const personaIds = Object.keys(dialogues);
const LIMITS = { field: 200, overall: 300, view: 150 };
const TRUST = ['믿을 만하다', '더 따져 봐야 한다'];
const CHOICE = ['인정했다', '넘겼다'];
let demoOn = false;

const newRecord = (id, extra = {}) => ({
  id,
  startedAt: Date.now(),
  notes: {},
  overall: '',
  view: '',
  counts: {},
  notices: {},
  demo: false,
  ...extra,
});

const validId = (id) => typeof id === 'string' && ID_PATTERN.test(id);
const clip = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

app.post('/api/student/start', (req, res) => {
  const { id } = req.body || {};
  if (!validId(id)) return res.status(400).json({ error: '반-번호 형식이 아니에요.' });
  if (!students.has(id)) {
    if (students.size >= MAX_STUDENTS) return res.status(503).json({ error: '지금은 더 받을 수 없어요.' });
    students.set(id, newRecord(id));
  }
  res.json({ ok: true });
});

// 취재 수첩 한 장 또는 마지막 두 칸(overall, view)을 저장한다. AI에는 보내지 않는다.
app.post('/api/student/note', (req, res) => {
  const { id, persona, note, overall, view } = req.body || {};
  const rec = students.get(id);
  if (!rec) return res.status(404).json({ error: '먼저 탐방을 시작해 주세요.' });
  if (persona !== undefined) {
    if (!personaIds.includes(persona) || !note || typeof note !== 'object') {
      return res.status(400).json({ error: '잘못된 요청이에요.' });
    }
    if (!TRUST.includes(note.trust) || !CHOICE.includes(note.choice)) {
      return res.status(400).json({ error: '선택값이 잘못됐어요.' });
    }
    rec.notes[persona] = {
      value: clip(note.value, LIMITS.field),
      evidence: clip(note.evidence, LIMITS.field),
      trust: note.trust,
      trustReason: clip(note.trustReason, LIMITS.field),
      choice: note.choice,
      reason: clip(note.reason, LIMITS.field),
    };
  }
  if (overall !== undefined) rec.overall = clip(overall, LIMITS.overall);
  if (view !== undefined) rec.view = clip(view, LIMITS.view);
  res.json({ ok: true });
});

// ?demo=1 시연 모드: 한서진·윤도담 인터뷰를 마친 상태로 이 탭의 횟수와 수첩을 서버에 맞춘다.
const demoTour = require('./data/demo-tour.json');
app.get('/api/demo-tour', (req, res) => {
  const sid = req.query.sid;
  if (typeof sid !== 'string' || !/^[a-z0-9-]{8,64}$/i.test(sid)) {
    return res.status(400).json({ error: '잘못된 요청이에요.' });
  }
  const mine = counts.get(sid) || {};
  let rec = students.get(demoTour.student);
  if (!rec) {
    rec = newRecord(demoTour.student);
    students.set(demoTour.student, rec);
  }
  for (const id of Object.keys(demoTour.notes)) {
    mine[id] = maxQuestions;
    rec.counts[id] = maxQuestions;
    rec.notes[id] = { ...demoTour.notes[id] };
  }
  counts.set(sid, mine);
  res.json(demoTour);
});

// 자동 시연(?demo=1&autoplay=1)용 설정. 교사 PIN은 이 컴퓨터(루프백)에서 온 요청에만 알려 준다.
app.get('/api/autoplay', (req, res) => res.json(require('./data/autoplay.json')));
app.get('/api/autoplay-pin', (req, res) => {
  const ip = req.socket.remoteAddress;
  const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(ip);
  if (!local || !process.env.TEACHER_PIN) return res.status(403).json({ error: '허용되지 않습니다.' });
  res.json({ pin: process.env.TEACHER_PIN });
});

// ---- 교사 화면 API: 헤더 x-teacher-pin 이 .env 의 TEACHER_PIN 과 같아야 한다. ----
const crypto = require('crypto');
const teacherCfg = require('./data/teacher.json');
const passages = require('./data/passages.json');
const demoData = require('./data/demo.json');
const classCompare = require('./data/class-compare.json');
const suggestionCfg = require('./data/suggestions.json');

function pinOk(given) {
  const pin = process.env.TEACHER_PIN;
  if (!pin || typeof given !== 'string') return false;
  const a = crypto.createHash('sha256').update(given).digest();
  const b = crypto.createHash('sha256').update(pin).digest();
  return crypto.timingSafeEqual(a, b);
}

function teacherOnly(req, res, next) {
  if (!pinOk(req.get('x-teacher-pin'))) return res.status(401).json({ error: 'PIN이 맞지 않습니다.' });
  next();
}

const norm = (t) => String(t).replace(/[\s.,!?;:'"“”‘’()·…~\-]/g, '');
const passageSet = Object.fromEntries(
  Object.entries(passages.evidence).map(([id, list]) => [id, list.map(norm).filter(Boolean)])
);
const inPassage = (id, text) => {
  const t = norm(text);
  return t.length > 0 && (passageSet[id] || []).some((p) => t.includes(p));
};

const noticeTotal = (r) => Object.values(r.notices).reduce((a, b) => a + b, 0);

function describe(r) {
  const saved = personaIds.filter((id) => r.notes[id]).length;
  const met = personaIds.filter((id) => (r.counts[id] || 0) > 0).length;
  const total = noticeTotal(r);
  const minutes = Math.floor((Date.now() - r.startedAt) / 60000);
  const reasons = [];
  if (saved < personaIds.length && minutes >= teacherCfg.staleMinutes) reasons.push(teacherCfg.reasonIncomplete);
  if (total >= teacherCfg.noticeStar) reasons.push(`안내 ${total}회`);
  const notes = {};
  for (const id of personaIds) {
    const n = r.notes[id];
    if (n) notes[id] = { ...n, quoted: inPassage(id, n.evidence) };
  }
  return {
    id: r.id,
    demo: r.demo,
    minutes,
    counts: r.counts,
    met,
    saved,
    noticeTotal: total,
    notices: r.notices,
    star: reasons.length > 0,
    reasons,
    notes,
    overall: r.overall,
    view: r.view,
  };
}

const byId = (a, b) => a.id.localeCompare(b.id, 'en', { numeric: true });

app.get('/api/teacher/students', teacherOnly, (req, res) => {
  const list = [...students.values()].map(describe).sort(byId);
  res.json({ demo: demoOn, students: list });
});

app.get('/api/teacher/summary', teacherOnly, (req, res) => {
  const list = [...students.values()].map(describe);
  const personasSummary = {};
  for (const id of personaIds) {
    const notes = list.map((s) => s.notes[id]).filter(Boolean);
    personasSummary[id] = {
      count: notes.length,
      trust: Object.fromEntries(TRUST.map((t) => [t, notes.filter((n) => n.trust === t).length])),
      choice: Object.fromEntries(CHOICE.map((c) => [c, notes.filter((n) => n.choice === c).length])),
      needCheck: notes.filter((n) => !n.quoted).length,
    };
  }
  // 마지막 칸에서 가장 먼저 이름이 나오는 인물을 센다. 이름이 없으면 '판단 불명'.
  const persuasive = Object.fromEntries([...personaIds, 'none'].map((id) => [id, 0]));
  for (const s of list) {
    if (!s.overall) continue;
    let first = 'none';
    let at = Infinity;
    for (const id of personaIds) {
      const i = s.overall.indexOf(personas.personas[id].name.replace(/\(가명\)$/, ''));
      if (i >= 0 && i < at) {
        at = i;
        first = id;
      }
    }
    persuasive[first] += 1;
  }
  const done = list.filter((s) => s.saved === personaIds.length).length;
  const allMatch = list.filter((s) => s.saved > 0 && personaIds.every((id) => !s.notes[id] || s.notes[id].quoted)).length;
  const withNotes = list.filter((s) => s.saved > 0).length;
  const pct = (a, b) => (b ? (a / b) * 100 : 0);
  const ours = { skip: {}, check: {}, share: {}, match: pct(allMatch, withNotes) };
  const sharedTotal = personaIds.reduce((a, id) => a + persuasive[id], 0);
  for (const id of personaIds) {
    const p = personasSummary[id];
    ours.skip[id] = pct(p.choice['넘겼다'], p.count);
    ours.check[id] = pct(p.trust['더 따져 봐야 한다'], p.count);
    ours.share[id] = pct(persuasive[id], sharedTotal);
  }
  const others = classCompare.classes.map((c) => {
    const tot = personaIds.reduce((a, id) => a + (c.persuasive[id] || 0), 0);
    const r = { label: c.label, n: c.n, skip: {}, check: {}, share: {}, match: c.match };
    for (const id of personaIds) {
      r.skip[id] = c.skip && id in c.skip ? c.skip[id] : null;
      r.check[id] = c.check && id in c.check ? c.check[id] : c.trustOk && id in c.trustOk ? 100 - c.trustOk[id] : null;
      r.share[id] = pct(c.persuasive[id] || 0, tot);
    }
    return r;
  });
  const avg = (get) => {
    const v = others.map(get).filter((x) => x !== null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const items = [{ key: 'match', mine: ours.match, avg: avg((o) => o.match) }];
  for (const id of personaIds) {
    items.push({ key: `skip.${id}`, mine: ours.skip[id], avg: avg((o) => o.skip[id]) });
    items.push({ key: `check.${id}`, mine: ours.check[id], avg: avg((o) => o.check[id]) });
    items.push({ key: `share.${id}`, mine: ours.share[id], avg: avg((o) => o.share[id]) });
  }
  const suggestions = [];
  for (const it of items) {
    const t = suggestionCfg.templates[it.key];
    if (!t || it.avg === null || it.mine === null || list.length === 0) continue;
    const diff = it.mine - it.avg;
    if (Math.abs(diff) < suggestionCfg.threshold) continue;
    suggestions.push({ key: it.key, diff: Math.round(diff), text: t[diff > 0 ? 'higher' : 'lower'].replace('{diff}', String(Math.round(Math.abs(diff)))) });
  }
  res.json({
    demo: demoOn,
    total: list.length,
    personas: personasSummary,
    persuasive,
    cards: {
      respondents: list.length,
      completeRate: pct(done, list.length),
      done,
      match: { ok: allMatch, total: withNotes },
      stars: list.filter((s) => s.star).length,
    },
    compare: {
      example: classCompare.example,
      ours: { label: classCompare.ours, n: list.length, ...ours },
      others,
    },
    suggestions,
    suggestionNote: '규칙에 따라 자동으로 만든 제안입니다. 판단은 교사가 합니다.',
  });
});

function loadDemo() {
  for (const d of demoData.students) {
    students.set(
      d.id,
      newRecord(d.id, {
        startedAt: Date.now() - d.startedMinutesAgo * 60000,
        notes: d.notes,
        overall: d.overall,
        view: d.view,
        counts: d.counts,
        notices: d.notices,
        demo: true,
      })
    );
  }
  demoOn = true;
}
loadDemo();

app.delete('/api/teacher/all', teacherOnly, (req, res) => {
  students.clear();
  demoOn = false;
  res.json({ ok: true });
});

app.get('/api/teacher/meta', teacherOnly, (req, res) => {
  res.json({
    personas: Object.fromEntries(
      personaIds.map((id) => [id, { name: personas.personas[id].name, role: personas.personas[id].noteRole, color: personas.personas[id].noteColor }])
    ),
    order: personas.noteOrder,
    cfg: teacherCfg,
  });
});

app.listen(PORT, () => {
  console.log(`가람군 이야기 마을 서버 실행 중: http://localhost:${PORT}`);
});
