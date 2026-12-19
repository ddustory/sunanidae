// 시작 장면: 신문 읽기 → 마을 안내소 게시판 → 지도. 모든 글은 data/intro.json 에서 읽어 textContent 로 넣는다.
const Intro = (() => {
  const $ = (id) => document.getElementById(id);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const body = document.body;
  const paperWrap = $('paper-wrap');
  const boardLayer = $('board-layer');
  const skipBtn = $('skip-btn');
  const guideBtn = $('guide-btn');
  const boardBtn = $('board-btn');
  let text;
  let firstBoard = true;
  let boardOpener = null;

  const setPhase = (p) => body.setAttribute('data-phase', p);

  // 종이 가장자리를 살짝 울퉁불퉁하게 자른다(항상 같은 모양이 되도록 고정된 난수).
  function roughEdge() {
    let seed = 7;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const pts = [];
    const n = 28;
    const j = () => rnd() * 0.9;
    for (let i = 0; i <= n; i++) pts.push([(i / n) * 100, j()]);
    for (let i = 1; i <= 16; i++) pts.push([100 - j(), (i / 16) * 100]);
    for (let i = n; i >= 0; i--) pts.push([(i / n) * 100, 100 - j()]);
    for (let i = 15; i >= 1; i--) pts.push([j(), (i / 16) * 100]);
    $('paper').style.clipPath = `polygon(${pts.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(',')})`;
  }

  let page = 0;

  function setPage(i) {
    page = i;
    [0, 1].forEach((k) => {
      const t = $(`board-tab-${k}`);
      t.setAttribute('aria-selected', String(k === i));
      t.classList.toggle('on', k === i);
    });
    const pg = text.board.pages[i];
    $('board-list').replaceChildren(
      ...pg.items.map((t) => {
        const li = document.createElement('li');
        li.textContent = t;
        return li;
      })
    );
    $('board-note').textContent = pg.note || '';
    $('board-note').hidden = !pg.note;
    $('board-id').hidden = !(firstBoard && i === 1);
    boardBtn.textContent = i === 0 ? text.board.next : firstBoard ? text.board.start : text.board.close;
  }

  function showBoard(first) {
    firstBoard = first;
    boardLayer.classList.toggle('reopen', !first);
    setPage(0);
    boardLayer.hidden = false;
    boardLayer.classList.remove('pop');
    void boardLayer.offsetWidth;
    boardLayer.classList.add('pop');
    boardBtn.focus();
  }

  const ID_PATTERN = /^\d{1,2}-\d{1,2}$/;

  // 반-번호가 숫자-숫자 형식이어야 탐방이 시작된다. 이름 칸은 없다.
  function tryStart() {
    const value = $('student-id').value.trim();
    if (!ID_PATTERN.test(value)) {
      $('student-id-err').textContent = text.board.id.error;
      $('student-id').focus();
      return;
    }
    $('student-id-err').textContent = '';
    Notes.startStudent(value);
    startTour();
  }

  function startTour() {
    boardLayer.hidden = true;
    paperWrap.hidden = true;
    skipBtn.hidden = true;
    setPhase('map');
    guideBtn.hidden = false;
    if (boardOpener) boardOpener.focus();
  }

  function closeBoard() {
    if (firstBoard) {
      setPage(1);
      tryStart();
    } else {
      boardLayer.hidden = true;
      guideBtn.focus();
    }
  }

  // 신문 펼침 연출: rise(0.6초) → unfold(0.8초) → focus(0.8초) → done. 클릭·키 입력이나 동작 줄이기면 바로 done.
  let stageTimers = [];
  function setStage(s) {
    paperWrap.dataset.stage = s;
  }
  function finishStage() {
    stageTimers.forEach(clearTimeout);
    stageTimers = [];
    setStage('done');
    document.removeEventListener('click', skipStage, true);
    document.removeEventListener('keydown', skipStage, true);
  }
  function skipStage(e) {
    if (e.type === 'click') {
      e.preventDefault();
      e.stopPropagation();
    }
    finishStage();
  }
  function playPaper() {
    if (reduceMotion.matches) return setStage('done');
    setStage('rise');
    stageTimers = [
      setTimeout(() => setStage('unfold'), 600),
      setTimeout(() => setStage('focus'), 1400),
      setTimeout(finishStage, 2200),
    ];
    document.addEventListener('click', skipStage, true);
    document.addEventListener('keydown', skipStage, true);
  }

  function lowerPaper() {
    setPhase('board');
    if (reduceMotion.matches) {
      paperWrap.hidden = true;
      showBoard(true);
      return;
    }
    paperWrap.classList.add('leaving');
    setTimeout(() => showBoard(true), 650);
    setTimeout(() => {
      paperWrap.hidden = true;
    }, 1100);
  }

  function skip() {
    if (Notes.studentId()) return startTour();
    // 반-번호가 아직 없으면 안내소에서 입력하게 한다.
    paperWrap.hidden = true;
    skipBtn.hidden = true;
    setPhase('board');
    showBoard(true);
    setPage(1);
    $('student-id').focus();
  }

  function init(data) {
    text = data;
    const n = data.newspaper;
    $('paper-issue').textContent = n.issue;
    $('paper-section').textContent = n.section;
    $('paper-masthead').textContent = n.masthead;
    $('paper-headline').textContent = n.headline;
    $('paper-subhead').textContent = n.subhead;
    $('paper-body').replaceChildren(...n.paragraphs.map((t) => {
      const p = document.createElement('p');
      p.textContent = t;
      return p;
    }));
    const ph = n.photo;
    const box = $('paper-photo');
    const w = ph.width / 100;
    box.style.aspectRatio = String(ph.aspect);
    box.style.backgroundImage = `url(${ph.image})`;
    box.style.backgroundSize = `${100 / w}% auto`;
    box.style.backgroundPosition = `${(ph.x / (100 - ph.width)) * 100}% ${ph.y}%`;
    $('paper-caption').textContent = ph.caption;
    $('voices-title').textContent = n.voicesTitle;
    $('voices-list').replaceChildren(...n.voices.map((v) => {
      const li = document.createElement('li');
      const b = document.createElement('b');
      b.textContent = v.who;
      li.append(b, ` | ${v.say}`);
      return li;
    }));
    $('paper-btn').textContent = n.button;
    $('board-title').textContent = data.board.title;
    text.board.tabs.forEach((t, k) => {
      $(`board-tab-${k}`).textContent = t;
      $(`board-tab-${k}`).addEventListener('click', () => setPage(k));
    });
    const crit = document.querySelector('#nf-criteria');
    if (crit) {
      crit.querySelector('b').textContent = data.criteriaTitle;
      crit.querySelector('ol').replaceChildren(
        ...data.board.pages[1].items.map((t) => {
          const li = document.createElement('li');
          li.textContent = t;
          return li;
        })
      );
    }
    const idt = data.board.id;
    $('student-id-label').textContent = idt.label;
    $('student-id').placeholder = idt.placeholder;
    $('student-id-note').textContent = idt.note;
    $('student-id').value = Notes.studentId() || '';
    skipBtn.textContent = data.skip;
    guideBtn.textContent = data.board.reopen;
    roughEdge();

    // 손 그림이 없으면 손 없이 신문만 보여 준다.
    const handImgs = document.querySelectorAll('#rig .hand');
    handImgs.forEach((img) => {
      img.addEventListener('load', () => {
        img.hidden = false;
      });
      img.addEventListener('error', () => img.remove());
      if (img.complete && img.naturalWidth) img.hidden = false;
    });

    paperWrap.hidden = false;
    skipBtn.hidden = false;
    // 자동 시연은 안내를 누른 뒤에 연출을 시작한다.
    if (window.__autoplayHold) paperWrap.style.visibility = 'hidden';
    else playPaper();
    $('paper-btn').focus();

    $('paper-btn').addEventListener('click', lowerPaper);
    boardBtn.addEventListener('click', () => (page === 0 ? setPage(1) : closeBoard()));
    $('student-id').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') tryStart();
    });
    skipBtn.addEventListener('click', skip);
    guideBtn.addEventListener('click', () => {
      boardOpener = guideBtn;
      showBoard(false);
    });
    boardLayer.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeBoard();
    });
  }

  function play() {
    paperWrap.style.visibility = '';
    playPaper();
  }

  return { init, play };
})();
