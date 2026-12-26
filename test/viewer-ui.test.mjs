import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { importFiles } from '../viewer/src/model.mjs';
import { chronologicalOrder } from '../viewer/src/ui.mjs';
import { layoutSequence } from '../viewer/src/layout.mjs';

// Compile the real JSX through the declared build dependency. No browser, DOM
// emulator, copied rendering implementation, or outbound request is involved.
let server, Inspector;
before(async () => {
  server = await createServer({
    configFile: fileURLToPath(new URL('../viewer/vite.config.mjs', import.meta.url)),
    server: { middlewareMode: true },
    logLevel: 'silent',
  });
  Inspector = (await server.ssrLoadModule('/src/Inspector.jsx')).default;
});
after(async () => { await server?.close(); });

function fixture(name) {
  const text = readFileSync(new URL(`../examples/${name}.ndjson`, import.meta.url), 'utf8');
  return importFiles([{ name: `${name}.ndjson`, text }]).sessions[0];
}
function awaitedFixture(name) {
  const text = readFileSync(new URL(`../examples/${name}.ndjson`, import.meta.url), 'utf8');
  const events = text.trim().split('\n').map(JSON.parse).map(event => {
    event.schema_version = '1.3';
    if (event.data.producer) event.data.producer.platform = 'web';
    if (event.data.invocation) event.data.invocation.dispatch = 'awaited';
    return event;
  });
  const imported = importFiles([{ name: 'awaited.ndjson', text: events.map(JSON.stringify).join('\n') + '\n' }]);
  assert.equal(imported.valid, true);
  return imported.sessions[0];
}
function render(item, session) {
  return renderToStaticMarkup(React.createElement(Inspector, {
    item, session, onSelect() {}, onClose() {}, onPrior() {},
    onToggleCollapse() {}, hasPrior: false, collapsed: false,
  }));
}

test('request inspection treats hostile body, header and decoded query data as literal text', () => {
  const session = fixture('success'), item = session.exchanges[0];
  const hostile = '<img src="https://capture.invalid/leak" onerror="alert(1)">';
  item.requestBody.content.data = hostile;
  item.requestBody.media_type = 'text/html';
  item.request.headers.entries = [
    { name: 'x-note', value: hostile, redacted: false },
    { name: 'x-note', value: 'second observed value', redacted: false },
  ];
  item.request.url = `https://api.example/verify?tag=first&tag=${encodeURIComponent(hostile)}`;
  const html = render(item, session);
  assert.match(html, /&lt;img src=/);
  assert.doesNotMatch(html, /<img\b|<script\b|<iframe\b|<a\b/);
  assert.equal((html.match(/<th>x-note<\/th>/g) ?? []).length, 2);
  assert.equal((html.match(/<th>tag<\/th>/g) ?? []).length, 2);
  assert.ok(html.indexOf('first</td>') < html.indexOf('&lt;img', html.indexOf('<th>tag</th>')));
});

test('handler inspection never displays arguments, return values or business results from input', () => {
  const session = fixture('handler-no-http'), item = session.handlers[0];
  item.arguments = 'untrusted-argument-secret';
  item.returnValue = 'untrusted-return-secret';
  item.businessResult = 'untrusted-business-secret';
  item.invocation.arguments = 'untrusted-nested-secret';
  const html = render(item, session);
  assert.equal((html.match(/<dd>Not captured<\/dd>/g) ?? []).length, 3);
  assert.doesNotMatch(html, /untrusted-(?:argument|return|business|nested)-secret/);
  assert.match(html, /Method exit does not indicate that a business result was accepted/);
});

test('stopped and unfinished handler inspection does not claim a completed duration or return', () => {
  for (const name of ['handler-stopped', 'handler-interrupted']) {
    const session = fixture(name), html = render(session.handlers[0], session);
    assert.match(html, /— elapsed/);
    assert.match(html, /The handler exit was not observed/);
    assert.doesNotMatch(html, /40 ms|↩ Returned/);
    assert.match(html, name === 'handler-stopped' ? /Observation stopped/ : /Unfinished/);
  }
});

test('a thrown handler keeps the successful caller outcome visible', () => {
  const session = fixture('handler-throw'), html = render(session.handlers[0], session);
  assert.match(html, /↯ Threw/);
  assert.match(html, /caller&#x27;s own outcome is success/);
  assert.match(html, /exception unwound to/);
});

test('awaited handlers display settlement consistently in diagram and inspector without a blocked-thread claim', () => {
  for (const [fixtureName, badge, arrow] of [['handler-no-http', 'Resolved', 'resolved'], ['handler-throw', 'Rejected', 'rejected']]) {
    const session = awaitedFixture(fixtureName), item = session.handlers[0];
    const html = render(item, session), layout = layoutSequence(session);
    assert.match(html, new RegExp(`↩ ${badge}|↯ ${badge}`));
    assert.match(html, /Promise settlement does not indicate that a business result was accepted/);
    assert.match(html, /Other JavaScript can run while the caller awaits/);
    assert.doesNotMatch(html, /exception unwound|↩ Returned|↯ Threw/);
    if (badge === 'Rejected') {
      assert.match(html, /awaited handler rejected for/);
      assert.match(html, /caller&#x27;s own outcome is success/);
    }
    assert.match(layout.localArrows.find(item => item.kind === 'return').label, new RegExp(arrow));
    assert.match(layout.waitSegments[0].label, /awaiting settlement of/);
  }
});

test('stopped awaited handler displays unknown settlement without inventing a resolved return', () => {
  const session = awaitedFixture('handler-stopped'), item = session.handlers[0];
  const html = render(item, session);
  assert.match(html, /The handler settlement was not observed/);
  assert.match(html, /Observation stopped/);
  assert.doesNotMatch(html, /↩ Resolved|↩ Returned/);
  assert.equal(layoutSequence(session).localArrows.filter(item => item.kind === 'return').length, 0);
});

test('partial handler capture without its invocation start remains inspectable', () => {
  const text = readFileSync(new URL('../examples/handler-throw.ndjson', import.meta.url), 'utf8');
  const events = text.trim().split('\n').map(JSON.parse).filter(event => !event.data.invocation);
  const session = importFiles([{ name: 'partial.ndjson', text: events.map(JSON.stringify).join('\n') + '\n' }]).sessions[0];
  const html = render(session.handlers[0], session);
  assert.match(html, /dispatch not recorded/);
  assert.match(html, /Caller not recorded|Not recorded/);
});

test('HTTP 200 inspection exposes body-read timeout and separate application failure', () => {
  const timed = fixture('stream-read-timeout');
  const timeoutHtml = render(timed.exchanges[0], timed);
  assert.match(timeoutHtml, /HTTP 200/);
  assert.match(timeoutHtml, /◷ Timeout/);
  assert.match(timeoutHtml, /Header arrival is not completion/);

  const session = fixture('success'), item = session.exchanges[0];
  item.applicationOutcome = 'error';
  item.end.data.application_outcome = 'error';
  const html = render(item, session);
  assert.match(html, /HTTP 200/);
  assert.match(html, /class="badge failed">✕ Application error/);
  assert.doesNotMatch(html, /class="badge success"/);
});

test('standalone trace-only logs open as observations without invented lifecycle', async()=>{
  const {createJSONMappingParser}=await import('../collector/adapters.mjs');
  const parser=createJSONMappingParser({namespace:'raw',service:'Server A',fields:{message:'message',timestamp:'time',trace_id:'trace'}});
  const events=parser({message:'legacy event',time:'2026-10-07T12:00:00.000Z',trace:'11111111111111111111111111111111'},'line1');
  const session=importFiles([{name:'raw',text:events.map(JSON.stringify).join('\n')+'\n'}]).sessions[0];
  const html=render(session.operations[0],session);
  assert.match(html,/class="badge neutral">· Log/);assert.match(html,/aria-label="Logs"/);assert.match(html,/legacy event/);
  assert.doesNotMatch(html,/Local method invocation|Unfinished| elapsed/);
});

test('inspector keeps the full query in request details and preserves JSON tokens in the preview', () => {
  const session = fixture('success'), item = session.exchanges[0];
  const query = 'tag=' + 'x'.repeat(720);
  item.path = '/verify?' + query;
  item.request.url = 'https://api.example' + item.path;
  // The inspector also previews valid JSON when the media type was not observed.
  item.requestBody.media_type = null;
  const raw = '{"n":9007199254740993,"n":1.230e+42}';
  item.requestBody.content.data = raw;

  const html = render(item, session);
  const [heading, details] = html.split('</header>');
  assert.match(heading, /POST \/verify/);
  assert.ok(!heading.includes(query));
  assert.ok(details.includes(item.request.url));
  assert.match(details, /&quot;n&quot;: 9007199254740993,\n  &quot;n&quot;: 1.230e\+42/);
  assert.equal(item.requestBody.content.data, raw);
});

test('multiple viewer instances link each tab and transcript to the correct panel or description', async () => {
  const HttpRequests = (await server.ssrLoadModule('/src/HttpRequests.jsx')).default;
  const session = fixture('success'), item = session.exchanges[0];
  const tree = React.createElement(React.Fragment, null,
    React.createElement(Inspector, { item, session }),
    React.createElement(HttpRequests, { session }),
  );
  const html = renderToStaticMarkup(React.createElement(React.Fragment, null, tree, tree));
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const attribute of ['aria-controls', 'aria-describedby']) {
    const references = [...html.matchAll(new RegExp(attribute + '="([^"]+)"', 'g'))].map(match => match[1]);
    assert.equal(new Set(references).size, 2);
    assert.ok(references.every(id => ids.includes(id)));
  }
  const tabs = html.match(/<button[^>]*role="tab"[^>]*>/g);
  assert.equal(tabs.filter(tag => tag.includes('tabindex="0"')).length, 2);
  assert.ok(tabs.filter(tag => tag.includes('aria-selected="false"')).every(tag => tag.includes('tabindex="-1"')));
});

test('lists and child views preserve recording order and sort orphans by their first observation', () => {
  const session = { recordings: [{ id: 'client' }, { id: 'server' }] };
  const exchange = { recordingId: 'client', start: { sequence: 832 } };
  const orphan = { recordingId: 'client', rawEvents: [{ sequence: 720 }] };
  const remote = { recordingId: 'server', start: { sequence: 3 } };
  assert.deepEqual([remote, exchange, orphan].sort(chronologicalOrder(session)), [orphan, exchange, remote]);
});
