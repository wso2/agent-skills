# amctl sharp edges

Non-obvious failure modes the CLI surfaces poorly or not at all. Read this when an `amctl` call produces a surprising error, an empty envelope, or a "looks fine but isn't" success.

| Symptom / mistake | Why | Fix |
|-------------------|-----|-----|
| `unknown command "build"` / `"deploy"` / `"logs"` / `"metrics"` under `amctl agent` | Agent Control Plane doesn't host agents, so those commands are gone. | Don't look for a replacement: the agent runs outside the control plane. Traces are the only runtime signal (`agent traces`). |
| `unknown command "apply"`, or `amctl agent --help` still lists `build` / `deploy` | The installed `amctl` predates Agent Control Plane. | Reinstall with the bundled script (or the user's own method) and open a new terminal. |
| `unknown flag: --env` | Environment selection was removed; each organization has one hidden environment. | Drop the flag. |
| `agent create` fails with "Only external agents can be created in this deployment" (HTTP 501) | `--provisioning` defaults to `internal`, which the server refuses. | Add `--provisioning external` and remove build / repository flags. |
| `agent create` fails with validation errors about build or repository fields | Those fields belong to hosted agents. | Remove them; an external agent needs only name, `--display-name` and `--provisioning external` (plus `--card-url` for A2A). |
| `INVALID_FLAG: --project ...` | Agent commands are project-scoped. | Pass `--project <name>`. |
| `agent create` succeeded but printed "Observability is off on this server, so the agent has no API key." | The server runs without the observability module, so there are no span keys and no traces. | Expected on that server: the agent is registered. Traces need the operator to turn the observability module on. |
| `agent create` succeeded with "warning: agent created without an API key: …" | The agent exists, but the observability data plane didn't answer (5 s limit) or refused the key request. | Don't re-run create (it would fail with a conflict). Get a key later with **Configure instrumentation** on the agent's page in the console, or `amctl api -X POST "/observability/agents/<agent>/span-key?project=<p>"`. |
| The user lost the API key | It is shown once and can't be read back. | Generate a new one as in the row above. |
| `agent status` says `not-deployed`, or its status says nothing about whether the agent is up | The control plane doesn't run external agents, so it has no liveness to report. | Confirm the agent runs from traces (`agent traces --since 1h`), or ask the user. |
| `agent traces` returns an empty `data.traces` | Agent hasn't run since registration, window too narrow, or spans aren't arriving. | Widen `--since`, then follow `references/triage.md`. |
| `agent traces` returns an error rather than an empty list | The observability module or its data plane isn't answering. | Server-side: tell the user to check the observability services. Retrying won't help. |
| Trace list field `durationInNanos`, span field `durationNs` | Field naming differs between traces and spans. | Read both names when normalizing. |
| More traces than `--limit` | Results are paged. | Re-run with `--cursor <data.nextCursor>`, keeping the same window, sort and filters. |
| The agent can't reach the gateway at `*.gateway.localhost` | Browsers resolve `*.localhost` to 127.0.0.1, but some runtimes and CLI tools don't. | Add the host to `/etc/hosts`, or call `localhost:<gateway port>` with the `Host` header set to the gateway host name. |
| `agent llm create` / `agent mcp create` fails with not-found for the handle | Handles are the provider's or proxy's handle, not its display name. | Take the handle from `amctl llm-provider list --json` / `amctl mcp-proxy list --json`. |
| Calls start failing with an auth error after a few hours | File-mode logins have no refresh token (8-hour sessions by default). | Ask the user to run `amctl login` again — never do it yourself. |
| `amctl context show --json` looks logged in but `project list` fails | `context show` only reflects the instance URL, not auth state. | Treat `amctl project list --json` as the login canary, never `context show` alone. |
| `apply` printed API keys into the conversation | Created keys are printed unless told otherwise. | Pass `--keys-file <path>` so they go to a 0600 file, and tell the user where it is. |
| `delete -f` or `agent delete` stops at a prompt | Deletes confirm first. | `amctl delete -f <path> --yes` / `amctl agent delete <agent> --project <p> -y` — only after the user agreed to the delete. |
| `jq` errors with `syntax error, unexpected //` inside an object literal | `//` (alternative) needs parens inside object construction. | Wrap in parens: `jq '.data \| {x: (.a // .b)}'`. |
| `zsh: read-only variable: status` inside a polling loop | zsh aliases `$status` to `$?`. | Rename the variable — `st`, `agent_status`, anything else. |
