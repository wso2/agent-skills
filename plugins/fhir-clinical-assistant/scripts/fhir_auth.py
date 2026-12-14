#!/usr/bin/env python3
"""
Browser-based SMART-on-FHIR / OAuth 2.0 + PKCE helper with persistent token caching.

Features:
  - Discovers OAuth endpoints via /.well-known/smart-configuration or /metadata
  - Persists access_token, refresh_token, and expires_at in ~/.fhir-mcp-server/.token_cache.json
  - Reuses valid cached tokens across prompts and sessions without re-authenticating
  - Silently refreshes expired tokens when a refresh_token is available
  - Falls back to launching a browser-based Authorization Code + PKCE (S256) flow
    using a local loopback callback server
  - Optional --sync-env flag writes the active token to FHIR_SERVER_ACCESS_TOKEN in .env
    for local stdio / restart-persistent setups without printing secrets to stdout
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import http.server
import json
import os
import secrets
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from pathlib import Path
from typing import Any, Dict, Optional, Tuple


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
        values[key.strip()] = val.strip().strip('"').strip("'")
    return values


def update_env_var(env_path: Path, key: str, value: str) -> None:
    lines = (
        env_path.read_text(encoding="utf-8", errors="ignore").splitlines()
        if env_path.is_file()
        else []
    )
    updated = False
    new_lines = []
    for line in lines:
        stripped = line.strip()
        if stripped.startswith(f"{key}=") or stripped.startswith(f"# {key}="):
            new_lines.append(f'{key}="{value}"')
            updated = True
        else:
            new_lines.append(line)
    if not updated:
        new_lines.append(f'{key}="{value}"')
    env_path.write_text("\n".join(new_lines) + "\n", encoding="utf-8")
    restrict_permissions(env_path)


def restrict_permissions(path: Path) -> None:
    if os.name != "nt":
        try:
            os.chmod(path, 0o600)
        except OSError:
            pass


def http_get_json(url: str, timeout: int = 15) -> Dict[str, Any]:
    req = urllib.request.Request(
        url,
        headers={"Accept": "application/json, application/fhir+json"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def http_post_form(url: str, data: Dict[str, str], timeout: int = 20) -> Dict[str, Any]:
    encoded = urllib.parse.urlencode(data).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=encoded,
        headers={
            "Content-Type": "application/x-www-form-urlencoded",
            "Accept": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="ignore")
        raise RuntimeError(f"Token endpoint returned HTTP {exc.code}: {body}") from exc


def discover_oauth_endpoints(fhir_base_url: str) -> Tuple[str, str]:
    base = fhir_base_url.rstrip("/")

    # 1. SMART-on-FHIR well-known configuration
    try:
        smart_cfg = http_get_json(f"{base}/.well-known/smart-configuration")
        auth_ep = smart_cfg.get("authorization_endpoint")
        token_ep = smart_cfg.get("token_endpoint")
        if auth_ep and token_ep:
            return auth_ep, token_ep
    except Exception:
        pass

    # 2. Fallback: FHIR CapabilityStatement (/metadata)
    try:
        metadata = http_get_json(f"{base}/metadata")
        for rest in metadata.get("rest", []):
            security = rest.get("security", {})
            for ext in security.get("extension", []):
                if "oauth-uris" in ext.get("url", ""):
                    sub = {e.get("url"): e.get("valueUri") for e in ext.get("extension", [])}
                    if sub.get("authorize") and sub.get("token"):
                        return sub["authorize"], sub["token"]
    except Exception:
        pass

    raise RuntimeError(
        f"Could not discover SMART-on-FHIR OAuth endpoints from {base}/.well-known/smart-configuration "
        f"or {base}/metadata."
    )


def load_cache(cache_path: Path) -> Optional[Dict[str, Any]]:
    if not cache_path.is_file():
        return None
    try:
        return json.loads(cache_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def save_cache(cache_path: Path, token_data: Dict[str, Any]) -> None:
    cache_path.parent.mkdir(parents=True, exist_ok=True)
    cache_path.write_text(json.dumps(token_data, indent=2), encoding="utf-8")
    restrict_permissions(cache_path)


def generate_pkce() -> Tuple[str, str]:
    verifier = secrets.token_urlsafe(64)
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")
    return verifier, challenge


def refresh_access_token(
    token_endpoint: str,
    refresh_token: str,
    client_id: str,
    client_secret: str,
    scopes: str,
) -> Dict[str, Any]:
    payload: Dict[str, str] = {
        "grant_type": "refresh_token",
        "refresh_token": refresh_token,
        "client_id": client_id,
    }
    if client_secret:
        payload["client_secret"] = client_secret
    if scopes:
        payload["scope"] = scopes
    return http_post_form(token_endpoint, payload)


def run_browser_oauth_flow(
    auth_endpoint: str,
    token_endpoint: str,
    fhir_base_url: str,
    client_id: str,
    client_secret: str,
    scopes: str,
    callback_host: str,
    callback_port: int,
    callback_path: str,
    timeout_seconds: int = 300,
) -> Dict[str, Any]:
    code_verifier, code_challenge = generate_pkce()
    state = secrets.token_urlsafe(24)
    redirect_uri = f"http://{callback_host}:{callback_port}{callback_path}"

    result: Dict[str, Optional[str]] = {"code": None, "state": None, "error": None}
    done = threading.Event()

    class CallbackHandler(http.server.BaseHTTPRequestHandler):
        def do_GET(self) -> None:  # noqa: N802
            parsed = urllib.parse.urlparse(self.path)
            if parsed.path != callback_path:
                self.send_response(404)
                self.end_headers()
                return
            params = urllib.parse.parse_qs(parsed.query)
            result["code"] = (params.get("code") or [None])[0]
            result["state"] = (params.get("state") or [None])[0]
            result["error"] = (params.get("error") or [None])[0]

            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.end_headers()
            if result["error"]:
                body = "<h2>FHIR Authentication Failed</h2><p>You may close this tab and return to your agent.</p>"
            else:
                body = "<h2>FHIR Authentication Complete</h2><p>Token saved locally. You may close this tab and return to your agent.</p>"
            self.wfile.write(body.encode("utf-8"))
            done.set()

        def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
            return

    server = http.server.HTTPServer((callback_host, callback_port), CallbackHandler)
    server_thread = threading.Thread(target=server.serve_forever, daemon=True)
    server_thread.start()

    auth_params = {
        "response_type": "code",
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "scope": scopes,
        "state": state,
        "aud": fhir_base_url,
        "code_challenge": code_challenge,
        "code_challenge_method": "S256",
    }
    auth_url = f"{auth_endpoint}?{urllib.parse.urlencode(auth_params)}"

    print("Opening your browser to complete FHIR OAuth 2.0 login...")
    print(f"If the browser did not open automatically, visit:\n{auth_url}", flush=True)
    webbrowser.open(auth_url)

    try:
        if not done.wait(timeout=timeout_seconds):
            raise RuntimeError(f"Timed out after {timeout_seconds}s waiting for browser OAuth callback.")
    finally:
        server.shutdown()
        server.server_close()

    if result["error"]:
        raise RuntimeError(f"OAuth provider returned error: {result['error']}")
    if not result["code"]:
        raise RuntimeError("OAuth callback did not include an authorization code.")
    if result["state"] != state:
        raise RuntimeError("OAuth state mismatch; aborting for security.")

    token_payload: Dict[str, str] = {
        "grant_type": "authorization_code",
        "code": result["code"],
        "redirect_uri": redirect_uri,
        "client_id": client_id,
        "code_verifier": code_verifier,
    }
    if client_secret:
        token_payload["client_secret"] = client_secret

    return http_post_form(token_endpoint, token_payload)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Browser-based SMART-on-FHIR OAuth 2.0 + PKCE helper with persistent token cache"
    )
    parser.add_argument(
        "--install-dir",
        type=Path,
        default=DEFAULT_INSTALL_DIR,
        help="Path to local wso2/fhir-mcp-server directory",
    )
    parser.add_argument(
        "--ensure-token",
        action="store_true",
        help="Reuse valid cached token, silently refresh if expired, or start browser OAuth flow",
    )
    parser.add_argument(
        "--force-login",
        action="store_true",
        help="Ignore cached token and start a fresh browser OAuth flow",
    )
    parser.add_argument(
        "--status",
        action="store_true",
        help="Check cached token status without opening a browser",
    )
    parser.add_argument(
        "--sync-env",
        action="store_true",
        help="Persist active access_token to FHIR_SERVER_ACCESS_TOKEN in .env for local reuse across restarts",
    )
    parser.add_argument("--callback-host", default="127.0.0.1", help="Loopback callback host")
    parser.add_argument("--callback-port", type=int, default=8765, help="Loopback callback port")
    parser.add_argument("--callback-path", default="/callback", help="Loopback callback path")
    args = parser.parse_args()

    env_path = args.install_dir / ".env"
    cache_path = args.install_dir / ".token_cache.json"
    env_vars = parse_env_file(env_path)

    if env_vars.get("FHIR_SERVER_DISABLE_AUTHORIZATION", "").lower() == "true":
        print("Authorization is disabled (FHIR_SERVER_DISABLE_AUTHORIZATION=True). No OAuth token required.")
        return 0

    fhir_base_url = env_vars.get("FHIR_SERVER_BASE_URL", "")
    client_id = env_vars.get("FHIR_SERVER_CLIENT_ID", "")
    client_secret = env_vars.get("FHIR_SERVER_CLIENT_SECRET", "")
    scopes = env_vars.get("FHIR_SERVER_SCOPES", "fhirUser openid")

    cached = load_cache(cache_path)
    now = time.time()

    if args.status:
        if not cached or not cached.get("access_token"):
            print("STATUS: missing")
            return 1
        expires_at = float(cached.get("expires_at") or 0)
        if expires_at == 0 or expires_at > now + 60:
            remaining = int(expires_at - now) if expires_at else -1
            print(f"STATUS: valid (expires_in={remaining}s)")
            return 0
        if cached.get("refresh_token"):
            print("STATUS: refreshable")
            return 0
        print("STATUS: expired")
        return 1

    # 1. Reuse valid cached token unless --force-login
    if not args.force_login and cached and cached.get("access_token"):
        expires_at = float(cached.get("expires_at") or 0)
        if expires_at == 0 or expires_at > now + 60:
            if args.sync_env:
                update_env_var(env_path, "FHIR_SERVER_ACCESS_TOKEN", cached["access_token"])
            print(f"Using valid cached FHIR OAuth token from {cache_path}.")
            return 0

        # 2. Try silent refresh if refresh_token exists
        if cached.get("refresh_token") and cached.get("token_endpoint") and client_id:
            try:
                refreshed = refresh_access_token(
                    token_endpoint=cached["token_endpoint"],
                    refresh_token=cached["refresh_token"],
                    client_id=client_id,
                    client_secret=client_secret,
                    scopes=scopes,
                )
                expires_in = int(refreshed.get("expires_in") or 3600)
                new_cache = {
                    "fhir_server_base_url": fhir_base_url,
                    "token_endpoint": cached["token_endpoint"],
                    "access_token": refreshed["access_token"],
                    "refresh_token": refreshed.get("refresh_token") or cached["refresh_token"],
                    "token_type": refreshed.get("token_type", "Bearer"),
                    "scope": refreshed.get("scope", scopes),
                    "expires_at": int(time.time()) + expires_in,
                    "updated_at": int(time.time()),
                }
                save_cache(cache_path, new_cache)
                if args.sync_env:
                    update_env_var(env_path, "FHIR_SERVER_ACCESS_TOKEN", new_cache["access_token"])
                print(f"Silently refreshed and persisted FHIR OAuth token to {cache_path}.")
                return 0
            except Exception as exc:
                print(f"Silent token refresh failed ({exc}); falling back to browser login...")

    if not fhir_base_url or not client_id:
        print(
            "ERROR: FHIR_SERVER_BASE_URL and FHIR_SERVER_CLIENT_ID must be configured in .env "
            "before starting browser OAuth login.",
            file=sys.stderr,
        )
        return 1

    # 3. Launch browser-based OAuth 2.0 + PKCE flow
    auth_endpoint, token_endpoint = discover_oauth_endpoints(fhir_base_url)
    token_resp = run_browser_oauth_flow(
        auth_endpoint=auth_endpoint,
        token_endpoint=token_endpoint,
        fhir_base_url=fhir_base_url,
        client_id=client_id,
        client_secret=client_secret,
        scopes=scopes,
        callback_host=args.callback_host,
        callback_port=args.callback_port,
        callback_path=args.callback_path,
    )

    expires_in = int(token_resp.get("expires_in") or 3600)
    new_cache = {
        "fhir_server_base_url": fhir_base_url,
        "token_endpoint": token_endpoint,
        "access_token": token_resp["access_token"],
        "refresh_token": token_resp.get("refresh_token"),
        "token_type": token_resp.get("token_type", "Bearer"),
        "scope": token_resp.get("scope", scopes),
        "expires_at": int(time.time()) + expires_in,
        "updated_at": int(time.time()),
    }
    save_cache(cache_path, new_cache)
    if args.sync_env:
        update_env_var(env_path, "FHIR_SERVER_ACCESS_TOKEN", new_cache["access_token"])

    print(
        f"Browser OAuth login succeeded. Token persisted to {cache_path} "
        f"(expires in ~{expires_in}s, refresh_token={'yes' if new_cache['refresh_token'] else 'no'})."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
