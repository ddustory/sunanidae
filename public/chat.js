const Chat = (() => {
  const $ = (id) => document.getElementById(id);
  const view = $('sv');
  const bg = $('sv-bg');
  const fallback = $('sv-fallback');
  const placeEl = $('sv-place');
  const charEl = $('sv-char');
  const box = $('sv-box');
  const tabEl = $('sv-tab');
  const textEl = $('sv-text');
  const srEl = $('sv-sr');
  const historyEl = $('sv-history');
  const historyList = $('sv-history-list');
  const historyBtn = $('sv-history-btn');
  const form = $('sv-form');
  const input = $('sv-input');
  const sendBtn = $('sv-send');
  const remainEl = $('sv-remaining');
  const noteBtn = $('sv-note-btn');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // 장소별 실내 장면. 배경 파일이 없으면 단색 + 장소 이름으로 대신한다.
  const SCENES = {
    office: { place: '군청 출장소 사무실', bg: 'scenes/office.svg', color: '#e3f1fa', char: 'han' },
    hut: { place: '숲 연구 오두막 안', bg: 'scenes/hut.svg', color: '#e4f5ea', char: 'yun' },
    park: { place: '박OO 씨네 집 안', bg: 'scenes/park.svg', color: '#fbe3dc', char: 'park' },
  };

  // 이름·연락처 대신 익명 무작위 값만 쓴다. 탭을 닫으면 사라진다.
  let sid = sessionStorage.getItem('sid');
  if (!sid) {
    sid = crypto.randomUUID();
    sessionStorage.setItem('sid', sid);
  }

  let config = null;
  let current = null;
  let returnFocus = null;
  let typer = null;
  let fullText = '';
  let afterTyping = null;
  const states = {};

  // 인물별 대화와 남은 횟수는 이 탭(sessionStorage)에만 둔다.
  let saved = {};
  try {
    saved = JSON.parse(sessionStorage.getItem('chat')) || {};
  } catch (e) {
    saved = {};
  }
  const persist = () => {
    const out = {};
    for (const [id, s] of Object.entries(states)) {
      out[id] = { messages: s.messages, remaining: s.remaining, greeted: s.greeted, endedShown: s.endedShown };
    }
    sessionStorage.setItem('chat', JSON.stringify(out));
  };

  const ready = Promise.all([
    fetch('/api/personas').then((r) => r.json()),
    fetch(`/api/status?sid=${encodeURIComponent(sid)}`)
      .then((r) => r.json())
      .catch(() => ({})),
  ]).then(([c, status]) => {
    config = c;
    input.maxLength = c.maxLength;
    for (const [id, p] of Object.entries(c.personas)) {
      const old = saved[id] || {};
      states[id] = {
        messages: old.messages || [{ who: 'bot', text: p.greeting }],
        // 횟수는 인물마다 따로, 서버가 센 값을 기준으로 맞춘다.
        remaining: status.remaining && id in status.remaining ? status.remaining[id] : (old.remaining ?? c.maxQuestions),
        busy: false,
        greeted: Boolean(old.greeted),
        endedShown: Boolean(old.endedShown),
      };
    }
    Notes.setPersonas(c.personas, c.noteOrder);
  });

  function finishTyping() {
    if (typer) {
      clearInterval(typer);
      typer = null;
    }
    textEl.textContent = fullText;
    box.classList.remove('typing');
    const next = afterTyping;
    afterTyping = null;
    if (next) next();
  }

  // 인물의 말은 한 글자씩, 학생의 말과 이미 본 말은 바로 보여 준다.
  function showLast(animate, onDone, override) {
    const s = states[current];
    const m = override || s.messages[s.messages.length - 1];
    tabEl.textContent = m.who === 'me' ? '나' : m.who === 'notice' ? config.noticeLabel : config.personas[current].name;
    box.classList.toggle('me', m.who === 'me');
    fullText = m.text;
    srEl.textContent = m.text;
    if (typer) clearInterval(typer);
    typer = null;
    afterTyping = onDone || null;
    if (!animate || reduceMotion.matches) {
      textEl.textContent = fullText;
      box.classList.remove('typing');
      finishTyping();
      return;
    }
    let i = 0;
    textEl.textContent = '';
    box.classList.add('typing');
    typer = setInterval(() => {
      i += 1;
      textEl.textContent = fullText.slice(0, i);
      if (i >= fullText.length) finishTyping();
    }, window.__typeMs || 35);
  }

  function renderHistory() {
    historyList.replaceChildren();
    for (const m of states[current].messages) {
      const li = document.createElement('li');
      li.className = m.who;
      const who = document.createElement('strong');
      who.textContent = m.who === 'me' ? '나' : config.personas[current].name;
      const body = document.createElement('span');
      body.textContent = m.text;
      li.append(who, body);
      historyList.appendChild(li);
    }
    historyEl.scrollTop = historyEl.scrollHeight;
  }

  function setHistory(open) {
    historyEl.hidden = !open;
    historyBtn.setAttribute('aria-expanded', String(open));
    if (open) {
      renderHistory();
      $('sv-history-close').focus();
    } else if (!view.hidden) {
      historyBtn.focus();
    }
  }

  function renderStatus() {
    const s = states[current];
    const done = s.remaining <= 0;
    const ended = done && s.endedShown;
    remainEl.textContent = `남은 질문 ${s.remaining}번`;
    input.disabled = done;
    sendBtn.disabled = s.busy || done;
    input.hidden = ended;
    sendBtn.hidden = ended;
    noteBtn.hidden = !ended;
    noteBtn.textContent = Notes.has(current) ? '취재 수첩 고치기' : '취재 수첩 쓰기';
  }

  // 질문 3번을 다 쓰면 종료 문구를 보여 준 뒤 취재 수첩 버튼을 연다.
  function showEnded(id) {
    const s = states[id];
    if (s.endedShown) return;
    s.endedShown = true;
    s.messages.push({ who: 'bot', text: config.ended });
    persist();
    if (current === id) {
      renderStatus();
      showLast(true);
      if (!historyEl.hidden) renderHistory();
    }
  }

  // 지도에서 쓰는 인물 그림(코드가 만든 고정 SVG)을 크게 보여 준다.
  function drawCharacter(name) {
    const doc = new DOMParser().parseFromString(
      `<svg xmlns="http://www.w3.org/2000/svg">${Characters[name]()}</svg>`,
      'image/svg+xml'
    );
    charEl.replaceChildren(...[...doc.documentElement.childNodes].map((n) => document.importNode(n, true)));
  }

  function loadScene(id) {
    const sc = SCENES[id];
    const p = config.personas[id];
    view.style.setProperty('--sv-color', sc.color);
    placeEl.textContent = sc.place;
    fallback.hidden = false;
    bg.hidden = true;
    bg.onload = () => {
      bg.hidden = false;
      fallback.hidden = true;
    };
    bg.onerror = () => {
      bg.hidden = true;
      fallback.hidden = false;
    };
    bg.src = sc.bg;
    drawCharacter(sc.char);
  }

  async function open(id, focusBack) {
    await ready;
    if (!states[id] || !SCENES[id]) return;
    if (current) finishTyping();
    if (focusBack) returnFocus = focusBack;
    current = id;
    input.value = '';
    loadScene(id);
    setHistory(false);
    renderStatus();
    const s = states[id];
    if (s.remaining <= 0) showEnded(id);
    renderStatus();
    // 처음 만나는 인물의 인사만 한 글자씩 보여 준다.
    showLast(!s.greeted);
    s.greeted = true;
    persist();
    view.hidden = false;
    document.body.classList.add('scene-open');
    input.focus();
  }

  function close() {
    if (current) finishTyping();
    view.hidden = true;
    document.body.classList.remove('scene-open');
    current = null;
    if (returnFocus) returnFocus.focus();
  }

  async function send() {
    const id = current;
    const s = states[id];
    const question = input.value.trim();
    if (!id || s.busy || s.remaining <= 0 || !question) return;
    s.busy = true;
    s.messages.push({ who: 'me', text: question });
    input.value = '';
    renderStatus();
    showLast(false);
    if (!historyEl.hidden) renderHistory();
    // 학생의 질문이 잠깐 보이도록 답이 빨리 와도 조금 기다린다.
    const pause = new Promise((r) => setTimeout(r, window.__qPauseMs ?? 900));
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sid, persona: id, question, student: sessionStorage.getItem('student-id') || undefined }),
      });
      const data = await res.json();
      await pause;
      if (!res.ok) throw new Error(data.error);
      if (data.notice) {
        // 안내는 기록에 남기지 않고, 보낸 질문도 저장하지 않는다. 횟수도 그대로다.
        s.messages.pop();
        s.busy = false;
        persist();
        if (current === id) {
          renderStatus();
          showLast(false, null, { who: 'notice', text: data.notice });
          if (!historyEl.hidden) renderHistory();
        }
        return;
      }
      s.messages.push({ who: 'bot', text: data.answer });
      s.remaining = data.remaining;
    } catch (err) {
      s.messages.push({ who: 'bot', text: '지금은 답을 가져오지 못했어요. 잠시 뒤 다시 보내 주세요.' });
    }
    s.busy = false;
    persist();
    if (current === id) {
      renderStatus();
      const last = s.remaining <= 0 ? () => setTimeout(() => showEnded(id), 1500) : null;
      showLast(true, last);
      if (!historyEl.hidden) renderHistory();
    } else if (s.remaining <= 0) {
      showEnded(id);
    }
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    send();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      send();
    }
  });
  box.addEventListener('click', (e) => {
    if (e.target !== historyBtn && typer) finishTyping();
  });
  box.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target === box) {
      e.preventDefault();
      if (typer) finishTyping();
    }
  });
  historyBtn.addEventListener('click', () => setHistory(true));
  $('sv-history-close').addEventListener('click', () => setHistory(false));
  historyEl.addEventListener('click', (e) => {
    if (e.target === historyEl) setHistory(false);
  });
  noteBtn.addEventListener('click', () => {
    const id = current;
    Notes.openForm(
      id,
      (completed) => {
        if (current === id) renderStatus();
        if (completed) {
          close();
          Notes.finale();
        }
      },
      noteBtn
    );
  });
  $('sv-back').addEventListener('click', close);
  view.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!historyEl.hidden) setHistory(false);
    else close();
  });

  return { open, close };
})();
