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

Go through every item against the source-contract rule it names. Each one either changes the code or is already
met; make a change only when the code needs it.

1. **Add the console chat route**, per the interface choice. A new `/chat` calls the old route's handler.
2. **Listen where Choreo Cloud expects**: the code's defaults become host `0.0.0.0` and the chat interface's port,
   with `PORT` overriding it, so the agent needs no create-time variables. When the port changes, update its local
   callers (a web chat's agent URL, the README's run commands).
3. **Route LLM calls through the Choreo AI gateway when it's bound.** Use `<LLM>_URL` only when it is set; unset,
   the code calls the provider directly, as it does today. The Anthropic SDK adds `/v1/messages` itself, so strip a
   trailing `/v1` from the URL; the OpenAI SDK keeps it.
4. **Send the MCP proxy's key**, only when `<MCP>_API_KEY` is set.
5. **Start before the MCP server is bound.** Read the binding variables at request time and connect to MCP on first
   use, so a missing variable or an unreachable MCP server answers 503 and the server keeps running. Keep the
   app's structure: move the startup connect into one cached helper that the handler calls, and map its failure to
   503 in the handler's existing error path:

   ```python
   _tools = None

   def get_tools():
       global _tools
       if _tools is None:
           client = create_mcp_client(Config.from_env())  # raises while a variable is missing
           client.start()
           _tools = client.list_tools_sync()
       return _tools
   ```
6. **Keep tracing working:**
   - pin `wrapt==1.17.3` (`strands-agents` pulls wrapt 2);
   - `os.environ.setdefault("OTEL_SEMCONV_STABILITY_OPT_IN", "gen_ai_latest_experimental")` at the top of
     `main.py`, before any agent framework import.
7. **Keep the local run working** with the same commands: every new variable is optional.

Done when every item is changed or already met, the README's local run commands still start the app, and the diff
touches only these items: about 60 lines for a FastAPI agent with one MCP server. A diff far past that is a
rewrite; cut it back to the items.
