require('dotenv').config();
const path = require('path');
const express = require('express');

const personas = require('./data/personas.json');
const dialogues = require('./data/dialogues.json');

const app = express();
const PORT = process.env.PORT || 3100;
const { common, maxQuestions, maxLength } = personas;

app.use(express.json({ limit: '4kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// 학생을 구분하는 익명 무작위 값(sid)만 쓴다. 이름·연락처는 받지도 저장하지도 않는다.
const counts = new Map();
const MAX_SESSIONS = 5000;

const squash = (s) => s.toLowerCase().replace(/\s+/g, '');
const score = (text, keywords) => keywords.filter((k) => text.includes(squash(k))).length;

// 키워드가 가장 많이 들어간 답을 고른다. 없으면 "지문 밖 질문" 답변.
function pickAnswer(personaId, question) {
  const text = squash(question);
  let best = null;
  let bestScore = 0;
  for (const entry of dialogues[personaId]) {
    const s = score(text, entry.keywords);
    if (s > bestScore) {
      best = entry;
      bestScore = s;
    }
  }
  if (score(text, common.isAiKeywords) > bestScore) return common.isAi;
  return best ? best.answer : common.outOfText;
}

app.get('/api/personas', (req, res) => {
  res.json({ aiNotice: personas.aiNotice, maxQuestions, maxLength, personas: personas.personas });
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
