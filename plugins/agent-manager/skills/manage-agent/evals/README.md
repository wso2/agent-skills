# manage-agent — promptfoo evals

Evaluates the `manage-agent` skill as a real agent skill discovered from the fixture
workspace against an offline `amctl` stub (`fixtures/workspace/bin/amctl.js`). See
[EVALS.md](../../../../../EVALS.md) at the repo root for the full guide.

## Run

```bash
npm install     # installs @openai/codex-sdk
# log in once (no API key needed locally): codex
npm run eval    # copies the live skill into fixtures/workspace, then runs promptfoo
npm run view
```

Pass extra promptfoo flags after `--`, e.g. `npm run eval -- --filter-pattern "Q1"`.

Requires Node >= 22.22.

## Fixtures

`npm run eval` copies the live skill into `fixtures/workspace/.agents/skills/manage-agent`
before every run. Those copies are gitignored; do not commit them.

`fixtures/workspace/bin/amctl.js` stubs the `amctl` CLI with realistic `--help` output,
JSON envelopes, and sharp edges (auth-blind `context show`, empty `agent get` status,
`buildName` vs UUID `buildId`, `--env` requirement on runtime commands, and `--url`
requiring `--name` on `login`) so the suite runs offline with no cluster or credentials.

## Test coverage

- `tests/triggering.yaml` (`T1`–`T5`): positive triggers (deploy/login guidance,
  first-time user with no instance yet, MCP/LLM bindings) and negative boundary cases
  (plain FastAPI, Asgardeo React PKCE).
- `tests/task-quality.yaml` (`Q1`–`Q3`): crash-loop triage against the stubbed CLI,
  auth verification canary + self-hosted login syntax, and `agent create` `--help`
  discipline (omitting `--port` for `chat-api`, polling with `buildName`, verifying
  liveness via `logs`/`metrics`).
