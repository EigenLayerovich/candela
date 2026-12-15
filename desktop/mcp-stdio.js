#!/usr/bin/env node
/* Baizak Charts — AI connector bridge for MCP clients that start a local program (Claude Desktop and
 * others): reads JSON-RPC messages on stdin, one per line, passes them to the connector in the running
 * Baizak Charts app (http://127.0.0.1:47821/mcp by default) and writes the replies to stdout.
 *
 * Settings (environment): BAIZAK_MCP_URL (where the connector is), BAIZAK_MCP_TOKEN (its access token,
 * shown in Baizak Charts: Help → Connect an AI assistant). The packaged app runs this with its own
 * Electron binary (ELECTRON_RUN_AS_NODE=1), so no separate Node.js is needed. */
'use strict';
const URL_ = process.env.BAIZAK_MCP_URL || 'http://127.0.0.1:47821/mcp';
const TOKEN = process.env.BAIZAK_MCP_TOKEN || '';
process.stdout.on('error', () => process.exit(0)); // the client went away
const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');
const errReply = (id, message) => (id === undefined || id === null ? null : { jsonrpc: '2.0', id, error: { code: -32000, message } });

let queue = Promise.resolve();
let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buf += chunk;
  let k;
  while ((k = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, k).trim();
    buf = buf.slice(k + 1);
    if (line) queue = queue.then(() => forward(line));
  }
});
process.stdin.on('end', () => queue.then(() => process.exit(0)));

async function forward(line) {
  let msg;
  try { msg = JSON.parse(line); } catch (e) { out({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); return; }
  const id = Array.isArray(msg) ? null : msg.id;
  let r;
  try {
    r = await fetch(URL_, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: 'Bearer ' + TOKEN }, body: line, signal: AbortSignal.timeout(60000) });
  } catch (e) {
    const x = errReply(id, 'Baizak Charts isn\'t running (or its alert server is off). Start Baizak Charts and try again.');
    if (x) out(x);
    return;
  }
  if (r.status === 202) return; // a notification: no reply
  const body = await r.text();
  if (!r.ok) {
    let m = body;
    try { m = JSON.parse(body).error || body; } catch (e) { /* plain text */ }
    const x = errReply(id, typeof m === 'string' ? m : JSON.stringify(m));
    if (x) out(x);
    return;
  }
  process.stdout.write(body.trim() + '\n');
}
