# choreo-cli — promptfoo evals

Evaluates the `choreo-cli` skill as a real agent skill discovered from the fixture
workspace. See [EVALS.md](../../../../../EVALS.md) at the repo root for the full guide.

## Run

```bash
npm install                      # installs the agent SDK(s)
# log in once (no API key needed locally):
#   claude        (Claude)   /   codex        (Codex)
npm run eval                     # copies the live skill into the fixtures, then runs promptfoo
npm run view
```

Pass extra promptfoo flags after `--`, e.g. `npm run eval -- --filter-pattern "T1"`.

Requires Node >= 22.22.

## Fixtures

`npm run eval` copies the live skill into
`fixtures/workspace/.claude/skills/choreo-cli` before every run.
Those copies are gitignored; do not commit them. Commit only what the tests need around the
skill: sample projects and stubs.

## What to fill in

`tests/triggering.yaml` and `tests/task-quality.yaml` ship with TODOs — replace
them with real cases for this skill (a positive trigger, a boundary/negative
case, and a representative task with deterministic checks + one rubric).
