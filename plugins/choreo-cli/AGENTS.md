# choreo-cli Plugin — Agent Conventions

## Skills in this Plugin

- [`skills/choreo-cli/`](./skills/choreo-cli/SKILL.md) — Choreo Cloud integrations and AI agents through the `choreo` CLI

## choreo-cli Skill

- **Before the first command:** `choreo version`, `choreo product list` (install `intg` and `am`), `choreo whoami`; the agent runs
  `choreo login` itself so the browser opens on the user's machine, or gives the user `choreo login --device`. Then the
  organization (`choreo org current`) and the project (`choreo project use`).
- **Samples:** `references/samples.md` finds a sample in the `wso2/cloud-samples` README table, resumes from what the
  platform already holds, and maps the sample's tool-neutral `AGENTS.md` actions to `choreo` commands.
- **Build an app:** `references/build-app.md` takes a described requirement (or code already in a repository) to a
  public GitHub repo with one subdirectory per component, an `AGENTS.md` plan, and deployed, wired components;
  `references/source-contract.md` holds what the platform needs from the code.

## Conventions

- **Read the CLI, don't memorize it.** `choreo help <product> --output json` owns commands, flags and result fields; the
  skill keeps only what help cannot give (sign-in, product behaviour, the secrets rule, the samples and build-an-app paths).
- **Follow `next`.** Every command runs with `--output json --no-input` except `choreo login`; a result's `next` and a
  refusal's recovery name the command that comes next.
- **A credential is never yours.** An LLM provider's API key goes from the user's own terminal to the CLI through an
  environment variable.
- **Samples own their steps.** The order, names and values come from the sample's `AGENTS.md`; the skill maps actions
  to commands and never restates a sample.

## Key Reference Files

- `skills/choreo-cli/references/samples.md` — find a sample, resume from the platform, the action-to-command and
  Done-when tables
- `skills/choreo-cli/references/build-app.md` — plan, repository, order, wiring, resume, report and the closed
  interruption list for an app the agent writes
- `skills/choreo-cli/references/source-contract.md` — the platform's must-haves for Ballerina integrations and
  Python agents
