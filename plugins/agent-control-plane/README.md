# agent-control-plane Plugin

Agent skill for WSO2 Agent Control Plane (AMP 2.x), driven through the `amctl` CLI.

## Skills

| Skill | Triggers |
|-------|----------|
| **agent-control-plane** | Install `amctl` and log in; register external agents and get their API keys; bind LLM providers and MCP proxies through the AI Gateway; apply or export resource documents; inspect traces and triage agents whose traces don't arrive |

Agent Control Plane registers agents that run somewhere else and doesn't build or host them, so the skill has no build, deploy, log or metrics steps. It needs an `amctl` from AMP 2.x; the skill checks for one and offers to reinstall an older CLI. For the earlier agent-manager release, which builds and hosts agents, use the [agent-manager](../agent-manager/README.md) plugin.

## Getting Started

See the [installation instructions](../../README.md#installation) in the main README to install this plugin. Once installed, just describe what you want in plain language — the skill will pick up the request. Below are some prompts to try.

### Installing and logging in

```
> Set up amctl on my machine.
```
```
> I need to log in to Agent Control Plane — walk me through it.
```

The skill checks for an existing `amctl`, asks before installing, and hands `amctl login` back to you (password for file-based sign-in, browser for an identity provider).

### Registering and connecting an agent

```
> Register an agent called hotel-booking in project travel.
```
```
> Connect the orders-agent to the openai-main LLM provider and the github MCP proxy.
```
```
> Set up my support agent and its gateway bindings as documents I can apply.
```

The skill runs `amctl <verb> --help` first to lock onto the current flag set, calls the CLI with `--json`, and hands you the agent's API key, which is shown only once.

### Inspecting traces

```
> List recent traces from the hotel-booking agent and drill into the slowest one.
```
```
> Show me the hotel-booking agent's failed tool calls from the last day.
```

### Triaging missing traces

```
> I registered my agent but no traces show up — what's wrong?
```

The skill follows the registration → bindings → traces flow in `references/triage.md` to localise the failure before recommending a fix.
