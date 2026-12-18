const STORAGE_KEY = 'garam-reading-state-v2';
const STEP_NAMES = ['읽기 태도 점검', '기사 읽기', '생각 나누기', '읽기 태도 재점검'];
const LAST_STEP = 5;

const defaultState = { step: 0, studentNo: '', pre: {}, post: {}, postReflection: '' };
let state = loadState();
let materials = null;

function loadState() {
  try {
    return Object.assign({}, defaultState, JSON.parse(localStorage.getItem(STORAGE_KEY)));
  } catch (e) {
    return Object.assign({}, defaultState);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

// 교사 화면용 진행 기록: 마친 단계 번호와 점검표 점수를 서버에 알린다(학생 번호로만). 실패해도 수업은 그대로 진행한다
function reportProgress(completed) {
  const body = { studentNo: state.studentNo, completed };
  if (completed === 1) body.answers = state.pre;
  if (completed === 4) {
    body.answers = state.post;
    body.reflection = state.postReflection;
  }
  fetch('/api/progress', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  }).catch(() => {});
}

const $ = (id) => document.getElementById(id);

function allAnswered(answers) {
  return materials.checklist.items.every((item) => answers[item.id] >= 1);
}

function canGoNext() {
  if (state.step === 0) {
    const n = Number(state.studentNo);
    return Number.isInteger(n) && n >= 1 && n <= 99;
  }
  if (!materials) return false;
  if (state.step === 1) return allAnswered(state.pre);
  if (state.step === 4) return allAnswered(state.post) && state.postReflection.trim().length > 0;
  return true;
}

function updateNav() {
  $('prevBtn').disabled = state.step === 0 || chatBusy;
  $('nextBtn').textContent = state.step === 2 ? '다 읽었어요' : state.step === 3 ? '이야기 마치기' : '다음';
  $('nextBtn').hidden = state.step === LAST_STEP;
  $('nextBtn').disabled = !canGoNext() || chatBusy;
}

function render() {
  document.querySelectorAll('.step').forEach((el) => {
    el.hidden = Number(el.dataset.step) !== state.step;
  });

  // 진행 막대는 1~4단계만 표시한다 (시작·준비 중 화면은 막대 밖)
  $('progressFill').style.width = (Math.min(Math.max(state.step - 1, 0), 3) / 3) * 100 + '%';
  document.querySelectorAll('#progressSteps li').forEach((li, i) => {
    li.classList.toggle('current', i === state.step - 1);
    li.classList.toggle('done', i < state.step - 1);
  });

  updateNav();
  renderCompare();
  if (state.step === 3) loadChat();
  window.scrollTo(0, 0);
}

// ----- 3단계: 생각 나누기 (채팅) -----
let chatBusy = false;
let chatLoadedFor = null;
let chatLocked = false;
let chatMax = 10;

function addBubble(kind, text) {
  const log = $('chatLog');
  const div = document.createElement('div');
  div.className = `bubble ${kind}`;
  const p = document.createElement('p');
  p.textContent = text;
  div.append(p);
  if (kind === 'ai') {
    const tag = document.createElement('span');
    tag.className = 'ai-tag';
    tag.textContent = 'AI가 만든 답';
    div.append(tag);
  }
  log.append(div);
  div.scrollIntoView({ block: 'nearest' });
  return div;
}

function addWarn(text) {
  const div = document.createElement('div');
  div.className = 'warn-box';
  div.textContent = text;
  $('chatLog').append(div);
  div.scrollIntoView({ block: 'nearest' });
}

function setChatMeta(remaining) {
  $('chatMeta').textContent = `남은 횟수 ${remaining}/${chatMax}`;
}

// 서버 safety.js 와 같은 방식(소문자, 공백 제거)으로 비교한다
function hasAbuseWord(text) {
  const words = (materials && materials.safety && materials.safety.abuseWords) || [];
  const n = text.toLowerCase().replace(/\s+/g, '');
  return words.some((w) => n.includes(w.toLowerCase().replace(/\s+/g, '')));
}

function refreshChatSend() {
  const abusive = hasAbuseWord($('chatInput').value);
  $('chatHint').hidden = !abusive;
  $('chatSend').disabled = $('chatInput').disabled || abusive;
}

function setChatEnabled(enabled) {
  $('chatInput').disabled = !enabled;
  refreshChatSend();
  if (enabled) $('chatInput').focus();
}

function showChatNotice(text) {
  const box = $('chatNotice');
  box.textContent = text;
  box.hidden = !text;
}

async function loadChat() {
  if (chatLoadedFor === state.studentNo) return;
  chatLoadedFor = state.studentNo;
  $('chatLog').replaceChildren();
  showChatNotice('');
  setChatEnabled(false);
  try {
    const res = await fetch(`/api/chat/history?studentNo=${encodeURIComponent(state.studentNo)}`);
    if (!res.ok) throw new Error('bad status');
    const h = await res.json();
    chatMax = h.max;
    addBubble('ai', h.firstMessage);
    h.messages.forEach((m) => {
      if (m.role === 'student') addBubble('me', m.text);
      else if (m.role === 'ai') addBubble('ai', m.text);
      else addWarn(m.text);
    });
    setChatMeta(h.remaining);
    chatLocked = h.stopped || h.remaining <= 0;
    if (h.stopped) showChatNotice('선생님께 먼저 이야기해 주세요. [이야기 마치기]를 눌러도 돼요.');
    else if (h.remaining <= 0) showChatNotice('10번을 모두 썼어요. [이야기 마치기]를 눌러 주세요.');
    setChatEnabled(!chatLocked);
  } catch (e) {
    chatLoadedFor = null;
    showChatNotice('대화를 불러오지 못했어요. 선생님께 알려 주세요.');
  }
}

async function sendChat(event) {
  event.preventDefault();
  if (chatBusy || chatLocked) return;
  const input = $('chatInput');
  if (hasAbuseWord(input.value)) return;
  const message = input.value;
  chatBusy = true;
  setChatEnabled(false);
  updateNav();
  showChatNotice('');
  const thinking = addBubble('ai pending', 'AI가 생각하고 있어요…');
  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentNo: state.studentNo, message })
    });
    const data = await res.json();
    thinking.remove();
    if (!res.ok) {
      showChatNotice(data.error || '지금은 보낼 수 없어요.');
    } else {
      if (!(data.blocked && data.guard === 'length')) {
        input.value = '';
        $('chatCount').textContent = '0/300';
      }
      if (data.blocked) {
        if (data.studentText) addBubble('me', data.studentText);
        addWarn(data.message);
      } else {
        addBubble('me', message.trim());
        addBubble('ai', data.reply);
      }
      setChatMeta(data.remaining);
      if (data.stopped) {
        chatLocked = true;
        showChatNotice('선생님께 먼저 이야기해 주세요. [이야기 마치기]를 눌러도 돼요.');
      } else if (data.remaining <= 0) {
        chatLocked = true;
        showChatNotice('10번을 모두 썼어요. 잠시 뒤 다음으로 넘어가요.');
        setTimeout(() => {
          if (state.step === 3) {
            reportProgress(3);
            state.step = 4;
            saveState();
            render();
          }
        }, 4000);
      }
    }
  } catch (e) {
    thinking.remove();
    showChatNotice('서버와 연결이 끊겼어요. 잠시 뒤에 다시 보내 줘.');
  } finally {
    chatBusy = false;
    setChatEnabled(!chatLocked);
    updateNav();
  }
}

function renderChecklist(container, key) {
  const { scale, items } = materials.checklist;
  container.replaceChildren(
    ...items.map((item, idx) => {
      const fs = document.createElement('fieldset');
      const legend = document.createElement('legend');
      legend.textContent = `${idx + 1}) ${item.text}`;
      const row = document.createElement('div');
      row.className = 'scale';
      scale.forEach((s) => {
        const label = document.createElement('label');
        label.className = 'choice';
        const input = document.createElement('input');
        input.type = 'radio';
        input.name = `${key}-${item.id}`;
        input.value = s.value;
        input.checked = state[key][item.id] === s.value;
        input.addEventListener('change', () => {
          state[key][item.id] = s.value;
          saveState();
          updateNav();
          renderCompare();
        });
        const span = document.createElement('span');
        span.textContent = `${s.label}(${s.value})`;
        label.append(input, span);
        row.append(label);
      });
      fs.append(legend, row);
      return fs;
    })
  );
}

function renderCompare() {
  const box = $('compareBox');
  if (!materials || !allAnswered(state.pre) || !allAnswered(state.post)) {
    box.hidden = true;
    return;
  }
  const table = document.createElement('table');
  const head = table.createTHead().insertRow();
  ['문항', '처음', '지금', '차이'].forEach((t) => {
    const th = document.createElement('th');
    th.textContent = t;
    head.append(th);
  });
  const body = table.createTBody();
  materials.checklist.items.forEach((item, idx) => {
    const pre = state.pre[item.id];
    const post = state.post[item.id];
    const diff = post - pre;
    const row = body.insertRow();
    [`${idx + 1}번`, pre, post, diff > 0 ? `+${diff}` : String(diff)].forEach((v) => {
      row.insertCell().textContent = v;
    });
  });
  $('compareTable').replaceChildren(table);
  box.hidden = false;
}

function renderMaterials() {
  const { issue, article, checklist } = materials;
  $('issueTitle').textContent = issue.title;
  $('issueNotice').textContent = issue.notice;
  $('articleTitle').textContent = article.title;
  $('articleSubtitle').textContent = article.subtitle;

  $('articleBody').replaceChildren(
    ...article.body.map((text) => {
      const p = document.createElement('p');
      p.textContent = text;
      return p;
    })
  );

  $('postReflectionLabel').textContent = checklist.postQuestion;
  renderChecklist($('preChecklist'), 'pre');
  renderChecklist($('postChecklist'), 'post');
}

function setup() {
  $('progressSteps').replaceChildren(
    ...STEP_NAMES.map((name) => {
      const li = document.createElement('li');
      li.textContent = name;
      return li;
    })
  );

  $('studentNo').value = state.studentNo;
  $('postReflection').value = state.postReflection;

  $('studentNo').addEventListener('input', (e) => {
    state.studentNo = e.target.value;
    saveState();
    updateNav();
  });
  $('postReflection').addEventListener('input', (e) => {
    state.postReflection = e.target.value;
    saveState();
    updateNav();
  });
  $('chatForm').addEventListener('submit', sendChat);
  $('chatInput').addEventListener('input', (e) => {
    $('chatCount').textContent = `${Array.from(e.target.value).length}/300`;
    refreshChatSend();
  });

  $('prevBtn').addEventListener('click', () => {
    if (state.step > 0) {
      state.step -= 1;
      saveState();
      render();
    }
  });
  $('nextBtn').addEventListener('click', () => {
    if (!canGoNext() || state.step >= LAST_STEP) return;
    reportProgress(state.step);
    state.step += 1;
    saveState();
    render();
  });

  render();
}

async function init() {
  setup();
  try {
    const res = await fetch('/api/materials');
    if (!res.ok) throw new Error('bad status');
    materials = await res.json();
    renderMaterials();
    render();
  } catch (e) {
    const err = $('loadError');
    err.textContent = '수업 자료를 불러오지 못했어요. 선생님께 알려 주세요.';
    err.hidden = false;
  }
}

init();
