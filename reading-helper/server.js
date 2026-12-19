require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const safety = require('./safety');
const logs = require('./logs');
const ai = require('./ai');
const dialog = require('./dialog');
const teacherData = require('./teacher-data');
const crypto = require('crypto');
const { FIRST_MESSAGE } = require('./prompts');

const app = express();
const PORT = process.env.PORT || 3000;
const AI_MODE = process.env.AI_MODE || 'mock';
const MATERIALS_FILE = path.join(__dirname, 'data', 'materials.json');
const HIDDEN_PRIVACY_TEXT = '(개인정보가 있어 가렸어요)';
const MAX_REFLECTION = 1000;
const MAX_SUMMARY = 500;

app.use(express.json());

// 교사 전용 구역(/api/teacher/*, teacher.html·js·css): 학생이 열 수 없게 static 보다 먼저 검사한다
function isTeacherPath(rawPath) {
  let p = rawPath;
  try {
    p = decodeURIComponent(rawPath);
  } catch (e) {
    return true;
  }
  p = path.posix.normalize('/' + p.replace(/\\/g, '/')).toLowerCase();
  return p.startsWith('/api/teacher') || /^\/teacher[^/]*$/.test(p);
}

function sameText(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function isLoopback(req) {
  const ip = req.socket.remoteAddress || '';
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

// TEACHER_PASSWORD 가 .env 에 있으면 비밀번호(아이디는 teacher)로, 없으면 이 서버를 켠 컴퓨터에서만 열린다
function teacherGuard(req, res, next) {
  if (!isTeacherPath(req.path)) return next();
  const password = process.env.TEACHER_PASSWORD;
  if (password) {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');
    if (scheme === 'Basic' && token) {
      const decoded = Buffer.from(token, 'base64').toString('utf8');
      const i = decoded.indexOf(':');
      if (i >= 0 && sameText(decoded.slice(0, i), 'teacher') && sameText(decoded.slice(i + 1), password)) return next();
    }
    res.set('WWW-Authenticate', 'Basic realm="teacher", charset="UTF-8"');
    return res.status(401).send('교사만 접근할 수 있습니다.');
  }
  if (isLoopback(req)) return next();
  return res.status(403).send('교사 화면은 서버를 실행한 컴퓨터에서만 열 수 있습니다.');
}
app.use(teacherGuard);
app.use(express.static(path.join(__dirname, 'public')));


function loadMaterials() {
  return JSON.parse(fs.readFileSync(MATERIALS_FILE, 'utf8'));
}

function parseStudentNo(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1000 && n <= 9999 ? n : null;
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
  if (!studentNo) return res.status(400).json({ error: '번호가 올바르지 않아요.' });
  const rec = logs.get(studentNo);
  res.json({
    firstMessage: FIRST_MESSAGE,
    messages: rec.messages.map((m) => ({
      role: m.role,
      text: m.text,
      guard: m.guard,
      face: m.role === 'ai' ? m.face || dialog.faceOfClass(m.cls) : undefined
    })),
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
  try {
    res.json(teacherData.buildList(loadMaterials()));
  } catch (e) {
    console.error('교사 목록 만들기 실패:', e.message);
    res.status(500).json({ error: '학생 목록을 만들지 못했어요.' });
  }
});

app.get('/api/teacher/students/:no', (req, res) => {
  const no = parseStudentNo(req.params.no);
  if (!no) return res.status(400).json({ error: '학생 번호가 올바르지 않아요.' });
  const rec = logs.entries().find(([n]) => n === no);
  if (!rec) return res.status(404).json({ error: '이 번호의 기록이 없어요.' });
  try {
    res.json(teacherData.buildDetail(no, rec[1], loadMaterials()));
  } catch (e) {
    console.error('교사 상세 만들기 실패:', e.message);
    res.status(500).json({ error: '학생 기록을 분석하지 못했어요.' });
  }
});

// 학생 화면이 단계를 마칠 때마다 알리는 주소: 마친 단계의 시각(서버 시계)과 점검표 점수를 번호별로 남긴다
app.post('/api/progress', (req, res) => {
  const body = req.body || {};
  const studentNo = parseStudentNo(body.studentNo);
  if (!studentNo) return res.status(400).json({ error: '번호가 올바르지 않아요.' });
  const completed = Number(body.completed);
  if (!Number.isInteger(completed) || completed < 0 || completed > 4) {
    return res.status(400).json({ error: '단계 번호가 올바르지 않아요.' });
  }

  let materials;
  try {
    materials = loadMaterials();
  } catch (e) {
    return res.status(500).json({ error: '수업 자료를 읽지 못했어요.' });
  }

  const rec = logs.touch(studentNo);
  const now = new Date().toISOString();
  if (!rec.progress) rec.progress = { steps: {}, pre: {}, post: {}, reflection: '', summary: '' };
  const p = rec.progress;
  if (!p.steps[completed]) p.steps[completed] = now;

  // 기사 읽기를 마칠 때 학생이 쓴 한두 문장 요약
  if (completed === 2 && typeof body.summary === 'string') {
    const text = body.summary.trim().slice(0, MAX_SUMMARY);
    if (safety.looksPrivate(text)) {
      p.summary = HIDDEN_PRIVACY_TEXT;
    } else {
      p.summary = text;
      if (safety.hasAny(text, (materials.safety || {}).riskWords) && !rec.alerts.some((a) => a.text === text)) {
        rec.alerts.push({ at: now, text, handled: false });
      }
    }
  }

  const ids = ((materials.checklist || {}).items || []).map((it) => it.id);
  const clean = {};
  if (body.answers && typeof body.answers === 'object') {
    ids.forEach((id) => {
      const v = body.answers[id];
      if (Number.isInteger(v) && v >= 1 && v <= 4) clean[id] = v;
    });
  }
  if (completed === 1 && Object.keys(clean).length) p.pre = clean;
  if (completed === 4) {
    if (Object.keys(clean).length) p.post = clean;
    if (typeof body.reflection === 'string') {
      const text = body.reflection.trim().slice(0, MAX_REFLECTION);
      if (safety.looksPrivate(text)) {
        p.reflection = HIDDEN_PRIVACY_TEXT;
      } else {
        p.reflection = text;
        if (safety.hasAny(text, (materials.safety || {}).riskWords) && !rec.alerts.some((a) => a.text === text)) {
          rec.alerts.push({ at: now, text, handled: false });
        }
      }
    }
  }
  logs.save();
  res.json({ ok: true });
});

const inFlight = new Set();

app.post('/api/chat', async (req, res) => {
  const studentNo = parseStudentNo(req.body && req.body.studentNo);
  if (!studentNo) return res.status(400).json({ error: '번호가 올바르지 않아요.' });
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

  const send = (reply, cls, counted, gated, face) => {
    rec.messages.push({ role: 'student', text: message, at: now, ...(gated ? { blocked: cls } : {}) });
    rec.messages.push({ role: 'ai', text: reply, cls, face, at: new Date().toISOString(), ...(gated ? { gate: true } : {}) });
    if (counted) rec.count += 1;
    logs.save();
    res.json({
      blocked: false,
      reply,
      cls,
      face,
      remaining: Math.max(safety.MAX_TURNS - rec.count, 0),
      stopped: false
    });
  };

  // mock 모드: 규칙 기반 대화 엔진(dialog.js)이 학생 말을 보고 답한다
  if (AI_MODE !== 'real') {
    const out = dialog.handle(rec, message, materials, now, { last: rec.count + 1 >= safety.MAX_TURNS });
    return send(out.reply, out.cls, out.counted, false, out.face);
  }

  // real 모드: 수업 외 말과 "모르겠어"만 있는 말은 AI에게 보내지 않는다
  const gated = dialog.gate(rec, message, materials, now);
  if (gated) return send(gated.reply, gated.cls, true, true, dialog.faceOfClass(gated.cls));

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
    send(reply, 'ai', true, false, 'basic');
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
