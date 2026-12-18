const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, 'data', 'logs.json');

function load() {
  try {
    const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (data && data.students) return data;
  } catch (e) {
    // 파일이 없거나 깨졌으면 새로 시작한다
  }
  return { students: {} };
}

const data = load();

function save() {
  fs.writeFileSync(FILE, JSON.stringify(data, null, 2));
}

function blank() {
  return { count: 0, aiTurns: 0, stopped: false, messages: [], guards: [], alerts: [] };
}

// 읽기 전용: 기록이 없어도 파일을 만들지 않는다
function get(studentNo) {
  return data.students[String(studentNo)] || blank();
}

// 쓰기용: 학생 기록이 없으면 만든다
function touch(studentNo) {
  const key = String(studentNo);
  if (!data.students[key]) data.students[key] = blank();
  return data.students[key];
}

function unhandledAlerts() {
  const out = [];
  for (const [studentNo, rec] of Object.entries(data.students)) {
    (rec.alerts || []).forEach((a) => {
      if (!a.handled) out.push({ studentNo: Number(studentNo), at: a.at, text: a.text });
    });
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

const ABUSE_ORANGE_AT = 2;
const OFFTOPIC_YELLOW_AT = 3;

// 교사 화면 학생 목록용: 빨강(위험 신호) > 주황(비속어 2번 이상) > 노랑(수업 외 말 연속 3번) > 표시 없음
function studentList() {
  const rank = { red: 0, orange: 1, yellow: 2, none: 3 };
  return Object.entries(data.students)
    .map(([studentNo, rec]) => {
      const abuseCount = (rec.guards || []).filter((g) => g.guard === 'abuse').length;
      const offtopicMax = (rec.dialog && rec.dialog.maxOfftopicStreak) || 0;
      let flag = 'none';
      if (rec.stopped) flag = 'red';
      else if (abuseCount >= ABUSE_ORANGE_AT) flag = 'orange';
      else if (offtopicMax >= OFFTOPIC_YELLOW_AT) flag = 'yellow';
      return { studentNo: Number(studentNo), flag, abuseCount, offtopicMax, used: rec.count, stopped: !!rec.stopped };
    })
    .sort((a, b) => rank[a.flag] - rank[b.flag] || a.studentNo - b.studentNo);
}

module.exports = { get, touch, save, unhandledAlerts, studentList };
