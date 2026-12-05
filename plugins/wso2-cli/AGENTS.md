# wso2-cli Plugin — Agent Conventions

## Skills in this Plugin

- [`skills/wso2-cli/`](./skills/wso2-cli/SKILL.md) — WSO2 Cloud integrations and AI agents through the `ws` CLI

## wso2-cli Skill

- **Before the first command:** `ws version`, `ws product list` (install `intg` and `am`), `ws whoami`; the agent runs
  `ws login` itself so the browser opens on the user's machine, or gives the user `ws login --device`. Then the
  organization (`ws org current`) and the project (`ws project use`).
- **Samples:** `references/samples.md` finds a sample in the `wso2/cloud-samples` README table, resumes from what the
  platform already holds, and maps the sample's tool-neutral `AGENTS.md` actions to `ws` commands.

## Conventions

- **Read the CLI, don't memorize it.** `ws help <product> --output json` owns commands, flags and result fields; the
  skill keeps only what help cannot give (sign-in, product behaviour, the secrets rule, the samples path).
- **Follow `next`.** Every command runs with `--output json --no-input` except `ws login`; a result's `next` and a
  refusal's recovery name the command that comes next.
- **A credential is never yours.** An LLM provider's API key goes from the user's own terminal to the CLI through an
  environment variable.
- **Samples own their steps.** The order, names and values come from the sample's `AGENTS.md`; the skill maps actions
  to commands and never restates a sample.

## Key Reference Files

- `skills/wso2-cli/references/samples.md` — find a sample, resume from the platform, the action-to-command and
  Done-when tables
