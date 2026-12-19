---
name: choreo-cli
description: >
  Choreo Cloud (formerly WSO2 Cloud) work through the `choreo` CLI (the Choreo CLI). Use for any task that
  runs `choreo`, or creates, builds, deploys or inspects an integration or an AI agent on Choreo Cloud. Use
  when the user wants to build an app on Choreo Cloud from a requirement, deploy code from a repository there,
  change an app already running there, or deploy a Choreo Cloud sample, or is getting started: new to Choreo Cloud, asks what they can build, or has
  an empty or just-created project.
---

# Choreo Cloud through the `choreo` CLI

You run single `choreo` commands. Integration is `choreo intg`, AI & Agent Management is `choreo am`.

## The CLI documents itself

- `choreo help <product> --output json` is the source of truth for commands, flags, examples and the fields
  each result carries. Read it for the command you are about to run, `choreo help <product> <command> --output json`;
  it never goes stale against this skill.
  The root form (`choreo help --output json`) is large; read it only to find which products exist.
- Run every command except `choreo login` with `--output json --no-input`. A result's `next` names the command
  that comes next, with real values: run it, or tell the user why not.
- A refusal carries a code and a recovery command. Follow the recovery before you try another way.
- A command that deletes asks for `--yes`. Ask the user first, every time.

## What the user sees

Check each outcome with a `choreo` read, and keep the check to yourself: tell the user what changed, not what
the read returned. When a result carries `tryOutUrl`, give the user that link as the place to try what you made;
otherwise, when it carries `consoleUrl`, give that link as the place to see it. Copy links only from results.

## Before the first command

1. `choreo version`. If `choreo` is missing, or answers `unknown command "version"` (the earlier Choreo CLI,
   which this one replaces), give the user the install line from
   `https://github.com/wso2/wso2-cli#installation` and wait. The installer asks before it removes the earlier
   CLI.
2. `choreo product list`. Install a missing product with `choreo product install <product>` (`intg`, `am`).
3. `choreo whoami`. If there is no session, run `choreo login`, the one command you run without `--no-input`: it
   opens a browser on the user's machine (the first run also creates the Choreo Cloud context), and the user
   signs in there. If this session cannot open a browser, give the user `choreo login --device` to run instead.
   Check again with `choreo whoami`.
4. The organization is `choreo org current`. The project is the one the user names: `choreo project list`
   shows them, `choreo project create` makes one, and `choreo project use <project>` selects it for every
   product command.

## How Choreo Cloud behaves

- **Lifecycle.** Creating an integration starts its first build, and creating an agent starts its first build
  and deploy. Wait for those (`choreo intg integration build list`, `choreo am agent deployment show`), then
  deploy the integration.
- **Integration ids.** An integration's `id` is unique in the organization; its name is unique only in its
  project. Name it by the `id` its create (or `choreo intg integration list`) returned in every later command.
- **Waiting.** Commands that start work (`build run`, `deploy`) take `--wait`; use it. Reads never wait:
  while a read reports work in progress, its `next` repeats the same read. An agent's build takes about
  7 minutes and its deploy about 4, so wait 60 to 120 seconds between reads. Wait with one plain command,
  `sleep 90; choreo <read> --output json --no-input`, run in the background where your tool can, and read its
  output when it ends before the next: some tools refuse a long `sleep` in the foreground, and a shell loop or a
  watcher over `choreo` asks the user to approve it. On a failed state, stop and show the user the reason.
- **Bindings take effect on the next deploy.** After you link a configurable, or attach an MCP proxy or LLM
  provider to an agent, deploy that integration or agent again. `needsDeploy` on the read says when one is
  still due.
- **An MCP proxy is ready when it is `Deployed`** in the target environment, not when it is listed.
- **Names are unique in the organization.** Start from the name the user or sample gives. If it is taken,
  ask the user for another.

## Secrets stay with the user

An API key never passes through you: never in a command you run, a file you write, or a message you write,
including a key the user pasted into the chat. Every secret reaches `choreo` as an **export pair** the user runs:
one line that exports the key, one `choreo` command that names the variable. When an
LLM provider must be created, give the user this pair with every value filled in except the key:

```sh
export CHOREO_AM_LLM_API_KEY=<your-api-key>
choreo am llm-provider create <name> --template <template> --api-key-variable CHOREO_AM_LLM_API_KEY
```

Add `--gateway <gateway>` only when `choreo am gateway list` shows more than one egress gateway in the
agent's environment; ask the user which.

When the user has pasted a key, the placeholder stays `<your-api-key>`; call it "the key you pasted" and tell the
user to rotate it, since the chat has seen it.

Tell the user to replace `<your-api-key>` and run both lines in their own terminal, outside this agent
session (a shell escape inside the session shows the key to you), then say "done". On Windows PowerShell
the first line is `$env:CHOREO_AM_LLM_API_KEY = "<your-api-key>"`. Then check with
`choreo am llm-provider show <name>` until it is usable. If `show` reports no gateway in the agent's
environment, run the `choreo am llm-provider deploy` command its `next` names.

For an integration's secret configurable the pair is `export CHOREO_INTG_<NAME>=<your-api-key>` and
`choreo intg integration configurable update <integration> --env <environment> --configurable <key>
--secret-variable CHOREO_INTG_<NAME>`, with the same rules. `<key>` is the dotted key
(`<org>.<module>.<name>`) that `choreo intg integration configurable list <integration> --env <environment>`
shows: read it before you write the pair.

## Build an app

When the user describes something to build or deploy that is not a named sample, points at code in a
repository, or asks to change an app whose `AGENTS.md` names Choreo Cloud components, read
`references/build-app.md` and follow it. A described requirement never gets the sample offer.

## Samples

Choreo Cloud samples are ready-made projects that deploy end to end. When the user asks for one, or the
offer rule below fires, read `references/samples.md` and follow it.

**Offer once**, in one sentence, when the user's goal is open-ended, or the project in use has no
integrations and no agents and the user has not named something to build. Judge emptiness only from what
you already know: a project you just created, or empty listings you already ran for the user. If the user
declines or ignores the offer, do not offer again in this session.
