# Build an app on Choreo Cloud

You write the code for the user's requirement, push it to one GitHub repository, then create, wire and deploy
its components with `choreo`. Components can't run locally, so the platform's build and release are your only test.

## Before any code

1. The skill's "Before the first command" checks.
2. The repository route (below), so you know where the code goes.
3. `choreo am llm-provider list`, when the app has an agent. Write the agent for a usable provider's template. With
   several usable, ask which, in the plan message; with none, the plan names the LLM key pair as a secret.
4. Read `references/source-contract.md`.
5. **The plan message, then wait.** For code already in a repository, "Code already in a repository" replaces this
   step. End your turn with one message:
   - Each component: kind (agent, API integration, MCP integration) and name. An agent's name is unique across the
     organization: a name `choreo am agent list --project <p>` shows for any project in `choreo project list` is
     taken.
   - Who calls whom, and how: a link (integration → integration), an MCP binding (agent → MCP integration), or
     the agent's URL plus an API key (integration → agent). An agent reaches an integration only through an MCP
     binding, so a tool the agent needs is an MCP integration.
   - The secrets the user supplies (third-party keys, the LLM key when no provider is usable).
   - The repository name, and the project: a new one named after the app, unless the user named one.
   - Your questions about the requirement, bundled here.

   Write code only after the user's go-ahead.

## The repository

**Route.** Take the first that holds:

1. The working directory is a clone with a GitHub `origin`: use it.
2. `gh auth status` succeeds: `gh repo create <name>` with `--private` when the user asks for a private repository,
   else `--public`, then `gh auth setup-git`.
3. Otherwise interrupt once and offer both: install `gh` (`https://cli.github.com`) and run `gh auth login`, or create
   an empty repository on github.com and paste its URL. Push with plain `git`; on a credentials failure, show
   git's error and wait.

- **Name:** kebab-case from the app, under the user's account unless they name an organization. Taken: ask for
  another.
- **Local copy:** the current directory when it is empty, else `./<name>`.
- **Layout:** the root holds `README.md`, `AGENTS.md` and `.gitignore`; each component is one subdirectory named
  after it.
- **`.gitignore`, before the first commit:** `.env*`, `Config.toml` (Ballerina's local configurables, often
  secrets), `target/`, `__pycache__/`, `.venv/`, `*.pem`, `*.key`, plus what each language needs. Run `gitleaks
  detect` before a push only when `gitleaks` is installed.
- **`AGENTS.md` is the plan**, in the shape of a Choreo Cloud sample's: what the app does, the components with their
  paths, then numbered steps, each with names, values and a **Done when** line (what the platform shows once the
  step is complete). It ends with a **Change** section, an instruction to every later coding agent: the app runs
  on Choreo Cloud, so a change request is done when the change is live: commit, push, `build run` and deploy each
  changed component with the `choreo` CLI, then check it (a chat for an agent). It is the first commit, and changes only when the plan does. Progress lives on the
  platform.

## Order

1. **Write all the code, commit, push once.** A push starts no build, so every later change needs an explicit
   `build run`.
2. **Create callees before callers:** plain API integrations → integrations that call them → MCP integrations →
   agents. An agent that an integration calls is a callee, so it comes before that integration. Start a create
   early when nothing it needs is missing. An agent's first build (about 7 minutes) deploys it on its own, and that
   deploy fails with `namespace not found` while nothing in the project has deployed yet. So create the agent once an
   integration in its project has deployed; in a project with no integration, run `choreo am agent deploy` after
   its first build succeeds, which sets the project up.
3. **Wire each call** the way the plan says:

   | Call | How |
   | --- | --- |
   | Integration → integration | `choreo intg integration link create` on the caller's empty-default configurable, then deploy the caller |
   | Agent → LLM provider | `choreo am agent llm create --name <NAME>` as soon as the agent exists; the agent's next deploy picks it up |
   | Agent → MCP integration | Wait for the MCP proxy to be `Deployed`, `choreo am agent mcp create --name <NAME>`, deploy the agent |
   | Integration → agent | Create the agent first; its URL (`endpoints` on `choreo am agent deployment show`) becomes the caller's configurable default in source (commit, push, then create the caller); its key as below |

   Create all of an agent's bindings before you deploy it, so one deploy picks them all up.

   **The agent's key for an integration** goes from the platform to the integration without passing through you.
   After the integration's first deploy, mint it into a file outside the repository, hand it on in one line, then
   delete the file:

   ```sh
   choreo am agent api-key create <agent> --name <caller> --key-file <tmp>/<agent>.key --output json --no-input
   CHOREO_INTG_<NAME>="$(cat <tmp>/<agent>.key)" choreo intg integration configurable update <caller> --env <environment> --configurable <key> --secret-variable CHOREO_INTG_<NAME> --wait --output json --no-input
   rm <tmp>/<agent>.key
   ```

   That `configurable update` is the caller's one update (step 4).
4. **Secrets on integrations:** after the integration's first deploy, give the user the integration's export pair
   from the skill's "Secrets stay with the user", one `configurable update` per integration. Plain values are the
   configurable's default in source, so that one update carries the secret alone. An integration whose secret has
   no default may not start on that first deploy; the update restarts it, and its `--wait` reports how it ended.

## Resume

The platform is the record. Find the repository (the working directory's `origin`, else `gh repo view <name>`), read
its `AGENTS.md`, find the components by repository URL and path, and check each Done when line in order with the four
states in `references/samples.md` ("Resume from the platform"): not started, in progress, failed, conflict. Commit
and push unpushed work under a component's path, and tell the user. Push only fast-forwards.

## Code already in a repository

- **It has the `AGENTS.md` that "The repository" describes:** resume from it.
- **Changes are needed and you can't push:** say so and stop before you create anything.
- **It has none:** take the code to Choreo Cloud with the smallest change:

  1. **Read the code.** Each subfolder is a component: `Ballerina.toml` → integration; `requirements.txt` and an
     HTTP server → agent. Infer the calls from the URLs and variables each reads. For an agent, read
     `references/adapt-agent.md` and list the changes its checklist needs.
  2. **The plan message**: the components (named as in "Before any code" step 5), the calls, the secrets, and the
     code changes. Name each change by what it does (an agent's by the bold phrases in `adapt-agent.md`'s
     checklist), then why Choreo Cloud needs it, in one clause from the `source-contract.md` rule behind it.
     Header names, variable names and version pins stay in the diff. End it with the first question below; ask the
     rest one per turn, each with your recommendation.
     - **Project:** a new one named after the repository (recommended), or the selected one.
     - **Branch:** a new `choreo-deploy` off the default branch (recommended), or the default branch itself. A
       branch already on `origin` is a taken name.
     - **LLM provider**, from the usable ones, even when there is one.
     - **Agent name**, when the plan's name is taken: recommend a free one.
     - **The interface question** in `references/adapt-agent.md`, when it applies.
     - **Consent to the code changes**, last: the list from the plan message, with the interface answer's change
       added, then "Make these changes on `<branch>`?". A yes is the go-ahead. When the user edits the list,
       restate it and ask again. With no code changes, the previous answer is the go-ahead.
  3. **After the consent, the branch:** `git fetch origin`, then `git switch -c <branch> origin/<default>`.
  4. **The changes:** make exactly the consented changes, commit only them, and push with
     `git push -u origin <branch>`. Every create takes `--branch <branch>`.
  5. "Order", then "Report".

## Change a deployed app

Edit, commit, push, then `build run` and deploy only the components that changed. A new MCP integration the agent
uses is created and wired by "Order", its "Agent → MCP integration" row included.

## When a step fails

Show the user the platform's reason: a failed `deploy --wait` refusal ends with it, `choreo intg integration
deployment show` carries it as `reason`, and a failed build has its logs. When the reason points at the code, fix it,
push, and follow the refusal's recovery (a rebuild, then the deploy). Offer one retry; the user decides.

## Report

- The repository URL (on a new branch, the branch's URL and the compare URL
  `https://github.com/<owner>/<repo>/compare/<default>...<branch>`), each component's `consoleUrl` (or
  `tryOutUrl`), the integrations' endpoint URLs (`choreo intg integration endpoint list <integration> --env
  <environment>`), and the agent's chat endpoint.
- With an agent: ask it one question from the requirement with `choreo am agent chat`, show the reply, then give the
  user the chat command from `next`.
- Without an agent: give the user a `curl` for one endpoint, with `$API_KEY` in place of the key.

## Interruptions

Interrupt the user only for these:

1. Browser sign-in (`choreo login`, or `choreo login --device`), and GitHub for a private repository when a
   recovery names it: the user installs the Choreo Cloud app on the repository's owner on GitHub, then you run
   `choreo github connect` and the user authorizes the app in the browser it opens.
2. No repository route: install `gh`, or paste a repository URL.
3. The plan go-ahead, with every question about the requirement bundled in; for code already in a repository, its
   questions one per turn, ending with consent to the code changes.
4. Which LLM provider, when several are usable (for code already in a repository, always).
5. The LLM key pair, when none is usable.
6. Which gateway, when there are several egress gateways.
7. One export pair per other secret.
8. A taken name (component, repository or branch).
9. Confirming a delete.
10. A failed step: the reason, and one retry offered.
11. A conflict: two components from one path, a binding to another proxy, a link to another endpoint.
12. Existing code blocked: changes needed without push access.

You choose the language, framework, structure and API shape yourself, within `references/source-contract.md`.
