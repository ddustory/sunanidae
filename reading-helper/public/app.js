const STORAGE_KEY = 'garam-reading-state-v2';
const STEP_NAMES = ['읽기 태도 점검', '기사 읽기', '생각 나누기', '읽기 태도 재점검'];
const LAST_STEP = 4;
const MIN_SUMMARY = 20;

const defaultState = { step: 0, studentNo: '', pre: {}, post: {}, postReflection: '', summary: '', introSeen: false, chatIntroSeen: false };
let state = loadState();
let materials = null;

const FACES = ['basic', 'curious', 'hint', 'point'];

function validStudentNo(value) {
  const n = Number(value);
  return /^\d{4}$/.test(String(value)) && Number.isInteger(n) && n >= 1000 && n <= 9999;
}

function loadState() {
  try {
    const saved = Object.assign({}, defaultState, JSON.parse(localStorage.getItem(STORAGE_KEY)));
    // 4자리 번호가 아닌 예전 기록은 번호 입력부터 다시 시작한다
    if (saved.studentNo !== '' && !validStudentNo(saved.studentNo)) return Object.assign({}, defaultState);
    if (saved.step > 0 && !validStudentNo(saved.studentNo)) saved.step = 0;
    return saved;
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
  if (completed === 2) body.summary = state.summary;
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
  if (state.step === 0) return validStudentNo(state.studentNo);
  if (!materials) return false;
  if (state.step === 1) return allAnswered(state.pre);
  if (state.step === 2) return Array.from(state.summary.trim()).length >= MIN_SUMMARY;
  if (state.step === 4) return allAnswered(state.post) && state.postReflection.trim().length > 0;
  return true;
}

function updateNav() {
  $('prevBtn').disabled = state.step === 0 || chatBusy;
  $('nextBtn').textContent = state.step === 2 ? '다 읽었어요' : state.step === 3 ? '이야기 마치기' : state.step === 4 ? '마치기' : '다음';
  $('nextBtn').hidden = false;
  $('nextBtn').classList.toggle('finish', state.step === 2);
  $('helpBtn').hidden = state.step === 0;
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
let chatMax = 11;

let lastFace = null;

function addBubble(kind, text, face) {
  const log = $('chatLog');
  const isAi = kind.split(' ')[0] === 'ai';
  const row = document.createElement('div');
  row.className = `row ${isAi ? 'ai' : 'me'}`;
  const bubble = document.createElement('div');
  bubble.className = `bubble ${kind}`;
  const p = document.createElement('p');
  p.textContent = text;
  bubble.append(p);
  if (isAi) {
    const f = FACES.includes(face) ? face : 'basic';
    const img = document.createElement('img');
    img.className = 'avatar';
    img.src = `img/chatbot-${f}.svg`;
    img.alt = '';
    const pending = kind.includes('pending');
    if (!pending && f !== lastFace) img.classList.add('bounce');
    if (!pending) lastFace = f;

    const col = document.createElement('div');
    const who = document.createElement('p');
    who.className = 'who';
    who.textContent = '물음이 · AI 챗봇';
    col.append(who, bubble);
    if (!kind.includes('pending')) {
      const tag = document.createElement('span');
      tag.className = 'ai-tag';
      tag.textContent = 'AI가 만든 답';
      bubble.append(tag);
    }
    row.append(img, col);
  } else {
    row.append(bubble);
  }
  log.append(row);
  row.scrollIntoView({ block: 'nearest' });
  return row;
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
  lastFace = null;
  showChatNotice('');
  setChatEnabled(false);
  try {
    const res = await fetch(`/api/chat/history?studentNo=${encodeURIComponent(state.studentNo)}`);
    if (!res.ok) throw new Error('bad status');
    const h = await res.json();
    chatMax = h.max;
    // 처음 한 번만 챗봇이 자기소개를 한다
    if (!state.chatIntroSeen && h.messages.length === 0 && materials && materials.chatIntro) {
      addBubble('ai', materials.chatIntro, 'basic');
      state.chatIntroSeen = true;
      saveState();
    }
    addBubble('ai', h.firstMessage, 'basic');
    h.messages.forEach((m) => {
      if (m.role === 'student') addBubble('me', m.text);
      else if (m.role === 'ai') addBubble('ai', m.text, m.face);
      else addWarn(m.text);
    });
    setChatMeta(h.remaining);
    chatLocked = h.stopped || h.remaining <= 0;
    if (h.stopped) showChatNotice('선생님께 먼저 이야기해 주세요. [이야기 마치기]를 눌러도 돼요.');
    else if (h.remaining <= 0) showChatNotice(`번을 모두 썼어요. [이야기 마치기]를 눌러 주세요.`);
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
        addBubble('ai', data.reply, data.face);
      }
      setChatMeta(data.remaining);
      if (data.stopped) {
        chatLocked = true;
        showChatNotice('선생님께 먼저 이야기해 주세요. [이야기 마치기]를 눌러도 돼요.');
      } else if (data.remaining <= 0) {
        chatLocked = true;
        showChatNotice(`번을 모두 썼어요. [이야기 마치기]를 눌러 주세요.`);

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

function updateSummaryCount() {
  const n = Array.from(state.summary.trim()).length;
  $('summaryCount').textContent = n >= MIN_SUMMARY ? `${n}자` : `${n}자 (${MIN_SUMMARY}자 이상 써 주세요)`;
}

// 신문 기사처럼 보이는 기사 상자를 만든다 (읽기 단계와 대화 단계에서 같은 기사를 보여 준다)
function buildArticle(article) {
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const box = el('article', 'news');

  const head = el('div', 'news-head');
  head.append(el('span', 'news-outlet', article.outlet || ''), el('span', 'news-section', article.section || ''));
  box.append(head, el('h3', '', article.title), el('p', 'subtitle', article.subtitle));

  const meta = el('div', 'news-meta');
  const name = article.reporter || '';
  meta.append(el('span', 'news-avatar', name.charAt(0)), el('span', 'news-reporter', name), el('span', 'news-date', article.date || ''));
  box.append(meta);

  if (article.photo) {
    const fig = el('figure');
    const img = el('img');
    img.src = article.photo;
    img.alt = article.photoAlt || '';
    fig.append(img, el('figcaption', '', article.photoCaption || ''));
    box.append(fig);
  }

  const body = el('div', 'body');
  article.body.forEach((text, i) => {
    const p = el('p');
    if (i === 0 && article.bylinePrefix) p.append(el('span', 'byline', article.bylinePrefix + ' '));
    p.append(text);
    body.append(p);
  });
  box.append(body);
  return box;
}

function renderMaterials() {
  const { issue, article, checklist } = materials;
  $('issueTitle').textContent = issue.title;
  $('issueNotice').textContent = issue.notice;
  $('articleMount').replaceChildren(buildArticle(article));
  $('chatArticleMount').replaceChildren(buildArticle(article));
  // 좁은 화면에서는 [기사 다시 보기] 버튼으로 기사를 펼치고 접는다 (PC에서는 항상 펼쳐 둠)
  $('chatArticleBox').classList.remove('open');
  if (article.summaryPrompt) $('summaryLabel').textContent = article.summaryPrompt;
  if (article.summaryPlaceholder) $('summaryInput').placeholder = article.summaryPlaceholder;

  $('postReflectionLabel').textContent = checklist.postQuestion;
  renderChecklist($('preChecklist'), 'pre');
  renderChecklist($('postChecklist'), 'post');
}

// ----- 소개 창 / 마무리 창 -----
let introPage = 0;

function setFace(imgEl, face) {
  imgEl.src = `img/chatbot-${FACES.includes(face) ? face : 'basic'}.svg`;
  imgEl.style.animation = 'none';
  void imgEl.offsetWidth;
  imgEl.style.animation = '';
}

function fillList(ul, entries, numbered) {
  ul.replaceChildren(
    ...entries.map((e, i) => {
      const li = document.createElement('li');
      if (typeof e === 'string') {
        li.textContent = e;
      } else {
        const b = document.createElement('b');
        if (numbered) {
          const n = document.createElement('span');
          n.className = 'num';
          n.textContent = i + 1;
          b.append(n);
        }
        b.append(e.head);
        li.append(b, e.text);
      }
      return li;
    })
  );
}

function fillBubbles(box, lines) {
  box.replaceChildren(
    ...lines.map((t) => {
      const p = document.createElement('p');
      p.textContent = t;
      return p;
    })
  );
}

function renderIntro() {
  const pages = materials.onboarding.pages;
  const page = pages[introPage];
  const last = introPage === pages.length - 1;
  $('introTitle').textContent = page.title;
  $('introLead').textContent = page.lead;
  fillList($('introList'), page.steps || page.items, Boolean(page.steps));
  fillBubbles($('introBubbles'), page.bubbles || []);
  setFace($('introFace'), page.face);
  $('introDots').replaceChildren(
    ...pages.map((_, i) => {
      const s = document.createElement('span');
      if (i === introPage) s.className = 'on';
      return s;
    })
  );
  $('introPrev').hidden = introPage === 0;
  $('introNext').textContent = last ? page.lastButton || '시작하기' : '다음';
}

function openIntro() {
  if (!materials || !materials.onboarding) return;
  introPage = 0;
  renderIntro();
  $('introOverlay').hidden = false;
  $('introNext').focus();
}

function closeIntro() {
  $('introOverlay').hidden = true;
  state.introSeen = true;
  saveState();
}

async function openFarewell() {
  const f = materials && materials.farewell;
  if (!f) return;
  let count = '';
  try {
    const res = await fetch(`/api/chat/history?studentNo=${encodeURIComponent(state.studentNo)}`);
    if (res.ok) {
      const h = await res.json();
      const n = h.messages.filter((m) => m.role === 'student').length;
      if (n > 0) count = ` (${n}번)`;
    }
  } catch (e) {
    // 기록을 못 가져와도 마무리 창은 보여 준다
  }
  $('farewellTitle').textContent = f.title;
  $('farewellDoneTitle').textContent = f.doneTitle;
  $('farewellNextTitle').textContent = f.nextTitle;
  fillList($('farewellDone'), f.done.map((t) => t.replace('{count}', count)));
  fillList($('farewellNext'), f.next);
  fillBubbles($('farewellBubbles'), f.bubbles || []);
  $('farewellClose').textContent = f.button || '마치기';
  setFace($('farewellFace'), f.face);
  $('farewellOverlay').hidden = false;
  $('farewellClose').focus();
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
  $('summaryInput').value = state.summary;
  updateSummaryCount();
  $('summaryInput').addEventListener('input', (e) => {
    state.summary = e.target.value;
    saveState();
    updateSummaryCount();
    updateNav();
  });
  $('studentNo').addEventListener('input', (e) => {
    e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4);
    state.studentNo = e.target.value;
    saveState();
    updateNav();
  });
  $('postReflection').addEventListener('input', (e) => {
    state.postReflection = e.target.value;
    saveState();
    updateNav();
  });
  $('chatArticleToggle').addEventListener('click', () => {
    const open = $('chatArticleBox').classList.toggle('open');
    $('chatArticleToggle').textContent = open ? '기사 접기' : '기사 다시 보기';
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
    if (!canGoNext()) return;
    const leaving = state.step;
    reportProgress(leaving);
    if (leaving >= LAST_STEP) {
      openFarewell();
      return;
    }
    state.step += 1;
    saveState();
    render();
    if (leaving === 0 && !state.introSeen) openIntro();
  });

  $('helpBtn').addEventListener('click', openIntro);
  $('introPrev').addEventListener('click', () => {
    if (introPage > 0) {
      introPage -= 1;
      renderIntro();
    }
  });
  $('introNext').addEventListener('click', () => {
    if (introPage < materials.onboarding.pages.length - 1) {
      introPage += 1;
      renderIntro();
    } else {
      closeIntro();
    }
  });
  $('farewellClose').addEventListener('click', () => {
    $('farewellOverlay').hidden = true;
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('introOverlay').hidden) closeIntro();
    if (!$('farewellOverlay').hidden) $('farewellOverlay').hidden = true;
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
