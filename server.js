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

// 키워드가 가장 많이 맞는 답을 고른다. 흔한 낱말(왜, 뭐 등)은 점수에 넣지 않는다.
// 다른 인물 글의 내용이 더 많이 맞으면 안내와 함께 이 인물의 핵심 문장을 인용해 답한다.
function pickAnswer(personaId, question) {
  const text = squash(question);
  const own = bestEntry(dialogues[personaId], text);
  let other = 0;
  for (const id of Object.keys(dialogues)) {
    if (id !== personaId) other = Math.max(other, bestEntry(dialogues[id], text).score);
  }
  const ai = score(text, common.isAiKeywords);

  if (ai > own.score && ai >= other) return common.isAi;
  if (own.score > 0 && own.score >= other) return own.entry.answer;
  if (other > 0) {
    const quote = personas.personas[personaId].coreQuote;
    return `${common.otherPerson} 제 글에 "${quote}"라고 썼어요.`;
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
  if (pi.patterns.some((p) => new RegExp(p).test(question)) || hasWord(text, pi.words)) return pi.notice;
  if (hasWord(text, guards.instructionOverride.words)) return guards.instructionOverride.notice;
  if (hasWord(text, guards.abuse.words)) return guards.abuse.notice;
  if (isInformal(question)) return guards.informal.notice;
  if (hasWord(text, guards.offTopic.words)) return guards.offTopic.notice;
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
  const { sid, persona, question } = req.body || {};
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
  const notice = checkQuestion(question);
  if (notice) return res.json({ notice, used, remaining: maxQuestions - used, ended: false });
  mine[persona] = used + 1;
  counts.set(sid, mine);
  res.json({
    answer: pickAnswer(persona, question),
    used: used + 1,
    remaining: maxQuestions - used - 1,
    ended: false,
  });
});

app.listen(PORT, () => {
  console.log(`가람군 이야기 마을 서버 실행 중: http://localhost:${PORT}`);
});
