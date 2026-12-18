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

module.exports = { get, touch, save };
