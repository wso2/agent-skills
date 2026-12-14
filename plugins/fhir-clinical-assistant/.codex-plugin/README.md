# FHIR Clinical Assistant Plugin (Local WSO2 FHIR MCP)

Connect local AI agents (CLI and installed desktop clients such as Claude Code, Codex CLI/Desktop, and VS Code) to any **HL7 FHIR R4** server using [wso2/fhir-mcp-server](https://github.com/wso2/fhir-mcp-server).

> **Note:** This plugin is designed for **CLI and installed desktop agents only**. Browser-based agents (such as ChatGPT Web or Claude Web) cannot clone repositories, install local dependencies, run lifecycle hooks, or start a local MCP server / loopback OAuth callback on your machine.

---

## How It Works

1. **Deterministic Preflight & Enforcement (`hooks/hooks.json` + `scripts/preflight_check.py`):**
   * On **SessionStart** (in hook-capable clients like Claude Code), `scripts/preflight_check.py` inspects installation, `.env` configuration, persisted token validity, and MCP server reachability, injecting only the missing steps into agent context.
   * On **PreToolUse** (before any `fhir` MCP tool call), `scripts/preflight_check.py --enforce` deterministically blocks execution (exit code `2`) if setup, auth, or the local MCP server is not ready.
2. **Install Prerequisites & Clone:** Checks for and installs missing dependencies (`git`, `uv`, `Python 3.8+`), clones `https://github.com/wso2/fhir-mcp-server` into `~/.fhir-mcp-server`, and installs its Python dependencies.
3. **Prompt Dynamically for Missing Config Only:** Reads `~/.fhir-mcp-server/.env` and prompts only for missing values (`FHIR_SERVER_BASE_URL`, OAuth client settings or public no-auth mode, optional host/port).
4. **Browser-Based OAuth 2.0 + PKCE & Persistent Token Cache (`scripts/fhir_auth.py`):**
   * Reuses valid cached tokens from `~/.fhir-mcp-server/.token_cache.json` across prompts and sessions.
   * Silently refreshes expired tokens when a `refresh_token` is present.
   * Launches a browser-based SMART-on-FHIR OAuth 2.0 + PKCE (`S256`) login flow with a local loopback callback when no valid/refreshable token exists, persisting the resulting tokens securely (`0600`) and syncing `.env` for local restart persistence.
5. **Spin Up & Query:** Keeps `uv run fhir-mcp-server --transport streamable-http` running persistently on `http://localhost:8000/mcp` and queries FHIR R4 resources with FHIRPath filtering and structured clinical formatting.

---

## Repository Structure

```text
fhir-clinical-assistant/
├── .claude-plugin/
│   ├── plugin.json                        # Claude plugin metadata
│   └── README.md                          # Plugin documentation
├── .codex-plugin/
│   ├── plugin.json                        # Codex plugin metadata & UI config
│   └── README.md                          # Plugin documentation
├── .mcp.json                              # Local MCP endpoint (http://localhost:8000/mcp)
├── hooks/
│   └── hooks.json                         # SessionStart & PreToolUse enforcement hooks
├── scripts/
│   ├── preflight_check.py                 # Deterministic setup/config/auth/server check
│   └── fhir_auth.py                       # Browser OAuth 2.0 + PKCE & persistent token cache
└── skills/
    └── fhir-clinical-assistant/
        └── SKILL.md                       # Agent instructions (setup, OAuth & clinical workflow)
```
