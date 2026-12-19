---
name: agent-control-plane
description: Use when an agent needs to work with WSO2 Agent Control Plane (AMP 2.x) through `amctl` — install the CLI, log in, register an external agent and get its API key, list projects and agents, bind LLM providers and MCP proxies to an agent, apply or export resource documents, and pull traces.
---

# agent-control-plane

Drive `amctl` to manage Agent Control Plane resources end-to-end. Locks the non-obvious patterns of the CLI into a predictable shape so calls don't silently fail or return half-empty envelopes.

**Your approach:** Show a short plan before starting. Use ✓ for success, ✗ for failure. When something fails, diagnose the likely cause and propose a fix before trying another approach.

**Flag shape is owned by `amctl <verb> --help`, not this skill.** Skills can't stay in lockstep with CLI versions; `--help` always reflects the installed binary. This document carries the things `--help` *won't* tell you: when to call which verb, what its output really means, and where the CLI's surface is misleading.

**What Agent Control Plane is.** It registers agents that run somewhere else (*external* agents), routes their LLM and MCP calls through the AI Gateway, and stores their traces. It does not build, host or deploy agent code: there are no builds, no deploys, and no runtime logs or metrics. Each organization has one hidden environment, so nothing takes an environment. (For the earlier agent-manager release that builds and hosts agents, use the `manage-agent` skill from the `agent-manager` plugin instead.)

## Reference files

- **`references/troubleshooting.md`** — symptom → cause → fix table for non-obvious CLI behavior (refused creates, missing API keys, empty trace lists, shell traps). Load when an `amctl` call surprises you.
- **`references/triage.md`** — diagnostic flow for "I registered the agent but no traces show up" (registration → gateway bindings → traces). Load when verifying a new agent or chasing missing traces.

## Install

If `command -v amctl` returns a path, check it is a 2.x CLI: `amctl apply --help` must succeed. If `apply` is an unknown command, the installed `amctl` is older than this skill (it still lists `agent build`, `agent deploy` and `agent logs`, which Agent Control Plane servers don't serve). Tell the user, and offer to reinstall.

Otherwise: ask the user whether they want to install it themselves or have you do it.

> "`amctl` isn't installed. Would you like me to install it for you, or would you prefer to do it yourself?"

**If they want you to install it:**

Run the bundled wrapper. It checks idempotency, execs the upstream installer (the newest `amctl/*` release), and prints a one-line status with the PATH outcome.

```bash
bash <absolute-path-to-skill>/scripts/install-amctl.sh
```

After the installer finishes, **stop and tell the user**: open a new terminal so the updated `PATH` is picked up, then log in.

## Log in

Login is always the user's job: it asks for a password or opens a browser. **Never attempt login from this session, even against localhost.** Tell the user which command fits their server:

| Server's `auth.mode` | Command for the user |
|---|---|
| `file` (the default for a local install) | `amctl login --url <instance-url> --username <user>` — prompts for the password |
| `idp` (ThunderID or another OIDC provider) | `amctl login --url <instance-url>` — browser sign-in |
| Choreo Cloud | `amctl login --cloud` |

File-mode sessions have no refresh token and end after 8 hours by default; when calls start failing with an auth error, ask the user to run `amctl login` again (it remembers the instance and username).

Once the user confirms login, verify with `amctl project list --json` — NOT `amctl context show`. `context show` only reflects the instance URL and looks identical for an unauthed half-configured context as for a logged-in one. The real auth canary is any org-scoped call.

## Iron rules

1. **Always pass `--json`.** Errors come back as a structured envelope (`error.code`, `error.message`, `error.additionalData.details`). Success envelopes always carry `data` plus context (`instance`, `org`, `project`, sometimes `agent`).
2. **Run `amctl <verb> --help` before every call you haven't made this session, and always before `create` / `update` / `apply`.** Flag sets evolve. Never infer flag absence from this doc, prior conversation, or a sibling agent's example.
3. **Always pass `--project <name>` explicitly** on project-scoped commands (everything under `amctl agent`). Be aware `amctl context link` exists and a user may have linked a directory (check `amctl context show`), but do not link/unlink yourself — keep every command self-describing.
4. **Create agents with `--provisioning external`.** The CLI's default is still `internal`, and the server refuses internal (hosted) agents: "Only external agents can be created in this deployment". Leave the build and repository flags out — they belong to hosted agents.
5. **The agent's API key is printed once.** `agent create --json` returns it as `data.token` (with `data.tokenExpiresAt`). Hand it to the user straight away and don't write it into files or logs yourself. If create warns that the agent has no key, see `references/troubleshooting.md`.
6. **Don't invent environment flags.** There is no `--env`: each organization has one hidden environment.
7. **Validation errors come batched** in `error.additionalData.details`. Read the full list, fix everything, retry — don't fix one at a time.

## Verb map

What exists, what it's for, and where `--help` lives. For exact flags on any row, run `amctl <verb> --help`.

| Verb | Use to | Notes |
|------|--------|-------|
| `amctl context show` | Inspect current instance / org / linked project. | Auth-blind: shows URL even when unauthed. Not a login check. |
| `amctl context link` / `unlink` | Bind a directory to a project / agent. | See iron rule 3. |
| `amctl context instance` / `org` | Switch between stored instances or organizations. | `--org` on any command overrides the org for one call. |
| `amctl project list` / `show` | Discover projects, confirm auth works. | `project list` is the login canary. |
| `amctl project create` / `delete` | Manage projects. | A new install has no projects: create one before registering an agent. |
| `amctl agent list` / `show` | Discover agents, read an agent's document. | |
| `amctl agent create` | Register an external agent and get its API key. | `--provisioning external` (iron rule 4). `--card-url` registers an A2A agent card; add `--proxy` to route it through the gateway. `--template` prints a manifest and `-f` creates from one. |
| `amctl agent status` | What the server records for the agent's deployment. | `data.status` is `not-deployed` when there is no record. Not a liveness check — the agent runs outside the control plane; traces are the evidence it runs. |
| `amctl agent delete` | Remove an agent. | Needs `-y`. Also removes its gateway keys and routes, in the background. |
| `amctl agent llm list` / `show` / `create` / `update` / `delete` | Bind an LLM provider to an agent (a model config). | `create` takes `--name` and `--provider <handle>`. The agent reads the provider's URL and key from env vars the config names (`--url-env`, `--api-key-env`). |
| `amctl agent mcp list` / `show` / `create` / `update` / `delete` | Bind an MCP proxy to an agent (an MCP config). | `create` takes `--name` and `--proxy <handle>`; env var flags as for `llm`. |
| `amctl agent card show` / `update` / `refresh` | Read or register an A2A agent's card and its routing. | |
| `amctl agent traces` | List the agent's OTel traces. | `--condition` narrows to built-in heuristics (`error_status`, `high_latency`, `high_token_usage`, `tool_call_fails`, `excessive_steps`); many more filters — run `--help`. The count is `data.totalCount`; page with `--cursor <data.nextCursor>`. |
| `amctl agent trace` | Span tree for a single `traceId`. | Add `--span <spanId>` for one span's full attrs / events. Trace lists use `durationInNanos`, spans use `durationNs`. |
| `amctl agent traces export` | Bulk dump full span data for traces in a window. | `--since` (or `--start` + `--end`) is required. |
| `amctl llm-provider list` / `show` / `create` / `deploy` | Manage organization LLM providers and place them on gateways. | Creating providers needs an admin role; developers can read them and bind them to agents. |
| `amctl mcp-server list` / `show` | Read MCP servers and which proxies use them. | |
| `amctl mcp-proxy list` / `show` | Read MCP proxies, where they are deployed, and their scopes. | Agents bind to the proxy, not the server. |
| `amctl gateway list` / `show` | Read the organization's gateways. | |
| `amctl <kind> init` | Write a starter folder of documents (`agent`, `llm-provider`, `mcp-server`, `mcp-proxy`). | `agent init --llm-provider <h> --mcp-proxy <h>` pre-binds them. |
| `amctl <kind> export` | Print an existing resource as an apply document. | Same kinds as `init`. |
| `amctl apply -f <file\|dir>` | Create or update resources from documents. | `--dry-run` first. `--wait` polls until they settle. `--keys-file` writes created API keys to a 0600 file instead of printing them. |
| `amctl delete -f <file\|dir>` | Delete the resources a set of documents describes. | Needs `--yes`. |
| `amctl api <endpoint>` | Call any control plane API route with the stored login. | Fills `{project}` from context. Use it only when no verb covers the call. |

## End-to-end recipe

The flow for "register an agent, connect it to the gateway, and confirm it is sending traces." For exact flags at each step, run `amctl <verb> --help` against your installed binary.

Example plan to announce before you start:

```text
I'll register the agent and confirm its traces reach Agent Control Plane.
Here's what I'll do:
✦ Confirm amctl is a 2.x CLI and you're logged in
✦ Run `amctl agent create --help` to lock onto the current flag set
✦ Register the agent as external and hand you its API key
✦ Bind the LLM providers and MCP proxies it should call
✦ Once it has run, pull a recent trace
```

1. **Create.** `amctl agent create <name> --project <p> --display-name "<name>" --provisioning external --json`. Keep `data.token` for the user (iron rule 5). For an A2A agent, add `--card-url <url>`.
2. **Bind what it calls.** Find handles with `amctl llm-provider list --json` and `amctl mcp-proxy list --json`, then `amctl agent llm create <agent> --project <p> --name <config> --provider <handle> --json` and `amctl agent mcp create <agent> --project <p> --name <config> --proxy <handle> --json`. Tell the user which env vars the agent must read (from the config's output) to reach the gateway.
3. **Instrument and run.** The user runs their agent with the API key as its span key; the console's **Configure instrumentation** panel on the agent's page shows the exporter settings. The control plane doesn't run the agent, so this step is the user's.
4. **Watch traces.** `amctl agent traces <agent> --project <p> --since 1h --json`. An empty list means the agent hasn't run, the window is too narrow, or its spans aren't arriving — run `references/triage.md`. Drill into one with `amctl agent trace <agent> <traceId> --project <p> --json`.

For more than one resource, or to keep the setup in version control, prefer documents: `amctl agent init <name> --project <p> --llm-provider <h> --mcp-proxy <h>`, edit, then `amctl apply -f <dir> --dry-run` and `amctl apply -f <dir>`.

When anything in this flow returns a surprising envelope, check `references/troubleshooting.md` before reaching for a workaround.
