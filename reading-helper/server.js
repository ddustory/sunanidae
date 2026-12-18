require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const safety = require('./safety');
const logs = require('./logs');
const ai = require('./ai');
const { FIRST_MESSAGE } = require('./prompts');

const app = express();
const PORT = process.env.PORT || 3000;
const AI_MODE = process.env.AI_MODE || 'mock';
const MATERIALS_FILE = path.join(__dirname, 'data', 'materials.json');
const HIDDEN_PRIVACY_TEXT = '(개인정보가 있어 가렸어요)';

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function loadMaterials() {
  return JSON.parse(fs.readFileSync(MATERIALS_FILE, 'utf8'));
}

function parseStudentNo(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 99 ? n : null;
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true, aiMode: AI_MODE });
});

app.get('/api/materials', (req, res) => {
  try {
    // 안전장치 단어 목록은 학생에게 보내지 않는다
    const { safety: hidden, ...forStudent } = loadMaterials();
    res.json(forStudent);
  } catch (e) {
    res.status(500).json({ ok: false, error: '수업 자료를 읽지 못했어요.' });
  }
});

app.get('/api/chat/history', (req, res) => {
  const studentNo = parseStudentNo(req.query.studentNo);
  if (!studentNo) return res.status(400).json({ error: '학생 번호가 올바르지 않아요.' });
  const rec = logs.get(studentNo);
  res.json({
    firstMessage: FIRST_MESSAGE,
    messages: rec.messages.map((m) => ({ role: m.role, text: m.text, guard: m.guard })),
    remaining: Math.max(safety.MAX_TURNS - rec.count, 0),
    max: safety.MAX_TURNS,
    stopped: rec.stopped
  });
});

const inFlight = new Set();

app.post('/api/chat', async (req, res) => {
  const studentNo = parseStudentNo(req.body && req.body.studentNo);
  if (!studentNo) return res.status(400).json({ error: '학생 번호가 올바르지 않아요.' });
  const message = req.body && typeof req.body.message === 'string' ? req.body.message.trim() : '';

  if (inFlight.has(studentNo)) {
    return res.status(429).json({ error: 'AI 답을 기다리는 중이에요. 잠시만 기다려 줘.' });
  }

  let materials;
  try {
    materials = loadMaterials();
  } catch (e) {
    return res.status(500).json({ error: '수업 자료를 읽지 못했어요.' });
  }

  const rec = logs.touch(studentNo);
  const now = new Date().toISOString();

  // 위험 신호로 멈춘 대화는 AI에게 보내지 않고 같은 안내를 다시 준다
  let blocked = rec.stopped
    ? { guard: 'risk', message: safety.MESSAGES.risk, repeat: true }
    : safety.checkMessage(message, materials.safety || {});
  if (!blocked && rec.count >= safety.MAX_TURNS) {
    blocked = { guard: 'limit', message: safety.MESSAGES.limit };
  }

  if (blocked) {
    const studentText = blocked.guard === 'privacy' ? HIDDEN_PRIVACY_TEXT : blocked.guard === 'length' ? '' : message;
    if (studentText) {
      rec.messages.push({ role: 'student', text: studentText, at: now, blocked: blocked.guard });
    }
    rec.messages.push({ role: 'guard', guard: blocked.guard, text: blocked.message, at: now });
    rec.guards.push({ guard: blocked.guard, at: now });
    if (!blocked.repeat && safety.countsTowardLimit(blocked.guard)) rec.count += 1;
    if (blocked.guard === 'risk') {
      rec.stopped = true;
      if (!blocked.repeat) rec.alerts.push({ at: now, text: message, handled: false });
    }
    logs.save();
    return res.json({
      blocked: true,
      guard: blocked.guard,
      message: blocked.message,
      studentText,
      remaining: Math.max(safety.MAX_TURNS - rec.count, 0),
      stopped: rec.stopped
    });
  }

  const history = rec.messages
    .filter((m) => (m.role === 'student' && !m.blocked) || m.role === 'ai')
    .map((m) => ({ role: m.role === 'ai' ? 'assistant' : 'user', content: m.text }));

  inFlight.add(studentNo);
  try {
    const reply = await ai.getReply({
      mode: AI_MODE,
      article: materials.article,
      history,
      message,
      aiTurns: rec.aiTurns
    });
    rec.messages.push({ role: 'student', text: message, at: now });
    rec.messages.push({ role: 'ai', text: reply, at: new Date().toISOString() });
    rec.count += 1;
    rec.aiTurns += 1;
    logs.save();
    res.json({
      blocked: false,
      reply,
      remaining: Math.max(safety.MAX_TURNS - rec.count, 0),
      stopped: false
    });
  } catch (e) {
    console.error('AI 호출 실패:', e.message);
    res.status(502).json({ error: 'AI가 지금 대답하지 못해요. 잠시 뒤에 다시 보내 줘.' });
  } finally {
    inFlight.delete(studentNo);
  }
});

app.listen(PORT, () => {
  console.log(`서버가 켜졌어요: http://localhost:${PORT} (AI_MODE=${AI_MODE})`);
});
