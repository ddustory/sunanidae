// 규칙 기반 대화 엔진 (물음이). 학생 말을 분류하고, 학생별 대화 상태를 보고 다음 질문을 고른다.
// 문장과 단어는 모두 data/materials.json 의 dialog 에 있다. (이 파일은 규칙만 가진다)
//
// 물음이의 태도: 가치중립. 어느 쪽이 맞는지 말하지 않고, 학생을 어느 방향으로 끌고 가지 않는다.
// 질문 순서: ① 처음에 어떻게 읽었는지 → ② 생각의 근거가 된 기사 부분 → ③ 숫자·사람의 말·표현을 다시 살펴보기
// 힌트는 답을 알려 주지 않고, "어디를 다시 보면 좋을지"만 작게 가리킨다.
// 개인정보·비속어·위험 신호·횟수 제한은 safety.js 와 server.js 가 이 엔진보다 먼저 처리한다.

// 모든 말이 횟수에 들어간다 (모르겠어·딴소리도 한 번으로 센다)
const NOT_COUNTED = [];

const CURIOUS_QUESTIONS = ['EVID', 'SRC', 'OPP', 'CH'];

function strip(text) {
  return String(text).toLowerCase().replace(/\s+/g, '');
}

function hasAny(text, words) {
  const n = strip(text);
  return (words || []).some((w) => n.includes(strip(w)));
}

function fill(template, vars) {
  return template.replace(/\{(\w+)\}/g, (_, k) => vars[k]);
}

function lettersOnly(text) {
  return strip(text).replace(/[^\p{L}\p{N}]/gu, '');
}

function countsTowardLimit(cls) {
  return !NOT_COUNTED.includes(cls);
}

function join(...parts) {
  return parts.filter(Boolean).join(' ');
}

// ---------- 학생별 대화 상태 (logs.json 의 학생 기록 안 dialog) ----------

function ensure(rec) {
  if (!rec.dialog) rec.dialog = {};
  const d = rec.dialog;
  if (!d.stance) d.stance = '모름';
  const lists = ['stanceHistory', 'aspects', 'persons', 'asked', 'turns', 'said'];
  lists.forEach((k) => { if (!Array.isArray(d[k])) d[k] = []; });
  if (!d.hints || typeof d.hints !== 'object') d.hints = {};
  const nums = ['hintsUsed', 'offtopicStreak', 'maxOfftopicStreak', 'genericIdx', 'follow', 'concretizeIdx'];
  nums.forEach((k) => { if (typeof d[k] !== 'number') d[k] = 0; });
  const flags = ['evidence', 'usedAssertion', 'otherView', 'changeAsked', 'closed'];
  flags.forEach((k) => { if (typeof d[k] !== 'boolean') d[k] = false; });
  if (!d.currentQ) d.currentQ = 'OPEN';
  if (d.lastNum === undefined) d.lastNum = null;
  if (d.qText === undefined) d.qText = null;
  return d;
}

// 예전 기록(질문 번호가 다른 대화)도 이어서 쓸 수 있게 맞춘다
function sync(d, dlg) {
  if (d.currentQ !== 'CH' && !dlg.questions[d.currentQ]) d.currentQ = 'OPEN';
  d.asked = d.asked.filter((id) => dlg.questions[id]);
  if (!d.asked.includes('OPEN')) d.asked.unshift('OPEN');
  if (!d.qText) d.qText = questionText(d, dlg, d.currentQ);
}

function recordTurn(d, cls, now) {
  d.turns.push({ n: d.turns.length + 1, cls, at: now });
  if (cls === 'offtopic') {
    d.offtopicStreak += 1;
    d.maxOfftopicStreak = Math.max(d.maxOfftopicStreak, d.offtopicStreak);
  } else {
    d.offtopicStreak = 0;
  }
}

// ---------- 1. 학생 말 분류 ----------

function issueWords(m) {
  const out = [];
  (m.aspects || []).forEach((a) => out.push(...a.keywords));
  (m.stakeholders || []).forEach((s) => out.push(...s.keywords));
  (m.personas || []).forEach((p) => out.push(p.name));
  return out;
}

function isFillerOnly(text, words) {
  const t = lettersOnly(text);
  return t.length > 0 && (words || []).some((w) => strip(w) === t);
}

// 지금 질문에 답할 때 나올 만한 단어. 첫 질문과 생각 변화 질문('CH')은 아무 답이나 통과한다.
function answerSpec(d, dlg) {
  if (d && d.currentQ === 'CH') return { any: true, words: [] };
  const q = d && dlg.questions[d.currentQ];
  if (!q) return { any: false, words: [] };
  return { any: !!q.answerAny, words: q.answerWords || [] };
}

// 위에서부터 먼저 맞는 것: offtopic > mood > askAI > unsure(말) > factQ > unsure > change > opinion
function classify(text, m, d) {
  const dlg = m.dialog;
  if (hasAny(text, dlg.offTopicWords) || hasAny(text, dlg.foodWords)) return 'offtopic';

  const spec = answerSpec(d, dlg);
  const answers = spec.any || hasAny(text, spec.words);
  const hasTopic = hasAny(text, dlg.topicWords);
  const mood = hasAny(text, dlg.moodWords) && !hasAny(text, issueWords(m)) && !hasAny(text, spec.words);
  const ask = hasAny(text, dlg.askAIWords);
  const asking = hasAny(text, dlg.factQ.questionWords);
  const fact = asking && hasTopic;
  const unsureWord = hasAny(text, dlg.unsureWords);
  const unsure = unsureWord || isFillerOnly(text, dlg.unsureOnlyWords);
  const change = hasAny(text, dlg.changeWords);

  if (mood) return 'mood';
  if (ask) return 'askAI';
  // "기사에서? 잘 모르겠는데"처럼 물음표만 있고 모르겠다는 말은 질문이 아니라 막힌 것이다
  if (unsureWord && !asking) return 'unsure';
  if (fact) return 'factQ';
  if (unsure) return 'unsure';
  if (change) return 'change';
  if (!hasTopic && !answers && Array.from(lettersOnly(text)).length < dlg.minOpinionLength) return 'unsure';
  return 'opinion';
}

// ---------- 기사 문장 ----------

function bodySentences(article) {
  const out = [];
  (article.body || []).forEach((p) => {
    p.split(/(?<=[.!?])\s+/).forEach((s) => {
      if (s.trim()) out.push(s.trim());
    });
  });
  return out;
}

function allSentences(article) {
  return [article.title, article.subtitle].filter(Boolean).concat(bodySentences(article));
}

function longestCommon(a, b) {
  let best = 0;
  let prev = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i += 1) {
    const cur = new Array(b.length + 1).fill(0);
    for (let j = 1; j <= b.length; j += 1) {
      if (a[i - 1] === b[j - 1]) {
        cur[j] = prev[j - 1] + 1;
        if (cur[j] > best) best = cur[j];
      }
    }
    prev = cur;
  }
  return best;
}

// 학생이 기사 문장을 근거로 들었는가: "기사에서" 같은 말, 또는 기사 문장과 길게 겹치는 표현
function citesArticle(text, m) {
  const ev = m.dialog.evidence;
  if (hasAny(text, ev.cues)) return true;
  const t = lettersOnly(text);
  const sentences = allSentences(m.article).map(lettersOnly);
  if (sentences.some((s) => longestCommon(t, s) >= ev.minOverlap)) return true;
  // 따옴표로 인용한 말이 기사 문장과 조금이라도 겹치면 근거로 본다
  const quoted = String(text).match(/["“”'‘’「」『』][^"“”'‘’「」『』]{3,}["“”'‘’「」『』]/g) || [];
  return quoted.some((q) => sentences.some((s) => longestCommon(lettersOnly(q), s) >= ev.quoteOverlap));
}

// "산사태는" -> "산사태는", "산사태", 처럼 끝을 조금씩 줄인 낱말 (2글자까지)
function stems(token) {
  const chars = Array.from(token);
  const out = [];
  for (let cut = 0; chars.length - cut >= 2; cut += 1) out.push(chars.slice(0, chars.length - cut).join(''));
  return out;
}

function findSentence(question, m) {
  const f = m.dialog.factQ;
  const stop = (f.stopWords || []).map(strip);
  const tokens = question.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((t) => Array.from(t).length >= 2);
  const wantsNumber = hasAny(question, f.quantityWords);

  let best = null;
  let bestScore = 0;
  bodySentences(m.article).forEach((s) => {
    const sn = strip(s);
    let score = 0;
    tokens.forEach((t) => {
      for (const st of stems(t)) {
        if (stop.includes(st)) break;
        if (sn.includes(st)) {
          score += Array.from(st).length;
          break;
        }
      }
    });
    if (score > 0 && wantsNumber && /\d/.test(s)) score += 3;
    if (score > bestScore) {
      best = s;
      bestScore = score;
    }
  });
  return bestScore >= f.minScore ? best : null;
}

// ---------- 2. 학생 말에서 상태 읽기 (교사 화면 기록용) ----------

// 조건부 말이 있으면 조건부. 찬성·반대가 같이 있으면 먼저 나온 쪽을 학생 입장으로 본다.
function detectStance(text, dlg) {
  let body = strip(text);
  (dlg.stanceIgnore || []).forEach((w) => { body = body.split(strip(w)).join(' '); });
  const hits = dlg.stanceWords
    .map((s) => ({ stance: s.stance, pos: Math.min(...s.words.map((w) => { const i = body.indexOf(strip(w)); return i < 0 ? Infinity : i; })) }))
    .filter((h) => h.pos !== Infinity);
  if (!hits.length) return null;
  const cond = hits.find((h) => h.stance === '조건부');
  if (cond) return cond.stance;
  hits.sort((a, b) => a.pos - b.pos);
  return hits[0].stance;
}

// 의견·생각 변화 말에서만 호출한다. 이 말에서 드러난 것들을 돌려준다.
function absorb(d, text, m) {
  const dlg = m.dialog;
  const turn = d.turns.length;
  const found = { cited: false, persons: [] };

  const stance = detectStance(text, dlg);
  if (stance && stance !== d.stance) {
    d.stance = stance;
    d.stanceHistory.push({ stance, turn });
  }
  (m.aspects || []).forEach((a) => {
    if (hasAny(text, a.keywords) && !d.aspects.includes(a.id)) d.aspects.push(a.id);
  });
  dlg.persons.forEach((p) => {
    if (!hasAny(text, p.words)) return;
    found.persons.push(p.name);
    if (!d.persons.includes(p.name)) d.persons.push(p.name);
  });
  found.cited = citesArticle(text, m);
  if (found.cited) d.evidence = true;
  if (hasAny(text, (m.wordLists || {}).assertion)) d.usedAssertion = true;
  if (hasAny(text, (m.wordLists || {}).otherView)) d.otherView = true;
  return found;
}

// ---------- 3. 학생 말을 그대로 비춰 주는 말 (평가하지 않는다) ----------

// 첫 문장 조각을 따옴표 안에 넣어 보여 준다
function firstClause(text) {
  const piece = String(text).split(/[.?!\n]/).map((s) => s.trim()).find(Boolean) || String(text).trim();
  const chars = Array.from(piece);
  return chars.length > 28 ? `${chars.slice(0, 28).join('')}…` : piece;
}

function findNumber(text) {
  const hit = String(text).match(/\d[\d,.]*\s?(?:%|퍼센트|건|곳|명|GW|도|톤|조|ha|mm)?/i);
  return hit ? hit[0].trim() : null;
}

function genericAck(d, dlg) {
  const list = dlg.acks.generic;
  d.genericIdx = (d.genericIdx + 1) % list.length;
  return list[d.genericIdx];
}

function ackFor(d, message, found, dlg) {
  const a = dlg.acks;
  switch (d.currentQ) {
    case 'OPEN':
      return fill(a.first, { quote: firstClause(message) });
    case 'EVID': {
      const num = findNumber(message);
      if (num) {
        d.lastNum = num;
        return fill(a.number, { num });
      }
      return found.cited ? a.cited : genericAck(d, dlg);
    }
    case 'SRC':
      return found.persons.length ? fill(a.person, { person: found.persons[0] }) : genericAck(d, dlg);
    case 'ABSENT':
      return found.persons.length ? fill(a.people, { person: found.persons[0] }) : genericAck(d, dlg);
    case 'EXPR':
      return fill(a.read, { quote: firstClause(message) });
    default:
      return genericAck(d, dlg);
  }
}

// ---------- 4. 다음 질문 ----------

function questionText(d, dlg, id) {
  const q = dlg.questions[id];
  if (!q) return '';
  return id === 'SRC' && d.lastNum && q.textNumber ? fill(q.textNumber, { num: d.lastNum }) : q.text;
}

function askNext(d, dlg) {
  const id = dlg.flow.find((x) => !d.asked.includes(x));
  if (!id) {
    d.closed = true;
    return dlg.reactions.closing;
  }
  d.asked.push(id);
  d.currentQ = id;
  d.follow = 0;
  d.qText = questionText(d, dlg, id);
  return d.qText;
}

function isVague(text, m, d) {
  const p = m.dialog.probe;
  const short = Array.from(lettersOnly(text)).length < p.vagueMaxLength;
  const direct = hasAny(text, answerSpec(d, m.dialog).words);
  return short && !direct && !citesArticle(text, m) && !hasAny(text, (m.wordLists || {}).reason);
}

// ---------- 5. 힌트 ----------

function currentQuestion(d, dlg) {
  if (d.currentQ === 'CH') return { id: 'CH', text: d.qText, hints: [] };
  return { id: d.currentQ, ...dlg.questions[d.currentQ], text: d.qText };
}

function useHint(d, q, level) {
  const used = d.hints[q.id] || 0;
  if (used < level) {
    d.hints[q.id] = level;
    d.hintsUsed += 1;
  }
}

// ---------- 6. 분류별 반응 ----------

function respond(d, cls, message, m, opts) {
  const dlg = m.dialog;
  const r = dlg.reactions;

  if (d.closed) return r.done;

  // 마지막 한 번: 말을 받고 마무리한다
  if (opts && opts.last) {
    if (cls === 'opinion' || cls === 'change') {
      absorb(d, message, m);
      d.said.push({ n: d.turns.length, text: message.trim() });
    }
    d.closed = true;
    return r.closing;
  }

  if (cls === 'offtopic') return join(r.backToQ, d.qText);
  if (cls === 'mood') return join(r.moodBack, d.qText);
  if (cls === 'askAI') return join(r.askAI, askNext(d, dlg));

  if (cls === 'factQ') {
    const s = findSentence(message, m);
    return join(s ? fill(r.factFound, { sentence: s }) : r.factNotFound, r.factBack, d.qText);
  }

  if (cls === 'unsure') {
    const q = currentQuestion(d, dlg);
    const used = d.hints[q.id] || 0;
    const limit = Math.min(2, q.hints.length);
    if (used < limit) {
      useHint(d, q, used + 1);
      return q.hints[used];
    }
    return join(r.unsureBridge, askNext(d, dlg));
  }

  // opinion, change
  const found = absorb(d, message, m);
  d.said.push({ n: d.turns.length, text: message.trim() });

  if (cls === 'change' && !d.changeAsked && d.currentQ !== 'LOOK') {
    d.changeAsked = true;
    d.currentQ = 'CH';
    d.qText = r.change;
    return r.change;
  }

  const canProbe = d.currentQ !== 'CH' && d.currentQ !== 'LOOK';
  if (canProbe && d.follow < dlg.probe.maxFollow && isVague(message, m, d)) {
    d.follow += 1;
    d.turns[d.turns.length - 1].follow = 'concretize';
    const text = dlg.probe.concretize[d.concretizeIdx % dlg.probe.concretize.length];
    d.concretizeIdx += 1;
    return text;
  }

  const ack = ackFor(d, message, found, dlg);
  const next = askNext(d, dlg);
  return d.closed ? next : join(ack, next);
}

// 학생 화면 챗봇 표정: 딴소리·기분 → point, 모르겠다(힌트) → hint, 근거를 되묻는 질문 → curious, 그 밖 → basic
function faceOfClass(cls) {
  if (cls === 'offtopic' || cls === 'mood') return 'point';
  if (cls === 'unsure') return 'hint';
  return 'basic';
}

function faceOf(d, cls) {
  const face = faceOfClass(cls);
  if (face !== 'basic') return face;
  if (d.closed) return 'basic';
  const last = d.turns[d.turns.length - 1];
  return (last && last.follow) || CURIOUS_QUESTIONS.includes(d.currentQ) ? 'curious' : 'basic';
}

// mock 모드: 학생 말에 대한 답을 만든다. opts.last 는 마지막으로 보낼 수 있는 한 번.
function handle(rec, message, materials, now, opts) {
  const d = ensure(rec);
  sync(d, materials.dialog);
  const cls = classify(message, materials, d);
  recordTurn(d, cls, now || new Date().toISOString());
  const reply = respond(d, cls, message, materials, opts);
  return { cls, reply, counted: countsTowardLimit(cls), face: faceOf(d, cls) };
}

// real 모드: AI에게 보내기 전 검사. 막으면 { cls, reply }, 통과하면 null.
function gate(rec, message, materials, now) {
  const d = ensure(rec);
  sync(d, materials.dialog);
  const dlg = materials.dialog;
  const cls = classify(message, materials, d);
  recordTurn(d, cls, now || new Date().toISOString());
  if (cls === 'offtopic') return { cls, reply: dlg.reactions.offtopic };
  if (cls === 'unsure' && !hasAny(message, dlg.topicWords)) return { cls, reply: dlg.reactions.unsureGate };
  if (cls === 'opinion' || cls === 'change') absorb(d, message, materials);
  return null;
}

module.exports = { classify, handle, gate, ensure, countsTowardLimit, faceOfClass, NOT_COUNTED };
