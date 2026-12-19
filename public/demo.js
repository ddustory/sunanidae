// ?demo=1 시연 모드: 다른 스크립트보다 먼저 실행해, 한서진·윤도담 인터뷰를 마친 상태로 시작하게 한다.
// 일반 주소에서는 아무것도 하지 않는다.
(() => {
  if (new URLSearchParams(location.search).get('demo') !== '1') return;
  let sid = sessionStorage.getItem('sid');
  if (!sid) {
    sid = crypto.randomUUID();
    sessionStorage.setItem('sid', sid);
  }
  const get = (url) => {
    const x = new XMLHttpRequest();
    x.open('GET', url, false);
    x.send();
    return JSON.parse(x.responseText);
  };
  const tour = get(`/api/demo-tour?sid=${encodeURIComponent(sid)}`);
  if (!sessionStorage.getItem('demo-seeded')) {
    const personas = get('/api/personas').personas;
    const chat = {};
    for (const [id, list] of Object.entries(tour.history)) {
      const messages = [{ who: 'bot', text: personas[id].greeting }];
      list.forEach((t) => messages.push({ who: 'me', text: t.q }, { who: 'bot', text: t.a }));
      chat[id] = { messages, remaining: 0, greeted: true, endedShown: true };
    }
    sessionStorage.setItem('chat', JSON.stringify(chat));
    sessionStorage.setItem('records', JSON.stringify(tour.notes));
    sessionStorage.setItem('student-id', tour.student);
    sessionStorage.setItem('demo-seeded', '1');
  }
  document.addEventListener('DOMContentLoaded', () => {
    const tag = document.createElement('div');
    tag.className = 'demo-tag';
    tag.textContent = '시연 모드';
    document.body.appendChild(tag);
  });
})();
