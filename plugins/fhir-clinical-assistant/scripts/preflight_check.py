#!/usr/bin/env python3
"""
Deterministic preflight check for the FHIR Clinical Assistant plugin.

Checks:
  1. Local installation of wso2/fhir-mcp-server (~/.fhir-mcp-server by default)
  2. Required .env configuration (FHIR_SERVER_BASE_URL + auth settings)
  3. Auth readiness (public mode, active/refreshable cached token, or OAuth config)
  4. Running local MCP server (TCP/HTTP reachability on configured host:port)

Modes:
  default (SessionStart): Prints a concise status & mandatory instructions for
                          any missing items; always exits 0 so the session opens.
  --enforce (PreToolUse): Exits with code 2 (blocking tool execution) if setup,
                          configuration, auth, or server startup is incomplete.
"""

from __future__ import annotations

import argparse
import json
import os
import socket
import sys
import time
from pathlib import Path
from typing import Dict, List


DEFAULT_INSTALL_DIR = Path(
    os.environ.get("FHIR_MCP_INSTALL_DIR", str(Path.home() / ".fhir-mcp-server"))
).expanduser()


def parse_env_file(env_path: Path) -> Dict[str, str]:
    values: Dict[str, str] = {}
    if not env_path.is_file():
        return values
    for raw_line in env_path.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        values[key] = val
    return values


def is_port_open(host: str, port: int, timeout: float = 1.0) -> bool:
    check_host = "127.0.0.1" if host in ("0.0.0.0", "localhost", "") else host
    try:
        with socket.create_connection((check_host, port), timeout=timeout):
            return True
    except OSError:
        return False


def check_token_cache(cache_path: Path) -> str:
    """Return 'valid', 'refreshable', 'expired', or 'missing'."""
    if not cache_path.is_file():
        return "missing"
    try:
        data = json.loads(cache_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return "missing"

    access_token = data.get("access_token")
    refresh_token = data.get("refresh_token")
    expires_at = float(data.get("expires_at") or 0)
    now = time.time()

    if access_token and (expires_at == 0 or expires_at > now + 60):
        return "valid"
    if refresh_token:
        return "refreshable"
    return "expired"


def run_checks(install_dir: Path) -> Dict[str, object]:
    env_path = install_dir / ".env"
    cache_path = install_dir / ".token_cache.json"

    installed = install_dir.is_dir() and (
        (install_dir / "pyproject.toml").is_file()
        or (install_dir / "requirements.txt").is_file()
    )
    env_vars = parse_env_file(env_path)
    base_url = env_vars.get("FHIR_SERVER_BASE_URL", "")
    disable_auth = env_vars.get("FHIR_SERVER_DISABLE_AUTHORIZATION", "").lower() == "true"
    client_id = env_vars.get("FHIR_SERVER_CLIENT_ID", "")
    direct_token = env_vars.get("FHIR_SERVER_ACCESS_TOKEN", "")
    host = env_vars.get("FHIR_MCP_HOST", "localhost") or "localhost"
    try:
        port = int(env_vars.get("FHIR_MCP_PORT", "8000") or "8000")
    except ValueError:
        port = 8000

    token_status = check_token_cache(cache_path)
    server_running = is_port_open(host, port)

    missing: List[str] = []
    if not installed:
        missing.append(
            f"wso2/fhir-mcp-server is not installed at {install_dir} "
            "(clone https://github.com/wso2/fhir-mcp-server and install git/uv/Python dependencies)."
        )
    if not base_url:
        missing.append("FHIR_SERVER_BASE_URL is not configured in .env.")

    if not disable_auth:
        if not client_id and not direct_token:
            missing.append(
                "Authentication is not configured in .env "
                "(set FHIR_SERVER_CLIENT_ID / FHIR_SERVER_SCOPES for browser OAuth, "
                "or FHIR_SERVER_DISABLE_AUTHORIZATION=True for an open FHIR server)."
            )
        elif token_status in ("missing", "expired") and not direct_token:
            missing.append(
                "No valid persisted OAuth token found in .token_cache.json "
                "(run scripts/fhir_auth.py or complete browser OAuth login via the MCP server)."
            )
        elif token_status == "refreshable" and not direct_token:
            missing.append(
                "Cached OAuth token is expired but refreshable "
                "(run scripts/fhir_auth.py --ensure-token to refresh silently without browser login)."
            )

    if not server_running:
        missing.append(
            f"Local FHIR MCP server is not listening on http://{host}:{port}/mcp "
            "(start it with: uv run fhir-mcp-server --transport streamable-http)."
        )

    return {
        "install_dir": str(install_dir),
        "installed": installed,
        "base_url_configured": bool(base_url),
        "disable_auth": disable_auth,
        "token_status": token_status,
        "server_running": server_running,
        "endpoint": f"http://{host}:{port}/mcp",
        "missing": missing,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="FHIR Clinical Assistant preflight check")
    parser.add_argument(
        "--install-dir",
        type=Path,
        default=DEFAULT_INSTALL_DIR,
        help="Path to local wso2/fhir-mcp-server installation",
    )
    parser.add_argument(
        "--enforce",
        action="store_true",
        help="Exit with code 2 (blocking PreToolUse) if any prerequisite is missing",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="Output machine-readable JSON status",
    )
    args = parser.parse_args()

    result = run_checks(args.install_dir)
    missing: List[str] = result["missing"]  # type: ignore[assignment]

    if args.json:
        print(json.dumps(result, indent=2))
        return 2 if (args.enforce and missing) else 0

    if not missing:
        if not args.enforce:
            print(
                f"[fhir-clinical-assistant] Ready: local FHIR MCP server is running at "
                f"{result['endpoint']} (auth token status: {result['token_status']})."
            )
        return 0

    header = (
        "[fhir-clinical-assistant] MANDATORY SETUP/AUTH REQUIRED BEFORE FHIR QUERIES:\n"
        "You MUST follow the fhir-clinical-assistant SKILL.md workflow and resolve ONLY the missing items below:"
    )
    lines = [header] + [f"  - {item}" for item in missing]
    message = "\n".join(lines)

    if args.enforce:
        print(message, file=sys.stderr)
        return 2

    print(message)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
