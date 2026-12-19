// 지도 위 학생 캐릭터: 흙길 경유 지점을 따라 일정한 속도로 걷는다.
const Student = (() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const IMG_RATIO = 300 / 670;
  let cfg;
  let aspect = 1.5;
  let el;
  let body;
  let at = 'plaza';
  let walking = false;

  function place(x, y) {
    el.style.left = `${x}%`;
    el.style.top = `${y}%`;
  }

  function door(id) {
    const list = cfg.paths[id];
    const last = list[list.length - 1];
    return { x: last[0], y: last[1] };
  }

  function build(box, config, mapAspect) {
    cfg = config;
    aspect = mapAspect;
    el = document.createElement('div');
    el.className = 'student';
    el.style.width = `${cfg.student.height * IMG_RATIO}%`;

    const shadow = document.createElement('span');
    shadow.className = 'student-shadow';

    body = document.createElement('div');
    body.className = 'student-body';
    const img = document.createElement('img');
    img.src = 'scenes/student.png';
    img.alt = '';
    img.draggable = false;
    img.addEventListener('error', () => {
      body.replaceChildren(cssStudent());
    });
    body.appendChild(img);

    el.append(shadow, body);
    box.appendChild(el);
    at = 'plaza';
    place(cfg.student.start.x, cfg.student.start.y);
  }

  // student.png 가 없을 때: 동그란 얼굴, 복숭아색 스웨터, 갈색 가방
  function cssStudent() {
    const fig = document.createElement('div');
    fig.className = 'css-student';
    for (const c of ['bag', 'torso', 'head']) {
      const part = document.createElement('span');
      part.className = c;
      fig.appendChild(part);
    }
    return fig;
  }

  function route(from, to) {
    const start = [cfg.student.start.x, cfg.student.start.y];
    const pts = [];
    if (from !== 'plaza') pts.push(...[...cfg.paths[from]].reverse(), start);
    else pts.push(start);
    if (to !== 'plaza') pts.push(...cfg.paths[to]);
    return pts;
  }

  // 가로 길이를 1로 본 거리(세로는 그림 비율로 환산)
  function dist(a, b) {
    return Math.hypot(b[0] - a[0], (b[1] - a[1]) / aspect);
  }

  function walkTo(id) {
    if (id === at) return Promise.resolve();
    const pts = route(at, id);
    const from = at;
    at = id;
    if (reduceMotion.matches) {
      const end = pts[pts.length - 1];
      place(end[0], end[1]);
      return Promise.resolve();
    }
    const lens = [];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      const d = dist(pts[i - 1], pts[i]);
      lens.push(d);
      total += d;
    }
    const seconds = Math.min(cfg.walk.maxSeconds, Math.max(cfg.walk.minSeconds, total / cfg.walk.speed) / (window.__walkMul || 1));
    const ms = seconds * 1000;
    walking = true;
    el.classList.add('walking');
    return new Promise((resolve) => {
      const t0 = performance.now();
      function frame(now) {
        const t = Math.min(1, (now - t0) / ms);
        let d = t * total;
        let i = 0;
        while (i < lens.length - 1 && d > lens[i]) {
          d -= lens[i];
          i++;
        }
        const f = lens[i] ? Math.min(1, d / lens[i]) : 1;
        const a = pts[i];
        const b = pts[i + 1];
        place(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f);
        if (b[0] !== a[0]) body.style.setProperty('--flip', b[0] < a[0] ? -1 : 1);
        body.style.setProperty('--bob', `${-Math.abs(Math.sin(((now - t0) / 1000) * Math.PI * 5)) * 4}px`);
        if (t < 1) {
          requestAnimationFrame(frame);
        } else {
          body.style.setProperty('--bob', '0px');
          el.classList.remove('walking');
          walking = false;
          resolve(from);
        }
      }
      requestAnimationFrame(frame);
    });
  }

  function toPlaza() {
    at = 'plaza';
    place(cfg.student.start.x, cfg.student.start.y);
  }

  return {
    build,
    toPlaza,
    walkTo,
    get walking() {
      return walking;
    },
    get at() {
      return at;
    },
    door,
  };
})();
