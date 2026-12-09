# What Choreo Cloud needs from the code

Read this before you write a component. Each rule says why: the platform builds and runs the code, and a broken rule
shows as a failed build or release, often with no reason in the output. Everything else is your choice.

## Every component

- **One subdirectory, self-contained.** Each build sees only its own path. Copy shared code into each component.
- **Runs as an unprivileged user on a read-only filesystem.** Write only to `/tmp`; point caches and `HOME` there.
- **Configuration from the platform.** URLs and secrets arrive as configurables or environment variables, set by
  `choreo`. Keep them out of committed files.

## Integrations: Ballerina

Every API, MCP server or other non-agent component is a Ballerina integration, `--runtime wso2-integrator`. This
runtime builds from a subdirectory and derives the endpoints from the code; `dockerfile` builds only a root
`Dockerfile` and `wso2-integrator-mi` has no build on Choreo Cloud.

- **`Ballerina.toml`** in the component's directory, with `[package]` `org`, `name`, `version` and `distribution =
  "2201.14.1"` (2201.14.0 or later: endpoint export and tracing start there). One standalone package per directory,
  no `[workspace]`.
- **A service on a listener**, its port from `configurable int port = <n>;`.
- **An MCP integration** (`--type mcp-server`) serves Streamable HTTP at `/mcp` with `ballerina/mcp`. Agent
  Management publishes it as an MCP proxy on deploy.
- **A downstream URL** is `configurable string <name>Url = "";`, linked by `choreo intg integration link create` for
  another integration. An agent's URL is the configurable's default in source. A linked URL ends in `/`; join paths
  so either form works.
- **Calling an agent:** `POST <url>/chat` with `{message, session_id}`, the agent's key in an `X-API-Key` header,
  read from a secret configurable.
- **A secret** is a `configurable string` with no default, set by `choreo intg integration configurable update
  --secret-variable` after the first deploy.
- Run `bal build` before the push only when `bal` is installed.

## Agents: Python

- **`requirements.txt`** in the agent's directory; the build is a buildpack. Create the agent with `--language
  python`, a `--language-version` from 3.10 to 3.13, and `--run-command` (for example `python main.py`).
- **Chat interface:** listen on `0.0.0.0:8000`, serve `POST /chat` with JSON `{message, session_id}` and answer
  `{response}`. Accept a missing `session_id`.
- **Start without bindings.** The first deploy has no LLM or MCP binding yet: answer 503 until the variables arrive,
  and keep running.
- **LLM binding `<NAME>`** injects `<NAME>_URL`, `<NAME>_API_KEY` and `<NAME>_PROVIDER` (`anthropic`, `openai`,
  `gemini`, `mistralai`). Call `<NAME>_URL` with that provider's SDK, and send the key in an `API-Key` header as well
  as the SDK's own.
- **MCP binding `<NAME>`** injects `<NAME>_URL` and `<NAME>_API_KEY`. Connect with Streamable HTTP and an `X-API-Key`
  header.
- **Integrations only through MCP.** Every MCP integration the agent uses is an MCP binding on the agent, and the
  agent calls it at `<NAME>_URL`, the integration's MCP proxy, even when the integration also has a public endpoint.
  An agent has no route to the project's internal addresses.
- **Pin `wrapt==1.17.3`** when a dependency pulls wrapt 2: the platform's tracing can't use it.
