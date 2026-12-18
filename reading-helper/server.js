require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const safety = require('./safety');
const logs = require('./logs');
const ai = require('./ai');
const dialog = require('./dialog');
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
    // 안전장치·대화 규칙 단어 목록은 학생에게 보내지 않는다. 입력창 검사용 비속어 목록만 예외
    const { safety: lists, dialog: _dialog, ...forStudent } = loadMaterials();
    forStudent.safety = { abuseWords: (lists && lists.abuseWords) || [] };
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

// 교사 화면이 위험 신호 알림을 가져가는 주소 (확인하지 않은 것만, 번호로만 구분)
app.get('/api/teacher/alerts', (req, res) => {
  res.json({ alerts: logs.unhandledAlerts() });
});

app.get('/api/teacher/students', (req, res) => {
  res.json({ students: logs.studentList() });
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
    // 비속어로 막힌 글은 저장하지 않고 막힌 횟수만 남긴다
    const keepText = blocked.guard !== 'abuse';
    const studentText = blocked.guard === 'privacy' ? HIDDEN_PRIVACY_TEXT : blocked.guard === 'length' || !keepText ? '' : message;
    if (studentText) {
      rec.messages.push({ role: 'student', text: studentText, at: now, blocked: blocked.guard });
    }
    if (keepText) rec.messages.push({ role: 'guard', guard: blocked.guard, text: blocked.message, at: now });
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

  const send = (reply, cls, counted, gated) => {
    rec.messages.push({ role: 'student', text: message, at: now, ...(gated ? { blocked: cls } : {}) });
    rec.messages.push({ role: 'ai', text: reply, cls, at: new Date().toISOString(), ...(gated ? { gate: true } : {}) });
    if (counted) rec.count += 1;
    logs.save();
    res.json({
      blocked: false,
      reply,
      cls,
      remaining: Math.max(safety.MAX_TURNS - rec.count, 0),
      stopped: false
    });
  };

  // mock 모드: 규칙 기반 대화 엔진(dialog.js)이 학생 말을 보고 답한다
  if (AI_MODE !== 'real') {
    const out = dialog.handle(rec, message, materials, now);
    return send(out.reply, out.cls, out.counted, false);
  }

  // real 모드: 수업 외 말과 "모르겠어"만 있는 말은 AI에게 보내지 않는다
  const gated = dialog.gate(rec, message, materials, now);
  if (gated) return send(gated.reply, gated.cls, false, true);

  const history = rec.messages
    .filter((m) => (m.role === 'student' && !m.blocked) || (m.role === 'ai' && !m.gate))
    .map((m) => ({ role: m.role === 'ai' ? 'assistant' : 'user', content: m.text }));

  inFlight.add(studentNo);
  try {
    const reply = await ai.getReply({
      article: materials.article,
      history,
      message,
      aiTurns: rec.aiTurns
    });
    rec.aiTurns += 1;
    send(reply, 'ai', true, false);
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
