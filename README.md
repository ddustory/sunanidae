# 가람군 이야기 마을

고등학생 수업용 웹 게임입니다. 현재는 서버와 마을 지도 화면까지 있습니다.

## 준비물
- Node.js (LTS 권장)

## 실행 방법
```bash
npm install
cp .env.example .env   # 나중에 API 키를 넣을 때 .env를 수정합니다
npm start
```

브라우저에서 http://localhost:3100 을 열면 (포트는 `.env`의 `PORT`로 바꿀 수 있습니다) 상단 바에 "가람군 이야기 마을"이 보입니다.

## 마을 지도
SVG로 그린 마을 풍경입니다. 장소를 누르거나 Tab·Enter로 고르면 작가 표시가 이동합니다. 군청 출장소(한서진), 숲 연구 오두막(윤도담), 박OO 씨네 집(박순례)은 이름표나 인물 그림을 누르면 지도 옆에 대화창이 열립니다. 광장과 게시판은 아직 안내 문구만 뜹니다. 모든 화면은 `docs/design.md`의 디자인 기준을 따릅니다.

## 인물 대화 (mock 모드)
- 실제 AI 호출은 없습니다. `/api/chat`이 `data/dialogues.json`의 키워드로 가장 가까운 답을 고르고, 맞는 것이 없으면 "지문 밖 질문" 답변을 보냅니다.
- 인물마다 질문은 3번까지이고, 4번째부터는 종료 문구만 나옵니다. 인물별 대화와 남은 횟수는 따로 저장됩니다.
- 인물 정보와 답변은 `docs/personas.md`, `docs/dialogues.md`를 옮긴 `data/personas.json`, `data/dialogues.json`에 있습니다. 문서를 고치면 JSON도 함께 고쳐 주세요.
- 질문은 500자까지입니다. 이름·연락처는 받지 않고, 탭마다 만들어지는 익명 무작위 값만 횟수를 세는 데 씁니다(서버 메모리에만 있고 재시작하면 사라집니다).

## 폴더 구조
- `server.js`: Express 서버와 대화 API
- `data/`: 인물 정보와 mock 답변(JSON)
- `public/`: 화면 파일(HTML, CSS, JS). `characters.js`(인물), `scene.js`(풍경), `chat.js`(대화창), `main.js`(동작)
- `.env`: 비밀 값(API 키 등). Git에 올라가지 않습니다. 예시는 `.env.example` 참고
