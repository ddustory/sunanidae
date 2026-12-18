// 발화 분석: 학생이 "생각 나누기"에서 보낸 문장만 모아 5개 축(1~5점)으로 계산한다.
// 단어 목록은 모두 data/materials.json 의 wordLists, aspects, stakeholders 에서 가져온다.
// 점수와 함께, 점수의 근거가 된 학생 문장과 찾은 단어 위치(형광펜)를 돌려준다.

const AXES = [
  { key: 'reason', name: '근거' },
  { key: 'fact', name: '사실·의견 구분' },
  { key: 'breadth', name: '다룬 측면의 폭' },
  { key: 'otherView', name: '다른 입장 고려' },
  { key: 'restraint', name: '표현의 절제' }
];

// 분석에서 빼는 말: 수업 외, 모르겠다는 말 (예전 기록의 hesitation 포함)
const EXCLUDED = ['offtopic', 'unsure', 'hesitation'];
// 대화 엔진까지 가지 못하고 안전장치에서 막힌 말
const GUARD_BLOCKED = ['length', 'privacy', 'abuse', 'risk', 'limit'];
const FRONT_TURNS = 3;

// ---------- 낱말 찾기 ----------

function esc(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// 겹치는 것은 먼저 시작하고 더 긴 것만 남긴다
function pickNonOverlap(list) {
  const sorted = list.slice().sort((a, b) => a.s - b.s || b.e - b.s - (a.e - a.s));
  const out = [];
  let end = -1;
  sorted.forEach((m) => {
    if (m.s >= end) {
      out.push(m);
      end = m.e;
    }
  });
  return out;
}

// 띄어쓰기는 무시하고 찾는다("다들 알지만" = "다들알지만"). standalone: 한 글자 낱말은 따로 쓰인 경우만
function wordMatches(text, words, standalone) {
  const found = [];
  (words || []).forEach((word) => {
    const chars = Array.from(String(word).replace(/\s+/g, ''));
    if (!chars.length) return;
    const body = chars.map(esc).join('\\s*');
    const single = standalone && chars.length === 1;
    const re = new RegExp(single ? `(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])` : body, 'giu');
    let m = re.exec(text);
    while (m) {
      found.push({ s: m.index, e: m.index + m[0].length, word });
      if (m[0].length === 0) re.lastIndex += 1;
      m = re.exec(text);
    }
  });
  return pickNonOverlap(found);
}

function digitMatches(text) {
  const out = [];
  const re = /\d+(?:[.,]\d+)*%?/g;
  let m = re.exec(text);
  while (m) {
    out.push({ s: m.index, e: m.index + m[0].length, word: '숫자' });
    m = re.exec(text);
  }
  return out;
}

function splitSentences(text) {
  return String(text)
    .split(/(?<=[.!?。…])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => /[\p{L}\p{N}]/u.test(s));
}

// ---------- 학생이 보낸 말 모으기 ----------

// 안전장치에서 막히지 않고 대화 엔진까지 간 학생 말을 순서대로. n 은 "N번째 발언".
function turnsOf(rec) {
  const msgs = rec.messages || [];
  const out = [];
  let n = 0;
  let used = 0;
  msgs.forEach((m, i) => {
    if (m.role !== 'student' || GUARD_BLOCKED.includes(m.blocked)) return;
    n += 1;
    const next = msgs[i + 1];
    const cls = EXCLUDED.includes(m.blocked) ? m.blocked : next && next.role === 'ai' ? next.cls : undefined;
    const excluded = EXCLUDED.includes(cls);
    out.push({ n, index: i, text: m.text, at: m.at, cls, excluded, order: excluded ? null : used++ });
  });
  return out;
}

function inspect(text, materials) {
  const wl = materials.wordLists || {};
  return {
    reason: pickNonOverlap(wordMatches(text, wl.reason).concat(digitMatches(text))),
    assertion: wordMatches(text, wl.assertion),
    otherView: wordMatches(text, wl.otherView),
    loaded: wordMatches(text, wl.loaded, true),
    aspects: (materials.aspects || []).map((a) => ({ id: a.id, name: a.name, m: wordMatches(text, a.keywords) })),
    stakeholders: (materials.stakeholders || []).map((s) => ({ name: s.name, m: wordMatches(text, s.keywords) })),
    persons: ((materials.dialog || {}).persons || []).map((p) => ({ name: p.name, hit: wordMatches(text, p.words).length > 0 }))
  };
}

// ---------- 점수 ----------

function reasonScore(pct) {
  if (pct === 0) return 1;
  if (pct <= 25) return 2;
  if (pct <= 50) return 3;
  if (pct <= 75) return 4;
  return 5;
}

const DOWN = [5, 4, 3, 2, 1]; // 개수가 늘수록 점수가 내려가는 축
const OTHER_VIEW = [1, 3, 4, 5];

function scoreSet(infos, materials) {
  const total = infos.length;
  if (total === 0) return null;

  const reasonHit = infos.filter((i) => i.reason.length > 0).length;
  const pct = reasonHit === 0 ? 0 : Math.max(1, Math.round((reasonHit / total) * 100));
  const assertionN = infos.reduce((a, i) => a + i.assertion.length, 0);
  const otherN = infos.reduce((a, i) => a + i.otherView.length, 0);
  const loadedN = infos.reduce((a, i) => a + i.loaded.length, 0);

  const aspects = materials.aspects || [];
  const coveredAspects = aspects.filter((a) => infos.some((i) => i.aspects.find((x) => x.id === a.id).m.length > 0));
  const stakeKinds = (materials.stakeholders || []).filter((s) => infos.some((i) => i.stakeholders.find((x) => x.name === s.name).m.length > 0));
  const bonus = stakeKinds.length >= 2 ? 1 : 0;

  return {
    reason: { score: reasonScore(pct), summary: `근거 단어나 숫자가 든 문장 ${reasonHit}/${total}개 (${pct}%)` },
    fact: { score: DOWN[Math.min(assertionN, 4)], summary: `단정하는 표현 ${assertionN}개` },
    breadth: {
      score: Math.min(5, Math.max(1, coveredAspects.length + bonus)),
      summary: `다룬 측면 ${coveredAspects.length}/${aspects.length}개, 이해관계자 ${stakeKinds.length}종` + (bonus ? ' (2종 이상이라 +1)' : '')
    },
    otherView: { score: OTHER_VIEW[Math.min(otherN, 3)], summary: `다른 입장 표현 ${otherN}개` },
    restraint: { score: DOWN[Math.min(loadedN, 4)], summary: `강한 표현 ${loadedN}개` }
  };
}

function scoresOnly(infos, materials) {
  const set = scoreSet(infos, materials);
  const out = {};
  AXES.forEach((a) => {
    out[a.key] = set ? set[a.key].score : null;
  });
  return out;
}

// ---------- 증거 문장 ----------

function marksFor(key, info) {
  switch (key) {
    case 'reason': return info.reason.map((m) => ({ s: m.s, e: m.e, label: m.word }));
    case 'fact': return info.assertion.map((m) => ({ s: m.s, e: m.e, label: m.word }));
    case 'otherView': return info.otherView.map((m) => ({ s: m.s, e: m.e, label: m.word }));
    case 'restraint': return info.loaded.map((m) => ({ s: m.s, e: m.e, label: m.word }));
    default: {
      const all = [];
      info.aspects.forEach((a) => a.m.forEach((m) => all.push({ s: m.s, e: m.e, label: a.name })));
      info.stakeholders.forEach((x) => x.m.forEach((m) => all.push({ s: m.s, e: m.e, label: x.name })));
      return pickNonOverlap(all);
    }
  }
}

function evidenceFor(key, infos) {
  return infos
    .map((i) => ({ turn: i.turn, part: i.part, text: i.text, marks: marksFor(key, i) }))
    .filter((e) => e.marks.length > 0);
}

// ---------- 분석 ----------

function analyze(rec, materials) {
  const turns = turnsOf(rec);
  const used = turns.filter((t) => !t.excluded);

  const infos = [];
  used.forEach((t) => {
    splitSentences(t.text).forEach((text) => {
      infos.push(Object.assign({ turn: t.n, part: t.order < FRONT_TURNS ? 'front' : 'back', text }, inspect(text, materials)));
    });
  });

  const front = infos.filter((i) => i.part === 'front');
  const back = infos.filter((i) => i.part === 'back');
  const all = scoreSet(infos, materials);

  const axes = AXES.map((a) => ({
    key: a.key,
    name: a.name,
    score: all ? all[a.key].score : null,
    summary: all ? all[a.key].summary : '분석할 문장이 없습니다',
    evidence: all ? evidenceFor(a.key, infos) : []
  }));

  const frontScores = scoresOnly(front, materials);
  const backScores = scoresOnly(back, materials);
  const change = {};
  AXES.forEach((a) => {
    change[a.key] = frontScores[a.key] !== null && backScores[a.key] !== null ? backScores[a.key] - frontScores[a.key] : null;
  });

  const aspects = (materials.aspects || []).map((a) => {
    const hit = infos.find((i) => i.aspects.find((x) => x.id === a.id).m.length > 0);
    return { id: a.id, name: a.name, covered: !!hit, firstTurn: hit ? hit.turn : null };
  });
  const stakeholders = (materials.stakeholders || []).map((s) => ({
    name: s.name,
    covered: infos.some((i) => i.stakeholders.find((x) => x.name === s.name).m.length > 0)
  }));

  // 측면과 사람이 처음 나온 발언 순서 (같은 발언이면 측면 먼저)
  const mentions = [];
  aspects.forEach((a, idx) => {
    if (a.covered) mentions.push({ kind: 'aspect', name: a.name, turn: a.firstTurn, order: idx });
  });
  ((materials.dialog || {}).persons || []).forEach((p, idx) => {
    const hit = infos.find((i) => i.persons.find((x) => x.name === p.name).hit);
    if (hit) mentions.push({ kind: 'person', name: p.name, turn: hit.turn, order: 100 + idx });
  });
  mentions.sort((a, b) => a.turn - b.turn || a.order - b.order);

  return {
    turnCount: used.length,
    excludedCount: turns.length - used.length,
    sentenceCount: infos.length,
    available: infos.length > 0,
    hasBack: back.length > 0,
    axes,
    front: { sentenceCount: front.length, scores: frontScores },
    back: { sentenceCount: back.length, scores: backScores },
    change,
    aspects,
    stakeholders,
    mentions: mentions.map(({ kind, name, turn }) => ({ kind, name, turn }))
  };
}

module.exports = { AXES, analyze, turnsOf, splitSentences };
