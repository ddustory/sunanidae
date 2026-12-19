// 인물별 취재 수첩. 반-번호와 함께 서버 메모리(store)에만 저장하고, AI에는 보내지 않는다.
const Notes = (() => {
  const $ = (id) => document.getElementById(id);
  const KEY = 'records';
  const OVERALL_KEY = 'records-overall';
  const VIEW_KEY = 'records-view';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const form = $('note-form');
  const book = $('note-book');
  const finaleMsg = $('finale-msg');
  const bookBtn = $('book-btn');
  const error = $('nf-error');
  const fields = [$('nf-1'), $('nf-2'), $('nf-3'), $('nf-4')];
  const trustRadios = [...form.querySelectorAll('input[name="nf-trust"]')];
  const radios = [...form.querySelectorAll('input[name="nf-choice"]')];
  const overall = $('book-overall');
  const view = $('book-view');

  let names = {};
  let roles = {};
  let colors = {};
  let personaOrder = [];
  let records = {};
  try {
    records = JSON.parse(sessionStorage.getItem(KEY)) || {};
  } catch (e) {
    records = {};
  }

  // 반-번호와 취재 수첩은 서버 메모리에만 보낸다(파일·DB 저장 없음). AI에는 보내지 않는다.
  const STUDENT_KEY = 'student-id';
  const studentId = () => sessionStorage.getItem(STUDENT_KEY);
  function post(url, body) {
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).catch(() => {});
  }
  function startStudent(id) {
    sessionStorage.setItem(STUDENT_KEY, id);
    post('/api/student/start', { id }).then(syncAll);
  }
  function syncAll() {
    const id = studentId();
    if (!id) return;
    Object.entries(records).forEach(([persona, note]) => post('/api/student/note', { id, persona, note }));
    post('/api/student/note', {
      id,
      overall: sessionStorage.getItem(OVERALL_KEY) || '',
      view: sessionStorage.getItem(VIEW_KEY) || '',
    });
  }

  let formId = null;
  let formDone = null;
  let formReturn = null;
  let bookReturn = null;

  const persist = () => sessionStorage.setItem(KEY, JSON.stringify(records));
  const has = (id) => Boolean(records[id]);
  const order = () => Object.keys(names);
  const allDone = () => order().length > 0 && order().every(has);

  // 지도 말풍선 옆에 ✓ 표시를 붙인다. 지도가 아직 없으면 지도를 만든 뒤 refreshMarks 로 붙인다.
  function mark(id) {
    const bubble = document.getElementById(`place-${id}`);
    if (!bubble || bubble.parentElement.querySelector('.check')) return;
    const check = document.createElement('span');
    check.className = 'check';
    check.textContent = '✓';
    check.setAttribute('aria-label', '취재 수첩 저장됨');
    bubble.parentElement.appendChild(check);
  }

  function refreshMarks() {
    Object.keys(records).forEach(mark);
  }

  function setPersonas(personas, noteOrder) {
    roles = Object.fromEntries(Object.entries(personas).map(([id, p]) => [id, p.noteRole]));
    colors = Object.fromEntries(Object.entries(personas).map(([id, p]) => [id, p.noteColor]));
    personaOrder = noteOrder || Object.keys(personas);
    names = Object.fromEntries(Object.entries(personas).map(([id, p]) => [id, p.name]));
    refreshMarks();
  }

  function openForm(id, onSaved, returnTo) {
    formId = id;
    formDone = onSaved;
    formReturn = returnTo || null;
    const r = records[id] || {};
    $('note-title').textContent = `취재 수첩 · ${names[id]}`;
    fields[0].value = r.value || '';
    fields[1].value = r.evidence || '';
    fields[2].value = r.trustReason || '';
    fields[3].value = r.reason || '';
    trustRadios.forEach((el) => {
      el.checked = el.value === r.trust;
    });
    radios.forEach((el) => {
      el.checked = el.value === r.choice;
    });
    error.textContent = '';
    setCriteria(false);
    fields.forEach(updateCount);
    form.hidden = false;
    fields[0].focus();
  }

  function updateCount(el) {
    $(`nf-count-${el.id.slice(3)}`).textContent = `${el.value.length}/200`;
  }

  function setCriteria(open) {
    $('nf-criteria').hidden = !open;
    $('nf-crit-btn').setAttribute('aria-expanded', String(open));
    $('nf-crit-btn').textContent = open ? '평가 기준 접기' : '평가 기준 보기';
  }

  function closeForm() {
    form.hidden = true;
    if (formReturn) formReturn.focus();
    formId = null;
  }

  function save() {
    const choice = radios.find((el) => el.checked);
    const trust = trustRadios.find((el) => el.checked);
    if (!trust) {
      error.textContent = '3번에서 "믿을 만하다"와 "더 따져 봐야 한다" 중 하나를 고르십시오.';
      return;
    }
    if (!choice) {
      error.textContent = '4번에서 "인정했다"와 "넘겼다" 중 하나를 고르십시오.';
      return;
    }
    const wasComplete = allDone();
    records[formId] = {
      value: fields[0].value.trim(),
      evidence: fields[1].value.trim(),
      trust: trust.value,
      trustReason: fields[2].value.trim(),
      choice: choice.value,
      reason: fields[3].value.trim(),
    };
    persist();
    if (studentId()) post('/api/student/note', { id: studentId(), persona: formId, note: records[formId] });
    mark(formId);
    const done = formDone;
    closeForm();
    if (done) done(!wasComplete && allDone());
  }

  const ROWS = [
    { label: '① 주장과 가치', tag: '기준 1' },
    { label: '② 가장 중요한 근거', tag: '기준 2' },
    { label: '③ 근거가 믿을 만한가', tag: '기준 2' },
    { label: '④ 다른 의견을 대한 방식', tag: '기준 3' },
  ];
  const PILL = { '믿을 만하다': '#8fd3a8', '더 따져 봐야 한다': '#ffe08a', 인정했다: '#8fd3a8', 넘겼다: '#f49aa8' };

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function pillWithReason(choice, reason) {
    const box = el('div');
    const pill = el('span', 'pill-tag', choice);
    pill.style.background = PILL[choice] || '#ffe9d6';
    box.appendChild(pill);
    if (reason) box.appendChild(el('p', 'reason', reason));
    return box;
  }

  function cellFor(rowIndex, r) {
    const td = document.createElement('td');
    const empty = () => td.appendChild(el('span', 'none', '아직 기록하지 않았습니다'));
    if (!r) {
      empty();
      return td;
    }
    if (rowIndex === 0) r.value ? td.appendChild(el('p', 'plain', r.value)) : empty();
    else if (rowIndex === 1) r.evidence ? td.appendChild(el('p', 'quote', r.evidence)) : empty();
    else if (rowIndex === 2) r.trust ? td.appendChild(pillWithReason(r.trust, r.trustReason)) : empty();
    else r.choice ? td.appendChild(pillWithReason(r.choice, r.reason)) : empty();
    return td;
  }

  // 열: 인물, 행: 기준. 모든 글은 textContent 로만 넣는다.
  function renderBook() {
    const ids = personaOrder.filter((id) => id in names);
    const head = $('book-head');
    const hr = document.createElement('tr');
    hr.appendChild(el('td', 'corner'));
    for (const id of ids) {
      const th = el('th');
      th.scope = 'col';
      const tag = el('span', 'who-tag', names[id]);
      th.append(tag, el('span', 'who-role', roles[id]));
      hr.appendChild(th);
    }
    head.replaceChildren(hr);
    const body = $('book-body');
    body.replaceChildren(
      ...ROWS.map((row, i) => {
        const tr = document.createElement('tr');
        const th = el('th');
        th.scope = 'row';
        th.append(el('span', 'row-name', row.label), el('span', 'crit-tag', `(${row.tag})`));
        tr.appendChild(th);
        ids.forEach((id) => tr.appendChild(cellFor(i, records[id])));
        return tr;
      })
    );
  }

  function openBook() {
    renderBook();
    overall.value = sessionStorage.getItem(OVERALL_KEY) || '';
    $('book-count').textContent = `${overall.value.length}/300`;
    view.value = sessionStorage.getItem(VIEW_KEY) || '';
    $('view-count').textContent = `${view.value.length}/150`;
    bookReturn = document.activeElement;
    $('book-finish').hidden = !allDone() || document.body.getAttribute('data-phase') === 'end';
    book.hidden = false;
    // 펼쳐지는 움직임은 한 번만 보여 주고, 움직임 줄이기에서는 쓰지 않는다.
    book.classList.remove('pop');
    if (!reduceMotion.matches) {
      void book.offsetWidth;
      book.classList.add('pop');
    }
    $('book-close').focus();
  }

  function closeBook() {
    book.hidden = true;
    if (bookReturn && bookReturn.isConnected) bookReturn.focus();
  }

  // 세 사람의 기록을 모두 저장했을 때: 안내 문구 → 공책 펼치기
  function finale() {
    finaleMsg.hidden = false;
    setTimeout(
      () => {
        finaleMsg.hidden = true;
        bookReturn = bookBtn;
        openBook();
      },
      window.__finaleMs ?? (reduceMotion.matches ? 1200 : 1800)
    );
  }

  fields.forEach((el) => el.addEventListener('input', () => updateCount(el)));
  $('nf-crit-btn').addEventListener('click', () => setCriteria($('nf-criteria').hidden));
  $('nf-save').addEventListener('click', save);
  $('nf-cancel').addEventListener('click', closeForm);
  form.addEventListener('click', (e) => {
    if (e.target === form) closeForm();
  });
  form.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeForm();
  });
  $('book-close').addEventListener('click', closeBook);
  book.addEventListener('click', (e) => {
    if (e.target === book) closeBook();
  });
  book.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeBook();
  });
  overall.addEventListener('input', () => {
    sessionStorage.setItem(OVERALL_KEY, overall.value.slice(0, 300));
    if (studentId()) post('/api/student/note', { id: studentId(), overall: overall.value });
    $('book-count').textContent = `${overall.value.length}/300`;
  });
  view.addEventListener('input', () => {
    sessionStorage.setItem(VIEW_KEY, view.value.slice(0, 150));
    if (studentId()) post('/api/student/note', { id: studentId(), view: view.value });
    $('view-count').textContent = `${view.value.length}/150`;
  });
  bookBtn.addEventListener('click', openBook);

  // 인쇄할 때만 입력칸 내용을 글자로 옮겨 길어도 잘리지 않게 한다. 서버로는 아무것도 보내지 않는다.
  window.addEventListener('beforeprint', () => {
    $('print-overall').textContent = overall.value;
    $('print-view').textContent = view.value;
  });
  $('book-print').addEventListener('click', () => window.print());

  // 마무리 장면: 노을빛 지도, 광장에 선 학생, 인사 카드
  const endCard = $('end-card');
  function finish() {
    closeBook();
    document.body.setAttribute('data-phase', 'end');
    Student.toPlaza();
    endCard.hidden = false;
    $('end-book').focus();
  }
  $('book-finish').addEventListener('click', finish);
  $('end-book').addEventListener('click', openBook);
  $('end-restart').addEventListener('click', () => {
    if (!window.confirm('처음부터 다시 할까요?')) return;
    sessionStorage.clear();
    location.reload();
  });

  return { refreshMarks, setPersonas, has, openForm, openBook, finale, startStudent, studentId };
})();
