# Deploy a WSO2 Cloud sample

## Find the sample

Read these files whole, with `curl -fsSL <url>`: a fetch tool that summarizes drops the exact words
`AGENTS.md` gives you to say.

1. Read `https://raw.githubusercontent.com/wso2/cloud-samples/master/README.md`. Its table lists every
   sample with what it shows.
2. When the user named a sample, use its row. Otherwise make the offer: one sentence naming the table's
   samples and what each shows (a table of one row too), then end your turn and wait for the user's answer.
   What a sample needs comes from its `AGENTS.md`, after the user says yes.
3. Read the sample's `AGENTS.md` from the same place: `.../master/<folder>/AGENTS.md`.
4. Write `AGENTS.md`'s opening message to the user as reply text, with the project filled in, then the
   diagram's GitHub URL on `master`. A thought does not reach the user: the text does. Write it before the
   checks and the resume reads below, in the same turn. Once the project is known, the first reply text you
   write about the sample starts with the opening message.

## Resume from the platform

The platform is the record: you keep no progress of your own, so a new session continues where the last
one stopped. Before the first step:

1. Find the sample's parts by source path. A component is the sample's when its repository is
   `wso2/cloud-samples` and its path is the one `AGENTS.md` gives for that part. Run `show` on the sample's
   names first; scan the project's other components only when a name is missing or its path differs.
2. Check each step's **Done when** line in order. Skip the steps that hold and continue from the first that
   does not. Tell the user which parts already exist.

A step that is not done is in one of four states:

- **Not started or half-finished:** continue it without asking. An existing LLM provider binding is kept, and
  the provider choice is skipped.
- **In progress:** wait for it, polling the read its `next` names. Start a build or deploy only when none is
  running.
- **Failed:** stop, show the user the platform's reason and, for a build, its log (`ws intg integration build
  logs`, `ws am agent build logs`). Offer to retry that step once; the user decides.
- **Conflict** (two components from the sample's path, a binding to another proxy, a link to another
  endpoint): ask the user. Report what differs from the sample and leave it as it is; delete or recreate a
  part only when the user asks.

When every Done when holds, tell the user the sample is already deployed in the project, naming its parts,
then check the deployed agent (below). A second copy goes in another
project, with other names.

## Run it

The sample's `AGENTS.md` owns the order, the names and the values. Follow it step by step, and do what it
says to tell the user. It is written for any agent, so it names product actions, not commands. Map each
action to a `ws` command: most share the command's words (an action "deploy the integration" is
`ws intg integration deploy`), and `ws help <product> --output json` confirms the flags. The actions below
do not map by name:

| Action in `AGENTS.md` | What you run |
| --- | --- |
| Check a product is available to the organization | `ws <product> status` |
| Check a name is free in the project | `ws intg integration list`, `ws am agent list`. An agent name is unique in the organization, and no read covers every project, so an empty list does not make it free: `ws am agent create` says so when it is taken |
| Have the user add an LLM provider without the key passing through you | The pair in the skill's "Secrets stay with the user" |
| Wait until the agent's first deploy is done | Poll `ws am agent deployment show <agent>` until `state` is `running` |
| Wait until the MCP proxy is `Deployed` | Poll `ws am mcp-proxy list --integration <integration>` |
| Attach an MCP proxy / LLM provider with configuration name `<NAME>` | `ws am agent mcp create` / `ws am agent llm create` with `--name <NAME>` |
| Check the agent's environment has a variable | The `variables` field of the attach result, or of `ws am agent llm show` |
| Show the architecture diagram | Give the user the diagram's GitHub URL |

The reads behind each Done when:

| Done when checks | What you run (field) |
| --- | --- |
| An agent from the path exists | `ws am agent list` (`repo`, `path`) |
| The agent's deployment is running, nothing pending | `ws am agent deployment show <agent>` (`state`, `needsDeploy`) |
| An integration from the path exists | `ws intg integration show <integration>` (`repository`, `path`) |
| The integration is deployed | `ws intg integration deployment show <integration> --env <env>` (`status`) |
| A configurable is linked, nothing pending | `ws intg integration link list <integration>` (`links`, `needsDeploy`) |
| The MCP proxy is `Deployed` | `ws am mcp-proxy list --integration <integration>` |
| The agent has its MCP and LLM bindings | `ws am agent mcp list <agent>`, `ws am agent llm list <agent>` |

## Check the deployed agent

When `AGENTS.md` ends by giving the user a question to ask the deployed agent, ask it yourself first:
`ws am agent chat <agent> --message "<question>"`. Show the user the reply, then give them the
`ws am agent chat` command from `next`, so they can keep chatting. If the chat fails, tell the user, and
read `ws am agent deployment show <agent>` before you try anything else.
