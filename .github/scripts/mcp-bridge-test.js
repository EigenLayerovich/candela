// CI: start the AI connector bridge the way Claude Desktop does (a child process with stdio pipes),
// using the packaged app's own binary as Node, and check that it answers initialize and tools/list.
//   node mcp-bridge-test.js <app binary> <mcp-stdio.js> <token>
const { spawn } = require('child_process');
const [exe, script, token] = process.argv.slice(2);
const p = spawn(exe, [script], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', BAIZAK_MCP_TOKEN: token, BAIZAK_MCP_URL: 'http://127.0.0.1:47821/mcp' }, stdio: ['pipe', 'pipe', 'inherit'] });
let out = '';
p.stdout.on('data', (d) => (out += d));
p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'ci', version: '1' } } }) + '\n');
p.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }) + '\n');
p.stdin.end();
const timer = setTimeout(() => { console.log(out); console.error('The bridge did not finish in 60 s'); p.kill(); process.exit(1); }, 60000);
p.on('exit', (code) => {
  clearTimeout(timer);
  const lines = out.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const init = lines.find((x) => x.id === 1), list = lines.find((x) => x.id === 2);
  if (!init || !init.result || init.result.serverInfo.name !== 'baizak-charts' || !list || !list.result || !list.result.tools.some((t) => t.name === 'get_watchlists')) {
    console.log(out); console.error(`The bridge did not answer properly (exit ${code})`); process.exit(1);
  }
  console.log(`AI connector bridge (Claude Desktop setup): OK, ${list.result.tools.length} tools`);
});
