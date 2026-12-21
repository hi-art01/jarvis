const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const WebSocket = require('ws');
const { parseReminder, createPersonalStore } = require('../personal-store');
const { readModelMessage } = require('../model-stream');

const listen = server => new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve('http://127.0.0.1:' + server.address().port)));

test('local assistant, tool calls, and lossless workspace editing', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-test-'));
  const project = path.join(root, 'demo');
  fs.mkdirSync(project);
  const sample = 'const value = 42;\r\n'.repeat(400);
  fs.writeFileSync(path.join(project, 'example.js'), sample);
  fs.writeFileSync(path.join(project, '.env'), 'PRIVATE=value');
  fs.writeFileSync(path.join(project, 'jarvis_personal.json'), '{}');

  let modelRequests = 0;
  let longStreamClosed;
  const model = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    if (req.url.endsWith('/models')) return res.end(JSON.stringify({ data: [{ id: 'test-model' }] }));
    modelRequests++;
    const input = JSON.parse(body);
    const last = input.messages.at(-1);
    if (last.content === 'Long stream' && input.stream) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.write('data: ' + JSON.stringify({ choices: [{ delta: { content: 'First part' } }] }) + '\n\n');
      const timer = setTimeout(() => res.end('data: [DONE]\n\n'), 10000);
      res.on('close', () => { clearTimeout(timer); longStreamClosed?.(); });
      return;
    }
    if (last.content === 'Try a plain model' && input.tools) {
      res.statusCode = 400;
      return res.end('This model does not support tools');
    }
    let message = { role: 'assistant', content: 'The model answered normally.' };
    if (last.role === 'user' && last.content === 'Explain the project file') {
      assert.ok(input.tools.some(tool => tool.function.name === 'read_project_file'));
      message = { role: 'assistant', content: null, tool_calls: [{ id: 'read-1', type: 'function', function: { name: 'read_project_file', arguments: JSON.stringify({ path: 'example.js' }) } }] };
    } else if (last.role === 'tool') {
      assert.equal(JSON.parse(last.content).content, sample);
      message.content = 'The selected file defines value 42.';
    } else if (last.content === 'How should you reply?') {
      assert.ok(input.messages[0].content.includes('I prefer concise replies'));
      message.content = 'Concisely.';
    }
    if (input.stream) {
      res.setHeader('Content-Type', 'text/event-stream');
      const deltas = message.tool_calls ? [{ tool_calls: message.tool_calls.map((call, index) => ({ ...call, index })) }] : [{ content: message.content.slice(0, 8) }, { content: message.content.slice(8) }];
      deltas.forEach(delta => res.write('data: ' + JSON.stringify({ choices: [{ delta }] }) + '\n\n'));
      return res.end('data: ' + JSON.stringify({ choices: [{ delta: {}, finish_reason: message.tool_calls ? 'tool_calls' : 'stop' }] }) + '\n\ndata: [DONE]\n\n');
    }
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ choices: [{ message }] }));
  });
  const modelUrl = await listen(model);
  process.env.JARVIS_PROJECTS_DIR = root;
  process.env.JARVIS_OLLAMA_URL = modelUrl;
  process.env.JARVIS_PERSONAL_FILE = path.join(root, 'jarvis_personal.json');
  process.env.JARVIS_CONFIG_FILE = path.join(root, 'jarvis_config.json');
  process.env.JARVIS_NATIVE_VOICE = '0';
  const { server } = require('../server');
  const base = await listen(server);
  let socket;
  t.after(() => { socket?.terminate(); server.close(); model.close(); fs.rmSync(root, { recursive: true, force: true }); });

  async function request(route, body) {
    const response = await fetch(base + route, body === undefined ? undefined : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: response.status, data: await response.json() };
  }
  const ask = (content, extra = {}) => request('/api/chat', { provider: 'ollama', model: 'test-model', messages: [{ role: 'user', content }], ...extra });
  const streamRequest = (content, extra = {}, signal) => fetch(base + '/api/chat', { method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider: 'ollama', model: 'test-model', messages: [{ role: 'user', content }], stream: true, ...extra }) });

  for (const asset of ['/styles.css', '/vendor/lucide.js', '/vendor/markdown.js', '/vendor/three/three.module.js']) {
    const response = await fetch(base + asset);
    assert.equal(response.status, 200);
    await response.arrayBuffer();
  }

  assert.equal((await fetch(base + '/api/projects', { headers: { Origin: 'https://other.example' } })).status, 403);
  assert.equal((await request('/api/chat', { messages: [] })).status, 400);
  const direct = await ask('Check my projects');
  assert.equal(direct.data.toolExecution.result.totalProjects, 1);
  assert.equal(modelRequests, 0);

  const memory = await ask('Remember that I prefer concise replies');
  assert.equal(memory.data.localOnly, true);
  const memoryId = memory.data.toolExecution.result.memories[0].id;
  assert.equal((await ask('Show memories')).data.toolExecution.result.memories.length, 1);
  assert.equal((await ask('How should you reply?')).data.message.content, 'Concisely.');
  assert.equal((await ask('Forget memory ' + memoryId)).data.toolExecution.result.memories.length, 0);

  socket = new WebSocket(base.replace('http:', 'ws:'));
  await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
  const notification = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Reminder notification timed out')), 5000);
    socket.on('message', data => {
      const message = JSON.parse(data);
      if (message.type === 'REMINDER_DUE') { clearTimeout(timeout); resolve(message.reminder); }
    });
  });
  const scheduled = await ask('Remind me in 1 seconds to test notification');
  const reminder = scheduled.data.toolExecution.result.reminders[0];
  assert.equal((await notification).id, reminder.id);
  assert.equal(createPersonalStore(process.env.JARVIS_PERSONAL_FILE).list().reminders[0].notifiedAt > 0, true);
  const completed = await ask('Complete reminder ' + reminder.id);
  assert.ok(completed.data.toolExecution.result.reminders[0].completedAt);
  socket.terminate();

  const normal = await ask('Explain the difference between a project and a program');
  assert.equal(normal.data.message.content, 'The model answered normally.');
  const fallback = await ask('Try a plain model');
  assert.equal(fallback.data.message.content, 'The model answered normally.');
  const grounded = await ask('Explain the project file', { activeProjectContext: { projectName: 'demo' } });
  assert.equal(grounded.data.message.content, 'The selected file defines value 42.');
  assert.equal(grounded.data.toolExecution.name, 'read_project_file');

  const connected = await request('/api/engines/test', { provider: 'ollama', url: modelUrl });
  assert.deepEqual(connected.data, { online: true, models: ['test-model'] });
  const rejectedEndpoint = await request('/api/engines/test', { provider: 'ollama', url: 'https://example.com/v1' });
  assert.equal(rejectedEndpoint.data.online, false);
  assert.match(rejectedEndpoint.data.error, /local HTTP/);
  assert.equal((await request('/api/config', { ollamaUrl: 'https://example.com/v1' })).status, 400);
  const savedSettings = await request('/api/config', { ollamaUrl: modelUrl, keys: { ollama: 'test-local-key' } });
  assert.equal(savedSettings.data.config.keys.ollama, true);
  assert.ok(!JSON.stringify(savedSettings.data).includes('test-local-key'));
  assert.equal((await request('/api/voice/listener', { enabled: true })).status, 409);

  const stream = await streamRequest('Explain the project file', { activeProjectContext: { projectName: 'demo' } });
  assert.match(stream.headers.get('content-type'), /application\/x-ndjson/);
  const events = (await stream.text()).trim().split('\n').map(line => JSON.parse(line));
  assert.ok(events.some(event => event.type === 'reset'));
  assert.ok(events.some(event => event.type === 'status' && event.text.includes('read project file')));
  assert.equal(events.filter(event => event.type === 'delta').map(event => event.text).join(''), 'The selected file defines value 42.');
  assert.equal(events.at(-1).data.message.content, 'The selected file defines value 42.');

  const controller = new AbortController();
  const upstreamClosed = new Promise(resolve => { longStreamClosed = resolve; });
  const longStream = await streamRequest('Long stream', {}, controller.signal);
  const reader = longStream.body.getReader();
  let received = '';
  while (!received.includes('First part')) {
    const { done, value } = await reader.read();
    assert.equal(done, false);
    received += Buffer.from(value).toString();
  }
  controller.abort();
  await Promise.race([upstreamClosed, new Promise((_, reject) => { const timer = setTimeout(() => reject(new Error('Upstream cancellation timed out')), 2500); timer.unref(); })]);

  const listing = (await request('/api/projects/demo')).data;
  assert.deepEqual(listing.files, ['example.js']);
  const file = (await request('/api/projects/demo/file?path=example.js')).data;
  assert.equal(file.content, sample);
  assert.ok((await request('/api/projects/demo/file?path=../outside.txt')).data.error);
  assert.ok((await request('/api/projects/demo/file?path=.env')).data.error);
  assert.ok((await request('/api/projects/demo/file?path=jarvis_personal.json')).data.error);

  const newContent = sample.replace(/\r\n/g, '\n') + '// saved\n';
  const saved = (await request('/api/projects/demo/file', { filePath: 'example.js', content: newContent, revision: file.revision })).data;
  assert.equal(saved.success, true);
  assert.equal(fs.readFileSync(path.join(project, 'example.js'), 'utf8'), sample + '// saved\r\n');
  assert.ok((await request('/api/projects/demo/file', { filePath: 'example.js', content: 'stale', revision: file.revision })).data.error);
  assert.equal((await request('/api/desktop', { action: 'open_app', target: 'notepad; arbitrary' })).data.success, false);
  assert.equal((await request('/api/desktop', { action: 'open_app', target: 'constructor' })).data.success, false);
});

test('SSE parser preserves UTF-8 fragments and assembles streamed tool arguments', async () => {
  const event = delta => 'data: ' + JSON.stringify({ choices: [{ delta }] }) + '\r\n\r\n';
  const encoded = Buffer.from(event({ content: 'こんにちは' }) + event({ tool_calls: [{ index: 0, id: 'call-1', function: { name: 'read_', arguments: '{"path":' } }] }) +
    event({ tool_calls: [{ index: 0, function: { name: 'project_file', arguments: '"example.js"}' } }] }) + 'data: [DONE]\r\n\r\n');
  const body = (async function* () { for (let i = 0; i < encoded.length; i += 3) yield encoded.subarray(i, i + 3); })();
  const deltas = [];
  const result = await readModelMessage({ headers: new Headers({ 'Content-Type': 'text/event-stream' }), body }, text => deltas.push(text));
  assert.equal(deltas.join(''), 'こんにちは');
  assert.equal(result.tool_calls[0].function.name, 'read_project_file');
  assert.deepEqual(JSON.parse(result.tool_calls[0].function.arguments), { path: 'example.js' });
});

test('relative and tomorrow reminders use the supplied clock', () => {
  const now = new Date(2026, 0, 12, 10, 0).getTime();
  assert.deepEqual(parseReminder('Remind me in 10 minutes to stretch', now), { text: 'stretch', dueAt: now + 600000 });
  assert.deepEqual(parseReminder('Remind me tomorrow at 9:30 am to study', now), { text: 'study', dueAt: new Date(2026, 0, 13, 9, 30).getTime() });
  assert.throws(() => parseReminder('Remind me at 24:00 to study', now), /valid reminder time/);
});
