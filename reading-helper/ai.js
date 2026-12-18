const { MOCK_QUESTIONS, MOCK_DONE, buildSystemPrompt } = require('./prompts');

function nextQuestion(aiTurns) {
  return MOCK_QUESTIONS[Math.min(aiTurns, MOCK_QUESTIONS.length - 1)];
}

function mirror(message) {
  const oneLine = message.replace(/\s+/g, ' ').trim();
  const chars = Array.from(oneLine);
  const short = chars.length > 30 ? chars.slice(0, 30).join('') + '…' : oneLine;
  return `"${short}"라고 말했구나.`;
}

function mockReply(message, aiTurns) {
  if (aiTurns >= MOCK_QUESTIONS.length) return `${mirror(message)} ${MOCK_DONE}`;
  return `${mirror(message)} ${MOCK_QUESTIONS[aiTurns]}`;
}

async function realReply(article, history, message, aiTurns) {
  const key = process.env.AI_API_KEY;
  if (!key) throw new Error('AI_API_KEY가 .env 에 없어요.');
  const url = process.env.AI_API_URL || 'https://api.openai.com/v1/chat/completions';
  const model = process.env.AI_MODEL || 'gpt-4o-mini';

  const messages = [
    { role: 'system', content: buildSystemPrompt(article) },
    ...history,
    { role: 'user', content: message }
  ];

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model, messages, temperature: 0.4, max_tokens: 300 }),
    signal: AbortSignal.timeout(20000)
  });
  if (!res.ok) throw new Error(`AI 서버 응답 오류: ${res.status}`);
  const data = await res.json();
  let reply = (data.choices && data.choices[0] && data.choices[0].message.content || '').trim();
  if (!reply) throw new Error('AI 답이 비어 있어요.');
  if (!/[?？]\s*$/.test(reply)) reply = `${reply} ${nextQuestion(aiTurns)}`;
  return reply;
}

// history: [{ role: 'user' | 'assistant', content }]
async function getReply({ mode, article, history, message, aiTurns }) {
  if (mode === 'real') return realReply(article, history, message, aiTurns);
  return mockReply(message, aiTurns);
}

module.exports = { getReply };
