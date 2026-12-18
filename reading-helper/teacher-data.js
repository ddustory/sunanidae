// 교사 화면용 데이터 만들기: 학생 목록 한 줄, 반 전체 요약, 학생 한 명의 상세
const logs = require('./logs');
const { AXES, analyze, turnsOf } = require('./analyze');
const { summarize } = require('./summary');

function round1(n) {
  return Math.round(n * 10) / 10;
}

function buildRow(no, rec, materials) {
  const analysis = analyze(rec, materials);
  const summary = summarize(rec, materials, analysis);
  const f = logs.flagOf(rec);

  const axes = {};
  analysis.axes.forEach((a) => { axes[a.key] = a.score; });
  const scored = analysis.axes.filter((a) => a.score !== null);
  const avg = scored.length ? round1(scored.reduce((s, a) => s + a.score, 0) / scored.length) : null;
  let lowest = null;
  if (scored.length) {
    const min = Math.min(...scored.map((a) => a.score));
    const names = scored.filter((a) => a.score === min).map((a) => a.name);
    lowest = { score: min, names };
  }

  return {
    studentNo: no,
    flag: f.flag,
    abuseCount: f.abuseCount,
    offtopicMax: f.offtopicMax,
    used: rec.count || 0,
    stopped: !!rec.stopped,
    stage: summary.stage,
    stageLabel: summary.stageLabel,
    hasProgress: summary.hasProgress,
    articleSeconds: summary.articleSeconds,
    avg,
    lowest,
    axes,
    front: analysis.front.scores,
    back: analysis.back.scores,
    sentenceCount: analysis.sentenceCount,
    hints: summary.help.hintsTotal,
    askAI: summary.help.askAI,
    blocks: summary.blocks,
    pre: (rec.progress && rec.progress.pre) || {},
    post: (rec.progress && rec.progress.post) || {},
    missingAspects: analysis.available ? analysis.aspects.filter((a) => !a.covered).map((a) => a.id) : null
  };
}

function buildList(materials) {
  const rows = logs.entries().map(([no, rec]) => buildRow(no, rec, materials));
  rows.sort((a, b) => logs.FLAG_RANK[a.flag] - logs.FLAG_RANK[b.flag] || a.studentNo - b.studentNo);

  const analyzed = rows.filter((r) => r.missingAspects);
  const axisAverages = AXES.map((a) => {
    const vals = rows.map((r) => r.axes[a.key]).filter((v) => v !== null && v !== undefined);
    return { key: a.key, name: a.name, avg: vals.length ? round1(vals.reduce((s, v) => s + v, 0) / vals.length) : null, n: vals.length };
  });
  const missingRanking = (materials.aspects || [])
    .map((a, idx) => ({ id: a.id, name: a.name, missing: analyzed.filter((r) => r.missingAspects.includes(a.id)).length, idx }))
    .sort((a, b) => b.missing - a.missing || a.idx - b.idx)
    .map(({ idx, ...rest }) => rest);

  return {
    students: rows,
    classSummary: {
      studentCount: rows.length,
      analyzedCount: analyzed.length,
      axisAverages,
      missingRanking,
      flagCounts: {
        red: rows.filter((r) => r.flag === 'red').length,
        orange: rows.filter((r) => r.flag === 'orange').length,
        yellow: rows.filter((r) => r.flag === 'yellow').length
      }
    }
  };
}

function buildConversation(rec) {
  const turns = turnsOf(rec);
  const byIndex = new Map(turns.map((t) => [t.index, t]));
  return (rec.messages || []).map((m, i) => {
    if (m.role === 'student') {
      const t = byIndex.get(i);
      return { role: 'student', text: m.text, at: m.at, turn: t ? t.n : null, cls: t ? t.cls || null : null, excluded: t ? t.excluded : false, blocked: m.blocked || null };
    }
    if (m.role === 'ai') return { role: 'ai', text: m.text, at: m.at, cls: m.cls || null };
    return { role: 'guard', text: m.text, at: m.at, guard: m.guard };
  });
}

function buildDetail(no, rec, materials) {
  const analysis = analyze(rec, materials);
  const summary = summarize(rec, materials, analysis);
  const row = buildRow(no, rec, materials);
  return { studentNo: no, flag: row.flag, stopped: row.stopped, analysis, summary, conversation: buildConversation(rec) };
}

module.exports = { buildList, buildDetail };
