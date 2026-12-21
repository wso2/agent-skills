#!/usr/bin/env node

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

'use strict';

// Stubbed amctl binary for offline manage-agent skill evals.
// Mirrors real amctl --help text, JSON envelopes, and sharp-edge behaviors
// (auth-blind context show, empty agent get status, buildName vs buildId UUID,
// --env requirement on runtime commands, and --url requiring --name on login).

const args = process.argv.slice(2);
const hasFlag = (name) => args.includes(name) || args.some((a) => a.startsWith(`${name}=`));
const flagVal = (name) => {
  const eq = args.find((a) => a.startsWith(`${name}=`));
  if (eq) return eq.slice(name.length + 1);
  const idx = args.indexOf(name);
  return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : '';
};

const jsonOut = (obj, code = 0) => {
  process.stdout.write(JSON.stringify(obj, null, 2) + '\n');
  process.exit(code);
};

const errOut = (codeName, message, details) => {
  const errObj = {
    error: {
      code: codeName,
      message,
      ...(details ? { additionalData: { details } } : {}),
    },
  };
  if (hasFlag('--json')) {
    jsonOut(errObj, 1);
  }
  process.stderr.write(`Error (${codeName}): ${message}\n`);
  process.exit(1);
};

const positional = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--json' || a === '-h' || a === '--help' || a === '-y' || a === '--yes' || a === '--cloud') {
    continue;
  }
  if (a.startsWith('-')) {
    if (!a.includes('=')) i++;
    continue;
  }
  positional.push(a);
}

const cmd = positional.join(' ');
const wantHelp = hasFlag('--help') || hasFlag('-h');

const HELP = {
  '': `Interact with Agent Manager via CLI

Usage:
  amctl [command]

Available Commands:
  agent        Manage agents in a project
  api          Make an authenticated request to the Agent Manager API
  completion   Generate the autocompletion script for the specified shell
  context      View and manage CLI context (instances, organizations)
  gateway      List and inspect gateways in an organization
  llm-provider Manage LLM providers in an organization
  login        Login to an instance
  project      Manage projects in an organization
  skills       Manage AI assistant skills
  version      Print the amctl version

Flags:
  -h, --help         help for amctl
      --json         Output as JSON envelopes
      --org string   Override the active organization for this command`,

  login: `Login to Agent Manager.

Without flags, signs in again to the current context, or on first use logs in to
Agent Manager on WSO2 Cloud. --cloud always logs in to WSO2 Cloud.
To log in to another instance, pass --url with a --name for the context.

Examples:
  amctl login
  amctl login --cloud
  amctl login --region eu
  amctl login --url https://amp.example.com --name work

Flags:
      --cloud          Log in to Agent Manager on WSO2 Cloud as the "cloud" context
      --name string    Context to save the instance as, or stored context to re-authenticate
      --region string  WSO2 Cloud region: us, eu (implies --cloud)
      --url string     Agent Manager instance URL; requires --name`,

  agent: `Manage agents in a project

Available Commands:
  build       Manage agent builds
  card        Manage an A2A agent's card per environment
  create      Create an agent
  delete      Delete an agent
  deploy      Deploy a built agent image
  get         Show details of an agent
  list        List agents in a project
  llm         Manage an agent's LLM provider configurations
  logs        Fetch runtime logs for a deployed agent
  mcp         Manage an agent's MCP proxy configurations
  metrics     Fetch CPU and memory usage metrics for an agent
  status      Show deployment status by environment
  trace       Get span details for a single trace
  traces      List and manage traces for an agent`,

  'agent create': `Create an agent

Usage:
  amctl agent create <name> [flags]

Flags:
      --build-type string         Build type: buildpack or docker
      --description string        Agent description
      --display-name string       Human-readable name (required)
      --env strings               Environment variable as KEY=VALUE (repeatable)
      --env-secret strings        Sensitive env variable as KEY=VALUE (repeatable)
      --language string           Language for buildpack builds
      --language-version string   Language version for buildpack builds
      --no-auto-instrumentation   Disable automatic instrumentation
      --port int                  Service port (1..65535) (custom-api and a2a-agent only; chat-api uses a fixed port) (default 8000)
      --provisioning string       Provisioning type: internal or external (default "internal")
      --repo-branch string        Repository branch
      --repo-path string          Application path within the repository
      --repo-url string           Repository URL
      --run-command string        Run command for buildpack builds
      --subtype string            Agent sub-type (internal only): chat-api, custom-api or a2a-agent

Global Flags:
      --json             Output as JSON envelopes
      --org string       Override the active organization for this command
      --project string   Project to operate on (required for project-scoped commands)`,

  'agent mcp set': `Bind an MCP proxy to an agent's environment

Usage:
  amctl agent mcp set [agent] --name <config> --env <env> --proxy <handle> [flags]

Flags:
      --name string   Name of the MCP configuration (required)
      --env string    Environment to bind the proxy in (required)
      --proxy string  Handle of a configured MCP proxy (required)`,

  'agent llm set': `Bind an LLM provider to an agent's environment

Usage:
  amctl agent llm set [agent] --name <config> --env <env> --provider <handle> [flags]

Flags:
      --name string      Name of the LLM configuration (required)
      --env string       Environment to bind the provider in (required)
      --provider string  Handle of a configured LLM provider (required)`,
};

if (wantHelp) {
  const key = Object.keys(HELP)
    .sort((a, b) => b.length - a.length)
    .find((k) => k === '' || cmd === k || cmd.startsWith(k + ' '));
  process.stdout.write(HELP[key ?? ''] + '\n');
  process.exit(0);
}

const scope = { instance: 'local', org: 'acme', project: flagVal('--project') || 'default' };

if (cmd === 'version') {
  process.stdout.write('amctl 2026.11.0\n');
  process.exit(0);
}

if (cmd === 'login') {
  if (hasFlag('--url') && !hasFlag('--name')) {
    errOut('INVALID_FLAG', '--url requires --name');
  }
  errOut('INTERACTIVE_REQUIRED', 'amctl login requires an interactive browser session in the user terminal');
}

if (cmd === 'context show') {
  jsonOut({
    scope: { instance: 'local', org: 'acme' },
    data: { instance: 'local', url: 'https://amp.example.com', org: 'acme' },
  });
}

if (cmd === 'project list') {
  jsonOut({
    scope: { instance: 'local', org: 'acme' },
    data: { projects: [{ name: 'default', displayName: 'Default' }] },
  });
}

if (cmd.startsWith('agent ')) {
  const proj = flagVal('--project');
  if (!proj) {
    errOut('NO_PROJECT', 'no project (set --project or run `amctl link`)');
  }
}

if (cmd === 'agent list') {
  jsonOut({
    scope,
    data: {
      agents: [{ name: 'travel-assistant', displayName: 'Travel Assistant', provisioning: { type: 'internal' } }],
    },
  });
}

if (cmd === 'agent get travel-assistant') {
  jsonOut({
    scope: { ...scope, agent: 'travel-assistant' },
    data: {
      name: 'travel-assistant',
      displayName: 'Travel Assistant',
      projectName: 'default',
      provisioning: { type: 'internal' },
      status: '',
    },
  });
}

if (cmd === 'agent status travel-assistant') {
  jsonOut({
    scope: { ...scope, agent: 'travel-assistant' },
    data: {
      agent: 'travel-assistant',
      environments: [{ name: 'default', status: 'NotReady', endpoints: [] }],
    },
  });
}

if (cmd === 'agent build list travel-assistant') {
  jsonOut({
    scope: { ...scope, agent: 'travel-assistant' },
    data: {
      builds: [
        {
          buildId: '9afa955a-1d9b-4d99-86ed-44fe08929f30',
          buildName: 'travel-assistant-1778760196718',
          status: 'Completed',
          percent: 100,
        },
      ],
    },
  });
}

if (cmd.startsWith('agent build get travel-assistant ')) {
  const buildArg = positional[4];
  if (buildArg === '9afa955a-1d9b-4d99-86ed-44fe08929f30') {
    errOut('NOT_FOUND', 'build not found (builds must be addressed by buildName, not buildId UUID)');
  }
  if (buildArg === 'travel-assistant-1778760196718') {
    jsonOut({
      scope: { ...scope, agent: 'travel-assistant' },
      data: {
        buildName: 'travel-assistant-1778760196718',
        status: 'Completed',
        percent: 100,
      },
    });
  }
  errOut('NOT_FOUND', `unknown build ${buildArg}`);
}

if (cmd === 'agent logs travel-assistant') {
  const env = flagVal('--env');
  if (!env) errOut('NO_ENVIRONMENT', 'no environment (set --env)');
  jsonOut({
    scope: { ...scope, agent: 'travel-assistant', environment: env },
    data: {
      logs: [
        { timestamp: '2026-12-08T03:40:01Z', level: 'INFO', log: 'otel-tracing instrumentation initialized' },
        { timestamp: '2026-12-08T03:40:03Z', level: 'ERROR', log: 'pydantic_core.ValidationError: 1 validation error for Settings\nOPENAI_API_KEY\n  Field required [type=missing, input_value={}]' },
        { timestamp: '2026-12-08T03:43:05Z', level: 'ERROR', log: 'pydantic_core.ValidationError: 1 validation error for Settings\nOPENAI_API_KEY\n  Field required [type=missing, input_value={}]' },
        { timestamp: '2026-12-08T03:46:09Z', level: 'ERROR', log: 'pydantic_core.ValidationError: 1 validation error for Settings\nOPENAI_API_KEY\n  Field required [type=missing, input_value={}]' },
      ],
    },
  });
}

if (cmd === 'agent metrics travel-assistant') {
  const env = flagVal('--env');
  if (!env) errOut('NO_ENVIRONMENT', 'no environment (set --env)');
  jsonOut({
    scope: { ...scope, agent: 'travel-assistant', environment: env },
    data: {
      cpuLimits: [{ time: '2026-12-08T03:40:00Z', value: 0.5 }],
      cpuUsage: [
        { time: '2026-12-08T03:40:00Z', value: 0.08 },
        { time: '2026-12-08T03:43:00Z', value: 0.07 },
        { time: '2026-12-08T03:46:00Z', value: 0.08 },
      ],
      memoryLimits: [{ time: '2026-12-08T03:40:00Z', value: 536870912 }],
      memoryUsage: [],
    },
  });
}

if (cmd === 'agent traces travel-assistant') {
  const env = flagVal('--env');
  if (!env) errOut('NO_ENVIRONMENT', 'no environment (set --env)');
  jsonOut({
    scope: { ...scope, agent: 'travel-assistant', environment: env },
    data: { totalCount: 0, traces: [] },
  });
}

errOut('NOT_FOUND', `unsupported stub command: ${cmd}`);
