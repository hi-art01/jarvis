// OpenAI-compatible servers can split UTF-8 text and tool arguments across arbitrary chunks.
async function readModelMessage(response, onText = () => {}) {
  if (!response.headers.get('content-type')?.includes('text/event-stream')) {
    return (await response.json()).choices?.[0]?.message;
  }

  const decoder = new TextDecoder();
  let buffer = '';
  let eventData = [];
  let content = '';
  let finished = false;
  const calls = new Map();

  function consumeEvent() {
    if (!eventData.length) return;
    const data = eventData.join('\n');
    eventData = [];
    if (data === '[DONE]') { finished = true; return; }
    const event = JSON.parse(data);
    if (event.error) throw new Error(event.error.message || 'Inference stream failed.');
    const choice = event.choices?.[0];
    if (!choice) return;
    if (choice.finish_reason) finished = true;
    const delta = choice.delta || {};
    if (typeof delta.content === 'string' && delta.content) {
      content += delta.content;
      onText(delta.content);
    }
    for (const part of delta.tool_calls || []) {
      const index = part.index ?? 0;
      const call = calls.get(index) || { id: '', type: 'function', function: { name: '', arguments: '' } };
      if (part.id) call.id += part.id;
      if (part.function?.name) call.function.name += part.function.name;
      if (part.function?.arguments) call.function.arguments += part.function.arguments;
      calls.set(index, call);
    }
  }

  function consumeLines(flush = false) {
    const lines = buffer.split(/\r?\n/);
    buffer = flush ? '' : lines.pop();
    for (const line of lines) {
      if (!line) consumeEvent();
      else if (line.startsWith('data:')) eventData.push(line.slice(5).trimStart());
    }
    if (flush) consumeEvent();
  }

  for await (const chunk of response.body) {
    buffer += decoder.decode(chunk, { stream: true });
    consumeLines();
    if (finished && !eventData.length && !buffer) break;
  }
  buffer += decoder.decode();
  consumeLines(true);
  if (!finished) throw new Error('The inference stream ended before the response was complete.');
  const tool_calls = [...calls.entries()].sort(([a], [b]) => a - b).map(([, call]) => call);
  return { role: 'assistant', content: content || null, ...(tool_calls.length ? { tool_calls } : {}) };
}

module.exports = { readModelMessage };
