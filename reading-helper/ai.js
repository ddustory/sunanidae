const { MOCK_QUESTIONS, buildSystemPrompt } = require('./prompts');

// real 모드에서 AI 답이 질문으로 끝나지 않을 때 붙이는 질문 (mock 모드 대화는 dialog.js 가 맡는다)
function nextQuestion(aiTurns) {
  return MOCK_QUESTIONS[Math.min(aiTurns, MOCK_QUESTIONS.length - 1)];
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
async function getReply({ article, history, message, aiTurns }) {
  return realReply(article, history, message, aiTurns);
}

module.exports = { getReply };
