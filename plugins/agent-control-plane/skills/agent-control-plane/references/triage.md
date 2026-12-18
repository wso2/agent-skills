# Triage: "I registered the agent but no traces show up"

Agent Control Plane doesn't run the agent, so there are no build, log or metrics signals to check. Traces are the only evidence that the agent runs and reaches the control plane. Run these in order — each step rules out one class of failure. Pair with `references/troubleshooting.md` for individual symptom→cause mappings.

```bash
AGENT=<agent-name>
PROJ=<project>

# 1. Registration — does the agent exist, and is it external?
amctl agent show "$AGENT" --project "$PROJ" --json \
  | jq '.data | {name: .metadata.name, provisioning: .spec.provisioning.type}'

# 2. Gateway bindings — does it have the LLM / MCP configs it calls through?
amctl agent llm list "$AGENT" --project "$PROJ" --json
amctl agent mcp list "$AGENT" --project "$PROJ" --json

# 3. Traces over a wide window — anything at all?
amctl agent traces "$AGENT" --project "$PROJ" --since 7d --limit 5 --json \
  | jq '{count: .data.totalCount, latest: .data.traces[0].startTime}'

# 4. Failing requests — traces exist but something errors
amctl agent traces "$AGENT" --project "$PROJ" --since 24h --condition error_status --json \
  | jq '.data.traces[] | {traceId, rootSpanName, status}'
```

## Reading the results

| Pattern | Likely cause |
|---------|--------------|
| Step 1 fails with not-found | Wrong agent or project name. `amctl agent list --project "$PROJ" --json`. |
| Step 2 lists no configs, and the agent should call an LLM or MCP server through the gateway | Nothing is bound. Bind with `agent llm create` / `agent mcp create` and give the agent the env vars they name. |
| Step 3 errors instead of returning a count | Observability module or its data plane is down or off. Server-side; tell the user. |
| Step 3 `count: 0` | Spans aren't arriving. Ask the user to confirm: the agent actually ran since registration; it exports with the API key from create (or a regenerated one) as its span key, using the settings from **Configure instrumentation** in the console; that key hasn't expired; and the exporter endpoint is reachable from where the agent runs. |
| Step 3 shows traces, but none recent | The agent stopped running or lost its key. Compare `latest` with when the user last ran it. |
| Step 4 returns traces | Spans arrive; requests fail. Open one with `amctl agent trace "$AGENT" <traceId> --project "$PROJ" --json`, then `--span <spanId>` on the failing span. Use `--condition tool_call_fails` for tool errors. |
| LLM or MCP spans fail with auth or connection errors | The agent isn't using the gateway URL and key from its binding, or can't resolve the gateway host (see the `*.gateway.localhost` row in `references/troubleshooting.md`). |
