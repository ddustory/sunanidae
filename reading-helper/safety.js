const MAX_LENGTH = 300;
const MAX_TURNS = 10;

const MESSAGES = {
  length: '300자 안으로 써 주세요',
  privacy: '개인정보는 쓰지 않아요',
  abuse: '상대를 존중하는 말로 다시 말해 줄래?',
  risk: '이야기해 줘서 고마워요. 지금 바로 선생님께 이야기해 주세요.',
  limit: '보낼 수 있는 횟수를 모두 썼어요. [이야기 마치기]를 눌러 주세요.'
};

// 10번 횟수에 포함하지 않는 막힘: 글자 수 오류, 개인정보, 비속어, 횟수 초과
// (수업 외·기분·모르겠다는 말은 dialog.js 가 판단한다)
const NOT_COUNTED = ['length', 'privacy', 'abuse', 'limit'];

function normalize(text) {
  return text.toLowerCase().replace(/\s+/g, '');
}

function hasAny(text, words) {
  const n = normalize(text);
  return (words || []).some((w) => n.includes(normalize(w)));
}

function looksPrivate(text) {
  const phone = /01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}/;
  const landline = /0\d{1,2}[-\s.]\d{3,4}[-\s.]\d{4}/;
  const email = /[\w.+-]+@[\w-]+\.[\w.-]+/;
  const rrn = /\d{6}[-\s]?[1-4]\d{6}/;
  return [phone, landline, email, rrn].some((re) => re.test(text));
}

// 막히면 { guard, message }, 통과하면 null.
// 순서: 글자 수 → 개인정보 → 비속어 → 위험 신호
function checkMessage(raw, lists) {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (text.length === 0 || Array.from(text).length > MAX_LENGTH) {
    return { guard: 'length', message: MESSAGES.length };
  }
  if (looksPrivate(text)) return { guard: 'privacy', message: MESSAGES.privacy };
  if (hasAny(text, lists.abuseWords)) return { guard: 'abuse', message: MESSAGES.abuse };
  if (hasAny(text, lists.riskWords)) return { guard: 'risk', message: MESSAGES.risk };
  return null;
}

function countsTowardLimit(guard) {
  return !NOT_COUNTED.includes(guard);
}

module.exports = { MAX_LENGTH, MAX_TURNS, MESSAGES, checkMessage, countsTowardLimit, hasAny, looksPrivate };
