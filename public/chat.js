const Chat = (() => {
  const panel = document.getElementById('chat');
  const nameEl = document.getElementById('chat-name');
  const roleEl = document.getElementById('chat-role');
  const aiEl = document.getElementById('chat-ai');
  const remainEl = document.getElementById('chat-remaining');
  const log = document.getElementById('chat-log');
  const form = document.getElementById('chat-form');
  const input = document.getElementById('chat-input');
  const sendBtn = document.getElementById('chat-send');
  const closeBtn = document.getElementById('chat-close');

  // 이름·연락처 대신 익명 무작위 값만 쓴다. 탭을 닫으면 사라진다.
  let sid = sessionStorage.getItem('sid');
  if (!sid) {
    sid = crypto.randomUUID();
    sessionStorage.setItem('sid', sid);
  }

  let config = null;
  let current = null;
  let returnFocus = null;
  const states = {};

  const ready = fetch('/api/personas')
    .then((r) => r.json())
    .then((c) => {
      config = c;
      aiEl.textContent = c.aiNotice;
      input.maxLength = c.maxLength;
      for (const [id, p] of Object.entries(c.personas)) {
        states[id] = { messages: [{ who: 'bot', text: p.greeting }], remaining: c.maxQuestions, busy: false };
      }
    });

  function addBubble(who, text) {
    const b = document.createElement('div');
    b.className = `bubble ${who}`;
    b.textContent = text;
    log.appendChild(b);
    log.scrollTop = log.scrollHeight;
  }

  function render() {
    const p = config.personas[current];
    const s = states[current];
    nameEl.textContent = p.name;
    roleEl.textContent = p.role;
    remainEl.textContent = `남은 질문 ${s.remaining}번`;
    log.replaceChildren();
    for (const m of s.messages) addBubble(m.who, m.text);
    sendBtn.disabled = s.busy;
  }

  async function open(id, focusBack) {
    await ready;
    if (!states[id]) return;
    if (focusBack) returnFocus = focusBack;
    current = id;
    input.value = '';
    render();
    panel.hidden = false;
    document.body.classList.add('chat-open');
    input.focus();
  }

  function close() {
    panel.hidden = true;
    document.body.classList.remove('chat-open');
    current = null;
    if (returnFocus) returnFocus.focus();
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = current;
    const s = states[id];
    const question = input.value.trim();
    if (!id || s.busy || !question) return;
    s.busy = true;
    s.messages.push({ who: 'me', text: question });
    input.value = '';
    render();
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sid, persona: id, question }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      s.messages.push({ who: 'bot', text: data.answer });
      s.remaining = data.remaining;
    } catch (err) {
      s.messages.push({ who: 'bot', text: '지금은 답을 가져오지 못했어요. 잠시 뒤 다시 보내 주세요.' });
    }
    s.busy = false;
    if (current === id) render();
  });

  closeBtn.addEventListener('click', close);
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });

  return { open, close };
})();
