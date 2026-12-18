// 규칙 기반 대화 엔진. 학생 말을 분류하고, 학생별 대화 상태를 보고 다음 질문을 고른다.
// 문장과 단어는 모두 data/materials.json 의 dialog 에 있다. (이 파일은 규칙만 가진다)
// 개인정보·비속어·위험 신호·10회 제한은 safety.js 와 server.js 가 이 엔진보다 먼저 처리한다.

// 10번 횟수에 포함하지 않는 분류
const NOT_COUNTED = ['offtopic', 'mood', 'unsure'];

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

// ---------- 학생별 대화 상태 (logs.json 의 학생 기록 안 dialog) ----------

function ensure(rec) {
  if (!rec.dialog) rec.dialog = {};
  const d = rec.dialog;
  if (!d.stance) d.stance = '모름';
  const lists = ['stanceHistory', 'aspects', 'persons', 'asked', 'turns'];
  lists.forEach((k) => { if (!Array.isArray(d[k])) d[k] = []; });
  if (!d.hints || typeof d.hints !== 'object') d.hints = {};
  const nums = ['hintsUsed', 'offtopicStreak', 'maxOfftopicStreak', 'genericIdx'];
  nums.forEach((k) => { if (typeof d[k] !== 'number') d[k] = 0; });
  const flags = ['evidence', 'usedAssertion', 'otherView', 'changeAsked', 'closing'];
  flags.forEach((k) => { if (typeof d[k] !== 'boolean') d[k] = false; });
  if (d.currentQ === undefined) d.currentQ = null;
  if (d.lastAck === undefined) d.lastAck = null;
  return d;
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

// 지금 질문에 답할 때 나올 만한 단어. 질문 전(OPEN)에는 없고, 생각 변화 질문('CH')은 아무 답이나 통과한다.
function answerSpec(d, dlg) {
  if (d && d.currentQ === 'CH') return { any: true, words: [] };
  const q = d && dlg.questions[d.currentQ];
  if (!q) return { any: false, words: [] };
  return { any: !!q.answerAny, words: q.answerWords || [] };
}

// 위에서부터 먼저 맞는 것: offtopic > mood > askAI > factQ > unsure > change > opinion
// offtopic 판단 순서
//  ① offTopicWords·foodWords 가 있으면 offtopic
//  ② topicWords 나 지금 질문의 answerWords 가 있으면 offtopic 아님
//  ③ 그 밖에 minOpinionLength 글자 이상이면 offtopic 아님(opinion)
//  ④ 그보다 짧으면 unsure (힌트를 준다)
// 기분·모르겠다·질문처럼 뜻이 분명한 말은 각자의 분류로 간다.
function classify(text, m, d) {
  const dlg = m.dialog;
  if (hasAny(text, dlg.offTopicWords) || hasAny(text, dlg.foodWords)) return 'offtopic';

  const spec = answerSpec(d, dlg);
  const answers = spec.any || hasAny(text, spec.words);
  const hasTopic = hasAny(text, dlg.topicWords);
  const mood = hasAny(text, dlg.moodWords) && !hasAny(text, issueWords(m)) && !hasAny(text, spec.words);
  const ask = hasAny(text, dlg.askAIWords);
  const asking = /[?？]/.test(text) || hasAny(text, dlg.factQ.questionWords);
  const fact = asking && hasTopic;
  const unsure = hasAny(text, dlg.unsureWords) || isFillerOnly(text, dlg.unsureOnlyWords);
  const change = hasAny(text, dlg.changeWords);

  if (mood) return 'mood';
  if (ask) return 'askAI';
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
  return allSentences(m.article).some((s) => longestCommon(t, lettersOnly(s)) >= ev.minOverlap);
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

// ---------- 2. 학생 말에서 상태 읽기 ----------

function detectStance(text, dlg) {
  const hit = dlg.stanceWords.find((s) => hasAny(text, s.words));
  return hit ? hit.stance : null;
}

// 의견·생각 변화 말에서만 호출한다. 새로 드러난 것들을 돌려준다.
function absorb(d, text, m) {
  const dlg = m.dialog;
  const turn = d.turns.length;
  const found = { newStance: null, newAspects: [], newPersons: [], cited: false };

  const stance = detectStance(text, dlg);
  if (stance && stance !== d.stance) {
    if (d.stance === '모름') found.newStance = stance;
    d.stance = stance;
    d.stanceHistory.push({ stance, turn });
  }
  (m.aspects || []).forEach((a) => {
    if (hasAny(text, a.keywords) && !d.aspects.includes(a.id)) {
      d.aspects.push(a.id);
      found.newAspects.push(a);
    }
  });
  dlg.persons.forEach((p) => {
    if (hasAny(text, p.words) && !d.persons.includes(p.name)) {
      d.persons.push(p.name);
      found.newPersons.push(p.name);
    }
  });
  found.cited = citesArticle(text, m);
  if (found.cited) d.evidence = true;
  if (hasAny(text, (m.wordLists || {}).assertion)) d.usedAssertion = true;
  if (hasAny(text, (m.wordLists || {}).otherView)) d.otherView = true;
  return found;
}

// ---------- 4. 받아 주는 말 ----------

function chooseAck(d, found, dlg) {
  const acks = dlg.acks;
  const picks = [];
  if (found.newStance) picks.push({ key: 'stance', text: acks.stance[found.newStance] });
  if (found.newAspects.length) picks.push({ key: 'aspect', text: fill(acks.aspect, { aspect: found.newAspects[0].name }) });
  if (found.newPersons.length) picks.push({ key: 'person', text: fill(acks.person, { person: found.newPersons[0] }) });
  if (found.cited) picks.push({ key: 'evidence', text: acks.evidence });

  // 같은 틀을 연속으로 쓰지 않는다
  let pick = picks.find((p) => p.key !== d.lastAck);
  if (!pick) {
    const n = acks.generic.length;
    for (let i = 1; i <= n; i += 1) {
      const idx = (d.genericIdx + i) % n;
      if (`generic${idx}` !== d.lastAck) {
        d.genericIdx = idx;
        pick = { key: `generic${idx}`, text: acks.generic[idx] };
        break;
      }
    }
  }
  d.lastAck = pick.key;
  return pick.text;
}

// ---------- 5. 다음 질문 고르기 ----------

function conditionMet(id, d, rules) {
  switch (id) {
    case 'Q1': return !d.evidence;
    case 'Q2': return d.persons.length === 0 || (d.persons.length === 1 && d.persons[0] === rules.q2OnlyPerson);
    case 'Q3': return !rules.q3Persons.some((p) => d.persons.includes(p));
    case 'Q4': return d.stance === '찬성' && d.usedAssertion;
    case 'Q5': return !rules.q5Aspects.some((a) => d.aspects.includes(a));
    case 'Q8': return !d.otherView;
    default: return false;
  }
}

function isFinished(d, dlg) {
  return d.asked.includes(dlg.closing[dlg.closing.length - 1]);
}

function pickNext(d, dlg) {
  if (isFinished(d, dlg)) return null;
  const ids = d.closing
    ? dlg.closing.slice()
    : dlg.priority.filter((id) => conditionMet(id, d, dlg.rules)).concat(dlg.closing);
  return ids.find((id) => !d.asked.includes(id)) || null;
}

function askNext(d, dlg) {
  const id = pickNext(d, dlg);
  if (!id) return dlg.reactions.done;
  d.asked.push(id);
  d.currentQ = id;
  return dlg.questions[id].text;
}

function join(...parts) {
  return parts.filter(Boolean).join(' ');
}

// ---------- 힌트 ----------

// 지금 질문. 첫 질문 전이면 opening, 생각 변화 질문('CH')은 힌트가 없다.
function currentQuestion(d, dlg) {
  if (d.currentQ === null) return { id: 'OPEN', text: dlg.opening.question, hints: dlg.opening.hints };
  if (dlg.questions[d.currentQ]) return { id: d.currentQ, ...dlg.questions[d.currentQ] };
  return { id: d.currentQ, text: dlg.reactions.change, hints: [] };
}

function useHint(d, q, level) {
  const used = d.hints[q.id] || 0;
  if (used < level) {
    d.hints[q.id] = level;
    d.hintsUsed += 1;
  }
}

// ---------- 3. 분류별 반응 ----------

function respond(d, cls, message, m) {
  const dlg = m.dialog;
  const r = dlg.reactions;

  if (cls === 'offtopic') return r.offtopic;

  if (cls === 'mood') {
    const q = currentQuestion(d, dlg);
    if (q.hints.length) useHint(d, q, 1);
    return join(r.mood, q.hints[0] || q.text);
  }

  if (cls === 'askAI') return join(r.askAI, askNext(d, dlg));

  if (cls === 'factQ') {
    const s = findSentence(message, m);
    return join(s ? fill(r.factFound, { sentence: s }) : r.factNotFound, askNext(d, dlg));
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
  if (cls === 'change' && !d.changeAsked && !isFinished(d, dlg)) {
    d.changeAsked = true;
    d.closing = true;
    d.currentQ = 'CH';
    return r.change;
  }
  return join(chooseAck(d, found, dlg), askNext(d, dlg));
}

// mock 모드: 학생 말에 대한 답을 만든다. { cls, reply, counted }
function handle(rec, message, materials, now) {
  const d = ensure(rec);
  const cls = classify(message, materials, d);
  recordTurn(d, cls, now || new Date().toISOString());
  const reply = respond(d, cls, message, materials);
  return { cls, reply, counted: countsTowardLimit(cls) };
}

// real 모드: AI에게 보내기 전 검사. 막으면 { cls, reply }, 통과하면 null.
function gate(rec, message, materials, now) {
  const d = ensure(rec);
  const dlg = materials.dialog;
  const cls = classify(message, materials, d);
  recordTurn(d, cls, now || new Date().toISOString());
  if (cls === 'offtopic') return { cls, reply: dlg.reactions.offtopic };
  if (cls === 'unsure' && !hasAny(message, dlg.topicWords)) return { cls, reply: dlg.reactions.unsureGate };
  if (cls === 'opinion' || cls === 'change') absorb(d, message, materials);
  return null;
}

module.exports = { classify, handle, gate, ensure, countsTowardLimit, NOT_COUNTED };
