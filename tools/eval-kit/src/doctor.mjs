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

import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { getToken } from './login.mjs';
import { redact } from './redact.mjs';
import { readJson } from './results.mjs';
import { loadSuite, requireSuiteDir, suitePaths } from './suite.mjs';
import { TESTED } from './tested.mjs';
import { listTools } from './tools.mjs';

const MIN_NODE = [22, 22, 0];

function nodeOk(version = process.versions.node) {
  const v = version.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (v[i] !== MIN_NODE[i]) return v[i] > MIN_NODE[i];
  return true;
}

export async function doctorMain(args, { dir } = {}) {
  let bad = 0;
  const ok = (m) => console.log(`ok    ${m}`);
  const warn = (m) => console.log(`warn  ${m}`);
  const fail = (m) => {
    bad += 1;
    console.log(`FAIL  ${m}`);
  };
  (nodeOk() ? ok : fail)(`node ${process.versions.node} (needs >= ${MIN_NODE.join('.')})`);
  requireSuiteDir(dir);
  const s = loadSuite(dir);
  const p = suitePaths(s.dir, s.stateDir);
  ok(`suite: ${s.servers.length} servers, pass ${s.pass}, conditions [${s.conditions.join(', ')}], flags [${Object.keys(s.flags).join(', ')}]`);

  for (const [name, want] of Object.entries(TESTED)) {
    const got = readJson(path.join(s.dir, 'node_modules', name, 'package.json'))?.version;
    if (!got) (name === 'promptfoo' ? fail : warn)(`${name} not installed in ${s.dir} (want ${want})`);
    else (got === want ? ok : fail)(`${name} ${got}${got === want ? '' : ` (eval-kit is tested with ${want})`}`);
  }

  const ignored = [`${path.relative(s.dir, p.state)}/probe`, '.promptfoo/probe', 'results/probe', 'suite.local.json'];
  const listed = ignored.map((f) => f.replace('/probe', '/')).join(' ');
  try {
    const out = execFileSync('git', ['-C', s.dir, 'check-ignore', ...ignored], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const hit = new Set(out.split('\n').filter(Boolean));
    const missing = ignored.filter((f) => !hit.has(f)).map((f) => f.replace('/probe', '/'));
    (missing.length ? fail : ok)(missing.length ? `not git-ignored: ${missing.join(' ')}` : `git ignores ${listed}`);
  } catch (e) {
    if (e.status === 1) fail(`not git-ignored: ${listed}`);
    else warn(`not in a git work tree; keep ${listed} private`);
  }

  if (process.env.ANTHROPIC_API_KEY) warn('ANTHROPIC_API_KEY is set in this shell; eval-kit does not pass it to promptfoo, so runs use your Claude login');

  for (const server of s.servers) {
    try {
      const { token, expiresAt, via } = await getToken(server, { browser: false, stateDir: p.state, cwd: s.dir });
      const tools = await listTools(server.url, token);
      const how = via === 'command' ? 'token from tokenCommand' : `signed in (expires in ${expiresAt - Math.floor(Date.now() / 1000)} s)`;
      ok(`${server.name}: ${how}, ${tools.length} tools at ${server.url}`);
    } catch (e) {
      fail(`${server.name}: ${redact(e.message)}`);
    }
  }
  return bad ? 3 : 0;
}
