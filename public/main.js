const app = document.getElementById('app');

// 인물 그림(실내 장면용)이 쓰는 그라데이션을 문서에 한 번 깔아 둔다.
const defs = new DOMParser().parseFromString(
  `<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" aria-hidden="true" style="position:absolute"><defs>${CHAR_DEFS}</defs></svg>`,
  'image/svg+xml'
);
document.body.appendChild(document.importNode(defs.documentElement, true));

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const fade = document.getElementById('fade');
let entering = false;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// 길을 따라 걸어가 문 앞에 서고, 화면이 잠깐 어두워졌다 밝아지며 실내 장면으로 바뀐다.
async function enter(id, bubble) {
  if (entering || document.body.getAttribute('data-phase') !== 'map') return;
  entering = true;
  document.body.classList.add('walking');
  await Student.walkTo(id);
  if (!reduceMotion.matches) {
    fade.classList.add('on');
    await wait(200);
  }
  Chat.open(id, bubble);
  if (!reduceMotion.matches) {
    fade.classList.remove('on');
    await wait(200);
  }
  document.body.classList.remove('walking');
  entering = false;
}

fetch('/api/intro')
  .then((r) => r.json())
  .then((data) => Intro.init(data));

// 말풍선 위치(퍼센트)와 그림 파일은 data/map.json 에서 읽는다.
fetch('/api/map')
  .then((r) => r.json())
  .then((map) => {
    const box = document.createElement('div');
    box.className = 'mapbox';
    box.style.aspectRatio = String(map.aspect);
    box.style.setProperty('--aspect', String(map.aspect));

    const img = document.createElement('img');
    img.className = 'mapimg';
    img.src = map.image;
    img.alt = '가람군 마을 지도';
    box.appendChild(img);

    for (const p of map.places.filter((q) => q.enter && q.hit)) {
      const hit = document.createElement('button');
      hit.type = 'button';
      hit.className = 'hit';
      hit.tabIndex = -1;
      hit.setAttribute('aria-hidden', 'true');
      Object.assign(hit.style, { left: `${p.hit.x}%`, top: `${p.hit.y}%`, width: `${p.hit.w}%`, height: `${p.hit.h}%` });
      hit.addEventListener('click', () => enter(p.id, document.getElementById(`place-${p.id}`)));
      box.appendChild(hit);
    }

    for (const p of map.places) {
      const pin = document.createElement('div');
      pin.className = p.enter ? 'pin' : 'pin tag';
      pin.style.left = `${p.x}%`;
      pin.style.top = `${p.y}%`;
      const bubble = document.createElement(p.enter ? 'button' : 'span');
      bubble.className = 'bubble';
      bubble.textContent = p.name;
      if (p.enter) {
        bubble.type = 'button';
        bubble.id = `place-${p.id}`;
        bubble.addEventListener('click', () => enter(p.id, bubble));
      }
      pin.appendChild(bubble);
      box.appendChild(pin);
    }
    Student.build(box, map, map.aspect);
    app.replaceChildren(box);
    Notes.refreshMarks();
  });
