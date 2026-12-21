/*
 * Copyright (c) 2026, WSO2 LLC. (https://www.wso2.com).
 *
 * WSO2 LLC. licenses this file to you under the Apache License,
 * Version 2.0 (the "License"); you may not use this file except
 * in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { getToken, LoginError, loginMain } from '../src/login.mjs';
import { buildMeta } from '../src/run.mjs';
import { loadSuite, SuiteError } from '../src/suite.mjs';

const node = process.execPath;
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'token-command-'));
const script = (folder, name, body) => {
  fs.writeFileSync(path.join(folder, name), body);
  return name;
};
const jwt = (exp) => ['eyJhbGciOiJub25lIn0', Buffer.from(JSON.stringify({ exp })).toString('base64url'), 'c2ln'].join('.');
const now = () => Math.floor(Date.now() / 1000);
const server = (tokenCommand) => ({ name: 'fix', url: 'https://mcp.example.com/mcp', tokenCommand });

test('a server with tokenCommand needs no clientId or callbackPort, and suite.local.json can add one', () => {
  const d = dir();
  fs.writeFileSync(path.join(d, 'suite.json'), JSON.stringify({ servers: [
    { name: 'a', url: 'https://a.example.com/mcp', tokenCommand: ['./token', 'a'] },
    { name: 'b', clientId: 'b-client', callbackPort: 33420, url: 'https://b.example.com/mcp', authServer: 'https://idp.example.com' },
  ] }));
  fs.writeFileSync(path.join(d, 'suite.local.json'), JSON.stringify({ servers: [{ name: 'b', tokenCommand: ['./token', 'b'] }] }));
  const s = loadSuite(d, {});
  assert.deepEqual(s.servers.map((x) => x.tokenCommand), [['./token', 'a'], ['./token', 'b']]);
  assert.equal(s.servers[0].clientId, undefined);
  assert.equal(s.servers[1].clientId, 'b-client');
  assert.equal(s.servers[1].origin, 'suite.json');
});

test('a bad tokenCommand is refused, and a server without one still needs clientId and callbackPort', () => {
  for (const bad of [[], 'token', [''], ['token', 1], ['tok\0en']]) {
    const d = dir();
    fs.writeFileSync(path.join(d, 'suite.json'), JSON.stringify({ servers: [{ name: 'a', url: 'https://a.example.com/mcp', tokenCommand: bad }] }));
    assert.throws(() => loadSuite(d, {}), (e) => e instanceof LoginError && /tokenCommand: must be a non-empty array/.test(e.message), JSON.stringify(bad));
  }
  const d = dir();
  fs.writeFileSync(path.join(d, 'suite.json'), JSON.stringify({ servers: [{ name: 'a', url: 'https://a.example.com/mcp', callbackPort: 1 }] }));
  assert.throws(() => loadSuite(d, {}), SuiteError);
  fs.writeFileSync(path.join(d, 'suite.json'), JSON.stringify({ servers: [{ name: 'a', url: 'https://a.example.com/mcp', tokenCommand: ['t'], callbackPort: 0 }] }));
  assert.throws(() => loadSuite(d, {}), /callbackPort must be 1-65535/);
});

test('getToken runs the command in cwd, without a shell, and reads a JWT exp', async () => {
  const d = dir();
  const exp = now() + 900;
  const name = script(d, 'token.mjs', `import fs from 'node:fs'; fs.writeFileSync('args.json', JSON.stringify(process.argv.slice(2))); process.stdout.write(${JSON.stringify(jwt(exp))} + '\\n');`);
  const r = await getToken(server([node, name, 'a b', '$HOME;*']), { cwd: d, stateDir: path.join(d, 'state') });
  assert.deepEqual(r, { token: jwt(exp), expiresAt: exp, via: 'command' });
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(d, 'args.json'), 'utf8')), ['a b', '$HOME;*'], 'arguments reach the program as they are');
  assert.ok(!fs.existsSync(path.join(d, 'state')), 'no cache is written');
});

test('getToken takes a token that is not a JWT, and runs the command again each time', async () => {
  const d = dir();
  const name = script(d, 'count.mjs', `import fs from 'node:fs'; fs.appendFileSync('runs', 'x'); process.stdout.write('opaque-' + fs.readFileSync('runs', 'utf8').length);`);
  const first = await getToken(server([node, name]), { cwd: d });
  const second = await getToken(server([node, name]), { cwd: d });
  assert.deepEqual([first.token, second.token, first.via, first.expiryUnknown], ['opaque-1', 'opaque-2', 'command', true]);
  assert.ok(Math.abs(first.expiresAt - now()) <= 1);
});

test('a JWT from the command has a known expiry', async () => {
  const d = dir();
  const name = script(d, 'jwt.mjs', `process.stdout.write(${JSON.stringify(jwt(now() + 600))});`);
  const r = await getToken(server([node, name]), { cwd: d });
  assert.equal(r.expiryUnknown, undefined);
});

test('getToken refuses a failing, empty, spaced, oversized, expired or slow command without printing stdout', async () => {
  const d = dir();
  const secret = 'printed-secret-value';
  const cases = [
    [`process.stdout.write('${secret}'); process.stderr.write('denied: ${jwt(1)}\\nsecond line'); process.exit(3);`, /exited 3: denied: \[REDACTED-JWT\]$/],
    ['', /printed no token/],
    [`process.stdout.write('${secret} two')`, /printed no token/],
    [`process.stdout.write('x'.repeat(70000))`, /printed more than 65536 bytes/],
    [`process.stdout.write(${JSON.stringify(jwt(now() - 5))})`, /expired/],
    [`process.stdout.write('${secret}'); setTimeout(() => {}, 5000);`, /gave no token within 0.2 s/],
  ];
  for (const [i, [body, want]] of cases.entries()) {
    const name = script(d, `bad-${i}.mjs`, body);
    await assert.rejects(getToken(server([node, name]), { cwd: d, commandTimeoutMs: 200 }), (e) => {
      assert.ok(e instanceof LoginError, e.message);
      assert.match(e.message, /^fix tokenCommand: /);
      assert.match(e.message, want);
      assert.ok(!e.message.includes(secret), e.message);
      return true;
    });
  }
  await assert.rejects(getToken(server([path.join(d, 'missing')]), { cwd: d }), /cannot run .*missing: ENOENT/);
});

test('a timeout stops the program and what it started, even while that still holds the pipes', async () => {
  const d = dir();
  const name = script(d, 'spawner.mjs', `import { spawn } from 'node:child_process'; import fs from 'node:fs';
const c = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'inherit' });
fs.writeFileSync('grandchild.pid', String(c.pid));
setTimeout(() => {}, 60000);`);
  const started = Date.now();
  await assert.rejects(getToken(server([node, name]), { cwd: d, commandTimeoutMs: 1000 }), /gave no token within 1 s/);
  assert.ok(Date.now() - started < 5000, 'the wait ends at the timeout');
  if (process.platform !== 'win32') {
    const pid = Number(fs.readFileSync(path.join(d, 'grandchild.pid'), 'utf8'));
    await new Promise((r) => setTimeout(r, 200));
    assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' }, 'the program it started is stopped too');
  }
});

// A host process that asks getToken for a token from a program that never answers, and the program starts another
// that never ends. Each writes its pid, so the test can check that a signal to the host stops both. The program
// creates `ready` only after both pid files are written, and the test signals the host only once `ready` exists.
const LOGIN = new URL('../src/login.mjs', import.meta.url).href;
function hostScript(d, { handlesSignal }) {
  script(d, 'hang.mjs', `import { spawn } from 'node:child_process'; import fs from 'node:fs';
const c = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'inherit' });
fs.writeFileSync('program.pid', String(process.pid)); fs.writeFileSync('grandchild.pid', String(c.pid)); fs.writeFileSync('ready', '');
setTimeout(() => {}, 60000);`);
  return script(d, 'host.mjs', `import { getToken } from ${JSON.stringify(LOGIN)};
${handlesSignal ? `process.${handlesSignal}('SIGINT', () => console.log('host handled SIGINT'));` : ''}
try {
  await getToken({ name: 'fix', url: 'https://mcp.example.com/mcp', tokenCommand: [process.execPath, 'hang.mjs'] }, { cwd: process.cwd() });
} catch (e) {
  console.log(e.message);
}`);
}

async function signalHost(d, host) {
  const { spawn } = await import('node:child_process');
  const child = spawn(node, [host], { cwd: d, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', (b) => (out += b));
  for (let i = 0; i < 100 && !fs.existsSync(path.join(d, 'ready')); i += 1) await new Promise((r) => setTimeout(r, 50));
  child.kill('SIGINT');
  const [code, signal] = await new Promise((r) => child.on('close', (c, s) => r([c, s])));
  await new Promise((r) => setTimeout(r, 200));
  const gone = ['program.pid', 'grandchild.pid'].map((f) => {
    try {
      process.kill(Number(fs.readFileSync(path.join(d, f), 'utf8')), 0);
      return false;
    } catch (e) {
      return e.code === 'ESRCH';
    }
  });
  return { code, signal, out, gone };
}

test('Ctrl-C on the kit stops the program and what it started, and still ends the kit', { skip: process.platform === 'win32' }, async () => {
  const d = dir();
  const r = await signalHost(d, hostScript(d, { handlesSignal: false }));
  assert.deepEqual([r.code, r.signal], [null, 'SIGINT'], r.out);
  assert.deepEqual(r.gone, [true, true]);
});

for (const handler of ['on', 'once']) {
  test(`a host that handles SIGINT (process.${handler}) keeps running; getToken stops the program and fails`, { skip: process.platform === 'win32' }, async () => {
    const d = dir();
    const r = await signalHost(d, hostScript(d, { handlesSignal: handler }));
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /host handled SIGINT/);
    assert.match(r.out, /fix tokenCommand: .* stopped: the kit got SIGINT/);
    assert.deepEqual(r.gone, [true, true]);
  });
}

test('no signal listener is left behind after the command ends', async () => {
  const d = dir();
  const name = script(d, 'ok.mjs', `process.stdout.write('opaque');`);
  const before = ['SIGINT', 'SIGTERM', 'SIGHUP', 'exit'].map((e) => process.listenerCount(e));
  await getToken(server([node, name]), { cwd: d });
  await assert.rejects(getToken(server([node, script(d, 'fail.mjs', 'process.exit(1)')]), { cwd: d }));
  assert.deepEqual(['SIGINT', 'SIGTERM', 'SIGHUP', 'exit'].map((e) => process.listenerCount(e)), before);
});

test('the legacy single-server form takes a top-level tokenCommand', () => {
  const d = dir();
  fs.writeFileSync(path.join(d, 'suite.json'), JSON.stringify({ server: 'fix', clientId: 'c', callbackPort: 1, url: 'https://a.example.com/mcp' }));
  fs.writeFileSync(path.join(d, 'suite.local.json'), JSON.stringify({ tokenCommand: ['./token'] }));
  assert.deepEqual(loadSuite(d, {}).servers[0].tokenCommand, ['./token']);
  fs.writeFileSync(path.join(d, 'suite.json'), JSON.stringify({ server: 'fix', url: 'https://a.example.com/mcp', tokenCommand: ['./token'] }));
  fs.rmSync(path.join(d, 'suite.local.json'));
  const s = loadSuite(d, {});
  assert.deepEqual([s.servers[0].tokenCommand, s.tokenCommand], [['./token'], undefined]);
});

test('login skips a server whose token comes from a command', async () => {
  const d = dir();
  fs.writeFileSync(path.join(d, 'promptfooconfig.yaml'), 'prompts: []\n');
  fs.writeFileSync(path.join(d, 'suite.json'), JSON.stringify({ servers: [{ name: 'a', url: 'https://a.example.com/mcp', tokenCommand: ['./token'] }] }));
  const logs = [];
  const log = console.log;
  console.log = (m) => logs.push(m);
  try {
    assert.equal(await loginMain([], { dir: d }), 0);
    assert.equal(await loginMain(['--logout'], { dir: d }), 0);
  } finally {
    console.log = log;
  }
  assert.equal(logs[0], 'a: its token comes from tokenCommand; no sign-in');
});

test('meta.json records only that the token came from a command', () => {
  const meta = buildMeta({
    evalId: 'eval-x', kit: { flags: {} }, suite: { pass: 'all' }, flags: {}, budget: { limit: 1 }, args: [], startedAt: 'a', endedAt: 'b', version: '0',
    servers: [{ name: 'a', url: 'https://a.example.com/mcp', authFrom: 'https://a.example.com/mcp', origin: 'suite.local.json', tokenCommand: ['./token', '--key', 'k'], before: 'h', after: 'h' }],
  });
  assert.deepEqual(meta.servers.a, { url: 'https://a.example.com/mcp', auth: 'command', origin: 'suite.local.json', tools: { before: 'h', after: 'h' } });
  assert.ok(!JSON.stringify(meta).includes('--key'));
});
