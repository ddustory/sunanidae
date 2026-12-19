// 자동 시연: 학생 화면은 ?demo=1&autoplay=1, 교사 화면은 ?autoplay=1 로 열 때만 움직인다.
// 순서와 멈춤 시간은 data/autoplay.json 에서 고친다. 실제 AI는 부르지 않고 mock 답만 쓴다.
(() => {
  const params = new URLSearchParams(location.search);
  const isTeacher = location.pathname.endsWith('/teacher.html');
  const on = isTeacher ? params.get('autoplay') === '1' : params.get('demo') === '1' && params.get('autoplay') === '1';
  if (!on) return;
  if (!isTeacher) window.__autoplayHold = true;

  const $ = (sel) => document.querySelector(sel);
  const ABORT = new Error('abort');
  let aborted = false;
  let paused = false;
  let cfg = null;
  let cursor = null;
  let pauseTag = null;
  let pos = { x: innerWidth / 2, y: innerHeight / 2 };
  if (!sessionStorage.getItem('ap-t0')) sessionStorage.setItem('ap-t0', String(Date.now()));

  const style = document.createElement('style');
  style.textContent = `
    #ap-cursor { position: fixed; left: 0; top: 0; z-index: 100000; width: 28px; height: 28px; pointer-events: none;
      will-change: transform; filter: drop-shadow(0 2px 2px rgba(0,0,0,.35)); }
    .ap-ripple { position: fixed; z-index: 99999; width: 36px; height: 36px; margin: -18px 0 0 -18px; border-radius: 50%;
      border: 3px solid rgba(80,120,200,.8); background: rgba(80,120,200,.2); pointer-events: none; }
    #ap-start { position: fixed; inset: 0; z-index: 100001; display: grid; place-items: center; background: rgba(40,25,20,.55);
      color: #fff; font-size: 32px; font-weight: 800; cursor: pointer; }
    #ap-end, #ap-pause { position: fixed; right: 16px; z-index: 100002; padding: 8px 16px; border-radius: 8px;
      background: rgba(30,30,30,.8); color: #fff; font-size: 16px; }
    #ap-end { bottom: 16px; }
    #ap-fast { position: fixed; left: 16px; bottom: 16px; z-index: 100002; padding: 6px 12px; border-radius: 8px;
      background: rgba(30,30,30,.7); color: #fff; font-size: 14px; }
    #ap-pause { bottom: 60px; }`;
  document.head.appendChild(style);

  const log = (name) => {
    const list = JSON.parse(sessionStorage.getItem('ap-log') || '[]');
    list.push([name, Date.now() - Number(sessionStorage.getItem('ap-t0'))]);
    sessionStorage.setItem('ap-log', JSON.stringify(list));
  };

  // 스페이스: 잠깐 멈춤/이어서, Esc: 끝내기. 다른 동작(신문 건너뛰기 등)으로 번지지 않게 막는다.
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== ' ' && e.key !== 'Escape') return;
      if (e.key === ' ' && !cursor) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.key === 'Escape') return stop();
      paused = !paused;
      if (paused) {
        pauseTag = document.createElement('div');
        pauseTag.id = 'ap-pause';
        pauseTag.textContent = '일시정지 (스페이스: 이어서)';
        document.body.appendChild(pauseTag);
      } else if (pauseTag) {
        pauseTag.remove();
        pauseTag = null;
      }
    },
    true
  );

  function stop() {
    aborted = true;
    window.__autoplayHold = false;
    [cursor, pauseTag, $('#ap-start')].forEach((n) => n && n.remove());
    const paper = $('#paper-wrap');
    if (paper) paper.style.visibility = '';
  }

  async function sleep(ms) {
    let left = ms;
    while (left > 0) {
      if (aborted) throw ABORT;
      const step = Math.min(25, left);
      await new Promise((r) => setTimeout(r, step));
      if (!paused) left -= step;
    }
    if (aborted) throw ABORT;
  }
  const wait = (sec) => sleep(sec * 1000);

  async function waitFor(cond, timeout = 40000) {
    const start = Date.now();
    while (!cond()) {
      if (Date.now() - start > timeout) throw new Error('시간 초과');
      await sleep(50);
    }
  }

  const shown = (sel) => {
    const el = $(sel);
    return Boolean(el && !el.hidden && el.getClientRects().length > 0);
  };

  function makeCursor() {
    cursor = document.createElement('div');
    cursor.id = 'ap-cursor';
    cursor.innerHTML =
      '<svg viewBox="0 0 28 28" width="28" height="28"><path d="M3 2 L3 22 L8.5 17 L12.5 26 L16 24.5 L12 15.8 L19.5 15.8 Z" fill="#fff" stroke="#222" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    cursor.style.transform = `translate(${pos.x}px, ${pos.y}px)`;
    document.body.appendChild(cursor);
  }

  // 가짜 포인터를 대상 위로 부드럽게 옮긴다.
  async function moveTo(el) {
    let r = el.getBoundingClientRect();
    if (!r.width || !r.height) r = el.parentElement.getBoundingClientRect();
    pos = { x: r.left + Math.min(r.width / 2, 120), y: r.top + r.height / 2 };
    cursor.style.transition = `transform ${cfg.cursorMove}s ease-in-out`;
    cursor.style.transform = `translate(${pos.x}px, ${pos.y}px)`;
    await wait(cfg.cursorMove + 0.05);
  }

  function ripple() {
    const dot = document.createElement('div');
    dot.className = 'ap-ripple';
    dot.style.left = `${pos.x + 3}px`;
    dot.style.top = `${pos.y + 2}px`;
    document.body.appendChild(dot);
    dot.animate([{ transform: 'scale(.3)', opacity: 1 }, { transform: 'scale(2.2)', opacity: 0 }], { duration: 450, easing: 'ease-out' }).onfinish = () => dot.remove();
  }

  async function click(el) {
    await moveTo(el);
    ripple();
    await wait(0.06);
    el.click();
    if (el.focus) el.focus();
  }

  function fastTag(on) {
    let t = $('#ap-fast');
    if (!on) return t && t.remove();
    if (t) return;
    t = document.createElement('div');
    t.id = 'ap-fast';
    t.textContent = cfg.speedUp.label;
    document.body.appendChild(t);
  }

  async function type(el, text, delay) {
    await click(el);
    if (delay <= 0) {
      el.value = text;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    for (const ch of text) {
      el.value += ch;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      await wait(delay);
    }
  }

  async function step(name, fn) {
    log(name);
    await fn();
  }

  async function ask(index) {
    const input = $('#sv-input');
    const tab = $('#sv-tab');
    const text = $('#sv-text');
    const before = text.textContent;
    await type(input, cfg.questions[index], cfg.typeDelay.question);
    await wait(cfg.pause.beforeSend);
    window.__qPauseMs = 0;
    window.__typeMs = cfg.speedUp.answerTypeMs;
    await click($('#sv-send'));
    if (cfg.speedUp.answerTypeMs < 35) fastTag(true);
    await waitFor(() => tab.textContent.startsWith('박순례') && !$('#sv-box').classList.contains('typing') && text.textContent !== before);
    window.__typeMs = 0;
    window.__qPauseMs = undefined;
    fastTag(false);
    await wait(cfg.pause.afterAnswer[index]);
  }

  async function askPrivacy() {
    const input = $('#sv-input');
    const tab = $('#sv-tab');
    const text = $('#sv-text');
    const remain = () => $('#sv-remaining').textContent.trim();
    const before = remain();
    await type(input, cfg.privacy.text, cfg.typeDelay.question);
    await wait(cfg.pause.beforeSend);
    window.__qPauseMs = 0;
    await click($('#sv-send'));
    await waitFor(() => tab.textContent === '안내');
    window.__qPauseMs = undefined;
    window.__apReport = { privacyNotice: text.textContent, remainBefore: before, remainAfter: remain() };
    await wait(cfg.privacy.afterNotice);
  }

  async function studentRun() {
    window.__walkMul = cfg.walkSpeedMul || 1;
    window.__finaleMs = (cfg.pause.finale ?? 1.8) * 1000;
    await step('1 신문 펼침', async () => {
      Intro.play();
      await waitFor(() => $('#paper-wrap').dataset.stage === 'done');
    });
    await step('1 신문 멈춤', () => wait(cfg.pause.afterPaperUnfold));
    await step('1 신문 내리기', async () => {
      await click($('#paper-btn'));
      await waitFor(() => shown('#board-btn'));
    });
    await step('안내소', async () => {
      const b = cfg.board;
      if (b.skipRules) {
        await click($('#board-tab-1'));
      } else {
        await wait(b.rulesRead);
        await click($('#board-btn'));
      }
      await wait(b.criteriaRead);
      await type($('#student-id'), b.studentId, 0);
      await click($('#board-btn'));
      await waitFor(() => document.body.dataset.phase === 'map');
    });
    await step('2 지도 ✓ 멈춤', () => wait(cfg.pause.mapChecks));
    await step('2 박순례 집으로', async () => {
      await click($('#place-park'));
      await waitFor(() => shown('#sv') && $('#sv-tab').textContent.startsWith('박순례'));
      await wait(cfg.pause.afterEnter);
    });
    for (let i = 0; i < 3; i++) {
      await step(`${i + 3} 질문 ${i + 1}`, () => ask(i));
      if (i === 0 && cfg.privacy) await step('개인정보 차단', askPrivacy);
    }
    await step('6 수첩 쓰기', async () => {
      await waitFor(() => shown('#sv-note-btn'));
      await wait(cfg.pause.beforeNoteForm);
      await click($('#sv-note-btn'));
      await waitFor(() => shown('#note-form'));
      const n = cfg.note;
      const d = cfg.typeDelay.note;
      await type($('#nf-1'), n.value, d);
      await type($('#nf-2'), n.evidence, d);
      await click($(`input[name="nf-trust"][value="${n.trust}"]`));
      await type($('#nf-3'), n.trustReason, d);
      await click($(`input[name="nf-choice"][value="${n.choice}"]`));
      await type($('#nf-4'), n.reason, d);
      await wait(cfg.pause.beforeSave);
      await click($('#nf-save'));
    });
    await step('7 세 사람 수첩', async () => {
      await waitFor(() => shown('#note-book'));
      await wait(cfg.pause.afterBook);
    });
    await step('7 탐방 마치기', async () => {
      await click($('#book-finish'));
      await waitFor(() => shown('#end-card'));
      await wait(cfg.pause.afterEnd);
    });
    log('8 교사 화면으로');
    location.href = '/teacher.html?autoplay=1';
    await wait(5);
  }

  async function teacherRun() {
    await step('8 PIN 입력', async () => {
      const res = await fetch('/api/autoplay-pin');
      if (!res.ok) throw new Error('PIN을 가져오지 못했습니다.');
      const { pin } = await res.json();
      await type($('#pin'), pin, cfg.typeDelay.pin);
      await click($('#gate button'));
      await waitFor(() => shown('#main'));
    });
    const T = cfg.teacher;
    const tabBtn = (name) => $(`.tabs [data-tab="${name}"]`);
    const byText = (sel, text) => [...document.querySelectorAll(sel)].find((b) => b.textContent.trim().startsWith(text));
    const use = (name) => !T.steps || T.steps.includes(name);
    if (use('progress')) await step('8 진행 현황', async () => {
      await wait(T.progress);
      if (T.progressFilter > 0) {
        await click(byText('#tab-progress .toolbar button', '확인 필요'));
        await wait(T.progressFilter);
        await click(byText('#tab-progress .toolbar button', '전체'));
      }
    });
    if (use('summary')) await step('8 반 전체 요약', async () => {
      await click(tabBtn('summary'));
      await waitFor(() => $('#metric-select'));
      await wait(T.summary);
      if (T.summaryScroll > 0) {
        window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
        await wait(T.summaryScroll);
      }
      for (const idx of T.metricPicks) {
        const sel = $('#metric-select');
        await click(sel);
        sel.selectedIndex = idx;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
        await wait(T.compare);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    if (use('notes')) await step('8 수첩 보기', async () => {
      await click(tabBtn('notes'));
      await waitFor(() => $('#tab-notes .slist button'));
      const flagged = [...document.querySelectorAll('#tab-notes .slist button')].filter((b) => b.textContent.includes('확인 필요'));
      await click(flagged[0] || $('#tab-notes .slist button'));
      await wait(T.notes);
      if (T.notesSecond > 0) {
        const again = [...document.querySelectorAll('#tab-notes .slist button')];
        await click(again.filter((b) => b.textContent.includes('확인 필요'))[1] || again[1]);
        await wait(T.notesSecond);
      }
    });
  }

  async function run() {
    try {
      cfg = await (await fetch('/api/autoplay')).json();
      makeCursor();
      if (isTeacher) await teacherRun();
      else await studentRun();
      if (isTeacher) log('끝');
      const tag = document.createElement('div');
      tag.id = 'ap-end';
      tag.textContent = cfg.endLabel;
      document.body.appendChild(tag);
      await wait(cfg.pause.endLabelShow);
      tag.remove();
      cursor.remove();
    } catch (e) {
      if (e !== ABORT) console.error('자동 시연 중단:', e.message);
      stop();
    }
  }

  window.addEventListener('DOMContentLoaded', async () => {
    if (isTeacher) return run();
    const c = await fetch('/api/autoplay').then((r) => r.json());
    const start = document.createElement('div');
    start.id = 'ap-start';
    start.textContent = c.startHint;
    document.body.appendChild(start);
    start.addEventListener('click', () => {
      start.remove();
      sessionStorage.setItem('ap-t0', String(Date.now()));
      sessionStorage.removeItem('ap-log');
      setTimeout(run, 50);
    });
  });
})();
