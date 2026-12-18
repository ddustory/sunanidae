# 가람군 이야기 마을

고등학생 수업용 웹 게임입니다. 현재는 뼈대(서버 + 제목 화면)만 있습니다.

## 준비물
- Node.js (LTS 권장)

## 실행 방법
```bash
npm install
cp .env.example .env   # 나중에 API 키를 넣을 때 .env를 수정합니다
npm start
```

브라우저에서 http://localhost:3100 을 열면 (포트는 `.env`의 `PORT`로 바꿀 수 있습니다) 상단 바에 "가람군 이야기 마을"이 보입니다.

## 폴더 구조
- `server.js`: Express 서버
- `public/`: 화면 파일(HTML, CSS, JS)
- `.env`: 비밀 값(API 키 등). Git에 올라가지 않습니다. 예시는 `.env.example` 참고
