---
name: wso2-cli
description: >
  WSO2 Cloud work through the `ws` CLI (the WSO2 CLI). Use for any task that runs `ws`, or creates,
  builds, deploys or inspects an integration or an AI agent on WSO2 Cloud. Use when the user wants to
  deploy a WSO2 Cloud sample, or is getting started: new to WSO2 Cloud, asks what they can build, or has
  an empty or just-created project.
---

# WSO2 Cloud through the `ws` CLI

You run single `ws` commands. Integration is `ws intg`, Agent Management is `ws am`.

## The CLI documents itself

- `ws help <product> --output json` is the source of truth for commands, flags, examples and the fields each
  result carries. Read it for the command you are about to run, `ws help <product> <command> --output json`;
  it never goes stale against this skill.
  The root form (`ws help --output json`) is large; read it only to find which products exist.
- Run every command except `ws login` with `--output json --no-input`. A result's `next` names the command that
  comes next, with real values: run it, or tell the user why not.
- A refusal carries a code and a recovery command. Follow the recovery before you try another way.
- A command that deletes asks for `--yes`. Ask the user first, every time.

## What the user sees

Check each outcome with a `ws` read, and keep the check to yourself: tell the user what changed, not what the
read returned. When a result carries `tryOutUrl`, give the user that link as the place to try what you made;
otherwise, when it carries `consoleUrl`, give that link as the place to see it. Copy links only from results.

## Before the first command

1. `ws version`. If `ws` is missing, give the user the install line from
   `https://github.com/wso2/wso2-cli#installation` and wait.
2. `ws product list`. Install a missing product with `ws product install <product>` (`intg`, `am`).
3. `ws whoami`. If there is no session, run `ws login`, the one command you run without `--no-input`: it
   opens a browser on the user's machine (the first run also creates the WSO2 Cloud context), and the user
   signs in there. If this session cannot open a browser, give the user `ws login --device` to run instead.
   Check again with `ws whoami`.
4. The organization is `ws org current`. The project is the one the user names: `ws project list` shows
   them, `ws project create` makes one, and `ws project use <project>` selects it for every product command.

## How WSO2 Cloud behaves

- **Lifecycle.** Creating an integration starts its first build, and creating an agent starts its first build
  and deploy. Wait for those (`ws intg integration build list`, `ws am agent deployment show`), then deploy the
  integration.
- **Integration ids.** An integration's `id` is unique in the organization; its name is unique only in its
  project. Name it by the `id` its create (or `ws intg integration list`) returned in every later command.
- **Waiting.** Commands that start work (`build run`, `deploy`) take `--wait`; use it. Reads never wait:
  while a read reports work in progress, its `next` repeats the same read. An agent's build takes about
  7 minutes and its deploy about 4, so wait 60 to 120 seconds between reads. Wait with one plain command,
  `sleep 90; ws <read> --output json --no-input`, run in the background where your tool can, and read its
  output when it ends before the next: some tools refuse a long `sleep` in the foreground, and a shell loop or a
  watcher over `ws` asks the user to approve it. On a failed state, stop and show the user the reason.
- **Bindings take effect on the next deploy.** After you link a configurable, or attach an MCP proxy or LLM
  provider to an agent, deploy that integration or agent again. `needsDeploy` on the read says when one is
  still due.
- **An MCP proxy is ready when it is `Deployed`** in the target environment, not when it is listed.
- **Names are unique in the organization.** Start from the name the user or sample gives. If it is taken,
  ask the user for another.

## Secrets stay with the user

An API key never passes through you: never in a command you run, a file you write, or a message you write,
including a key the user pasted into the chat. When an
LLM provider must be created, give the user this pair with every value filled in except the key:

```sh
export WSO2_AM_LLM_API_KEY=<your-api-key>
ws am llm-provider create <name> --template <template> --api-key-variable WSO2_AM_LLM_API_KEY
```

Add `--gateway <gateway>` only when `ws am gateway list` shows more than one egress gateway in the agent's
environment; ask the user which.

When the user has pasted a key, the placeholder stays `<your-api-key>`; call it "the key you pasted" and tell the
user to rotate it, since the chat has seen it.

Tell the user to replace `<your-api-key>` and run both lines in their own terminal, outside this agent
session (a shell escape inside the session shows the key to you), then say "done". On Windows PowerShell
the first line is `$env:WSO2_AM_LLM_API_KEY = "<your-api-key>"`. Then check with
`ws am llm-provider show <name>` until it is usable. If `show` reports no gateway in the agent's
environment, run the `ws am llm-provider deploy` command its `next` names.

## Samples

WSO2 Cloud samples are ready-made projects that deploy end to end. When the user asks for one, or the
offer rule below fires, read `references/samples.md` and follow it.

**Offer once**, in one sentence, when the user's goal is open-ended, or the project in use has no
integrations and no agents and the user has not named something to build. Judge emptiness only from what
you already know: a project you just created, or empty listings you already ran for the user. If the user
declines or ignores the offer, do not offer again in this session.
