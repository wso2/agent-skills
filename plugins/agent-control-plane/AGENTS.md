# agent-control-plane Plugin — Agent Conventions

## Skills in this Plugin

- [`skills/agent-control-plane/`](./skills/agent-control-plane/SKILL.md) — drive WSO2 Agent Control Plane (AMP 2.x) through `amctl`

## agent-control-plane Skill

Agent Control Plane registers agents that run elsewhere (external agents); it doesn't build, deploy or host them. End-to-end `amctl` workflow:
1. **Install / login** — install a 2.x CLI (`amctl apply --help` succeeds), defer login to the user, verify with `project list --json`
2. **Register** — `agent create --provisioning external`; always pass `--json` and `--project`; hand the once-shown API key to the user
3. **Connect** — bind LLM providers and MCP proxies with `agent llm create` / `agent mcp create`, or write documents and `amctl apply`
4. **Verify / triage** — traces are the only runtime signal; when none arrive, run the registration → bindings → traces flow in `references/triage.md`

## Key Reference Files

- `skills/agent-control-plane/references/triage.md` — diagnostic flow for "I registered the agent but no traces show up"
- `skills/agent-control-plane/references/troubleshooting.md` — symptom → cause → fix table for non-obvious CLI behavior
- `skills/agent-control-plane/scripts/install-amctl.sh` — bundled wrapper around the upstream installer
