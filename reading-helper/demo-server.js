// 연습용 서버: 실제 기록(data/logs.json)과 따로 data/demo-logs.json 을 쓴다. 포트는 3001.
// 실행: npm.cmd run demo   →   http://localhost:3001/teacher.html
const path = require('path');

process.env.LOGS_FILE = path.join(__dirname, 'data', 'demo-logs.json');
process.env.PORT = process.env.PORT || '3001';
process.env.AI_MODE = 'mock';

require('./server');
