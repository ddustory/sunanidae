require('dotenv').config();
const path = require('path');
const express = require('express');

const app = express();
const PORT = process.env.PORT || 3100;

app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, () => {
  console.log(`가람군 이야기 마을 서버 실행 중: http://localhost:${PORT}`);
});
