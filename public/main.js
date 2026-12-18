const app = document.getElementById('app');
const notice = document.getElementById('notice');
app.innerHTML = buildVillageSvg();

const svg = document.getElementById('village');
const marker = document.getElementById('marker');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// 길(path)을 일정 간격으로 잘라 좌표 목록으로 만든다.
function samplePath(id) {
  const path = document.getElementById(id);
  const total = path.getTotalLength();
  const pts = [];
  for (let d = 0; d <= total; d += 4) {
    const p = path.getPointAtLength(d);
    pts.push([p.x, p.y]);
  }
  const end = path.getPointAtLength(total);
  pts.push([end.x, end.y]);
  return pts;
}

const routes = {};
for (const p of PLACE_DATA) {
  routes[p.id] = p.route ? samplePath(p.route) : [samplePath('route-office')[0]];
}

let here = 'plaza';
let moving = false;

function setMarker([x, y]) {
  marker.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
}
setMarker(routes.plaza[0]);

function pathLength(pts) {
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  }
  return len;
}

function pointAt(pts, t) {
  const idx = t * (pts.length - 1);
  const i = Math.min(Math.floor(idx), pts.length - 2);
  const f = idx - i;
  return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f];
}

function moveTo(id, done) {
  if (id === here) return done();
  const route = [...routes[here]].reverse().concat(routes[id]);
  const finish = () => {
    here = id;
    moving = false;
    svg.removeAttribute('aria-busy');
    setMarker(route[route.length - 1]);
    done();
  };
  moving = true;
  svg.setAttribute('aria-busy', 'true');
  if (reduceMotion.matches) return finish();

  const duration = Math.min(2000, Math.max(1000, pathLength(route) * 2));
  const start = performance.now();
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const step = (now) => {
    const t = Math.min(1, (now - start) / duration);
    setMarker(pointAt(route, ease(t)));
    if (t < 1) requestAnimationFrame(step);
    else finish();
  };
  requestAnimationFrame(step);
}

function showNotice(text) {
  notice.textContent = text;
  notice.hidden = false;
}

function openChat(id) {
  notice.hidden = true;
  Chat.open(id, document.getElementById(`place-${id}`));
}

const handlers = {
  plaza: () => moveTo('plaza', () => showNotice('마을 광장에 들어갑니다(다음 단계에서 연결)')),
  office: () => moveTo('office', () => openChat('office')),
  park: () => moveTo('park', () => openChat('park')),
  hut: () => moveTo('hut', () => openChat('hut')),
  board: () => showNotice('기사 보기(다음 단계에서 연결)'),
};

for (const [id, handler] of Object.entries(handlers)) {
  const el = document.getElementById(`place-${id}`);
  const activate = () => {
    if (!moving) handler();
  };
  el.addEventListener('click', activate);
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      activate();
    }
  });
}
