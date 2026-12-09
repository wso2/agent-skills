# Adapt an existing agent for Choreo Cloud

The agent already runs on the user's machine. Change only what Choreo Cloud needs, so the diff stays small and
the user can read it in one sitting. `references/source-contract.md` holds the rules; this file turns them into
changes to code that exists. Read both before you edit.

## The interface question

Ask it when the agent's chat route is anything other than `POST /chat` with `{message, session_id}` answering
`{response}`. Fill in the agent's own route and fields:

> Your agent serves `POST /ask` (`{question, conversation_id}` → `{answer}`). Choreo's console chat (Try It)
> needs `POST /chat` (`{message, session_id}` → `{response}`). Which do you want?
> 1. **Add `/chat` next to `/ask`** (recommended): the console chat works, and your web chat keeps working
>    unchanged.
> 2. **Rename `/ask` to `/chat`**: one route; I update `web/` to match.
> 3. **Keep `/ask` only**: I commit an OpenAPI spec and deploy it as a custom interface (`--interface custom
>    --openapi-path`). The console then shows a form to call the API instead of a chat.

Name the real local caller in choice 2 (`web/` above). Choice 3 creates the agent with `--interface custom
--port 8000 --openapi-path <file>`, the file inside `--path`; the others with `--interface chat`.

## Binding names

Name each binding after the variables the code already reads. Code that reads `ANTHROPIC_API_KEY` gets an LLM
binding named `ANTHROPIC`; code that reads `MCP_URL` gets an MCP binding named `MCP`. The platform then injects
the variables the code expects, and the diff adds only the ones it lacks (`ANTHROPIC_URL`, `MCP_API_KEY`). Pick a
new name only when the code reads no variable for that connection.

## The checklist

Go through every item. Each one either changes the code or is already met; make a change only when the code
needs it.

1. **Route** per the interface choice. A new `/chat` calls the same handler as the old route, with `session_id`
   optional and an unknown `context` field accepted.
2. **Listen on `0.0.0.0`**, port from `PORT` defaulting to 8000, started by `python main.py` (`uvicorn.run(...)`
   under `if __name__ == "__main__"`). When the port changes, update its local callers (a web chat's agent URL,
   the README's run commands).
3. **Variables** per the binding names above.
4. **LLM through the gateway.** When `<LLM>_URL` is set, pass it as the SDK's base URL and send the key in an
   `API-Key` header as well as the SDK's own. The Anthropic SDK adds `/v1/messages` itself, so strip a trailing
   `/v1` from the URL; the OpenAI SDK keeps it. When `<LLM>_URL` is unset, the code calls the provider directly,
   as it does today.
5. **MCP key.** When `<MCP>_API_KEY` is set, send it as an `X-API-Key` header on the Streamable HTTP connection.
6. **Start without bindings.** The first deploy has no bindings, so nothing may stop the server from starting:
   read the binding variables at request time, not at import, and connect to MCP on first use instead of in a
   startup hook. Until the variables are present, or while MCP is unreachable, answer 503 and keep running.
7. **`wrapt==1.17.3`** in `requirements.txt` when a dependency pulls wrapt 2 (`strands-agents` does).
8. **Tracing:** `os.environ.setdefault("OTEL_SEMCONV_STABILITY_OPT_IN", "gen_ai_latest_experimental")` at the top
   of `main.py`, before any agent framework import.
9. **The local run still works** with the same commands and no new required variable: every new variable is
   optional, and a committed example env file lists the new ones commented out.

Done when every item is changed or already met, the README's local run commands still start the app, and the diff
touches only these items.
