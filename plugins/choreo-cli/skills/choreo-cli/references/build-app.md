# Build an app on Choreo Cloud

You write the code for the user's requirement, push it to one public GitHub repository, then create, wire and deploy
its components with `choreo`. Components can't run locally, so the platform's build and release are your only test.

## Before any code

1. The skill's "Before the first command" checks.
2. The repository route (below), so you know where the code goes.
3. `choreo am llm-provider list`, when the app has an agent. Write the agent for a usable provider's template. With
   several usable, ask which, in the plan message; with none, the plan names the LLM key pair as a secret.
4. Read `references/source-contract.md`.
5. **The plan message, then wait.** End your turn with one message:
   - Each component: kind (agent, API integration, MCP integration) and name.
   - Who calls whom, and how: a link (integration → integration), an MCP binding (agent → MCP integration), or
     the agent's URL plus an API key (integration → agent). An agent reaches an integration only through an MCP
     binding, so a tool the agent needs is an MCP integration.
   - The secrets the user supplies (third-party keys, the LLM key when no provider is usable).
   - The repository name, and the project: a new one named after the app, unless the user named one.
   - Your questions about the requirement, bundled here.

   Write code only after the user's go-ahead.

## The repository

**Route.** Take the first that holds:

1. The working directory is a clone with a public GitHub `origin`: use it.
2. `gh auth status` succeeds: `gh repo create <name> --public`, then `gh auth setup-git`.
3. Otherwise interrupt once and offer both: install `gh` (`https://cli.github.com`) and run `gh auth login`, or create
   an empty public repository on github.com and paste its URL. Push with plain `git`; on a credentials failure, show
   git's error and wait.

Only public repositories work for now: create a public one, whatever else the user asks.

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
   early when nothing it needs is missing: an agent's first build takes about 7 minutes.
3. **Wire each call** the way the plan says:

   | Call | How |
   | --- | --- |
   | Integration → integration | `choreo intg integration link create` on the caller's empty-default configurable, then deploy the caller |
   | Agent → MCP integration | Wait for the MCP proxy to be `Deployed`, `choreo am agent mcp create --name <NAME>`, deploy the agent |
   | Integration → agent | Create the agent first; its URL (`endpoints` on `choreo am agent deployment show`) becomes the caller's configurable default in source (commit, push, then create the caller); its key as below |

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

- **It has this path's `AGENTS.md`:** resume from it.
- **It has none:** read each subfolder (`Ballerina.toml` → integration; `requirements.txt` and a chat server →
  agent), infer the calls, send the plan message, and commit an `AGENTS.md`. Code that breaks
  `references/source-contract.md` gets its changes named in the plan.
- **It is private, or changes are needed and you can't push:** say so and stop before you create anything.

## Change a deployed app

Edit, commit, push, then `build run` and deploy only the components that changed.

## When a step fails

Show the user the platform's reason: a failed `deploy --wait` refusal ends with it, `choreo intg integration
deployment show` carries it as `reason`, and a failed build has its logs. When the reason points at the code, fix it,
push, and follow the refusal's recovery (a rebuild, then the deploy). Offer one retry; the user decides.

## Report

- The repository URL, each component's `consoleUrl` (or `tryOutUrl`), the integrations' endpoint URLs (`choreo intg
  integration endpoint list <integration> --env <environment>`), and the agent's chat endpoint.
- With an agent: ask it one question from the requirement with `choreo am agent chat`, show the reply, then give the
  user the chat command from `next`.
- Without an agent: give the user a `curl` for one endpoint, with `$API_KEY` in place of the key.

## Interruptions

Interrupt the user only for these:

1. Browser sign-in (`choreo login`, or `choreo login --device`).
2. No repository route: install `gh`, or paste a repository URL.
3. The plan go-ahead, with every question about the requirement bundled in.
4. Which LLM provider, when several are usable.
5. The LLM key pair, when none is usable.
6. Which gateway, when there are several egress gateways.
7. One export pair per other secret.
8. A taken name (component or repository).
9. Confirming a delete.
10. A failed step: the reason, and one retry offered.
11. A conflict: two components from one path, a binding to another proxy, a link to another endpoint.
12. Existing code blocked: a private repository, or changes needed without push access.

You choose the language, framework, structure and API shape yourself, within `references/source-contract.md`.
