"""AudaCity control plane. Loopback only. No live game adapter or route changes."""

import argparse
import json
import os
import re
import secrets
import stat
import time
from contextlib import closing, contextmanager
from http.server import BaseHTTPRequestHandler
from socketserver import TCPServer

from host import LOOPBACK, WORKSPACE, validate_profile, check_parent
from services.coordinator import Coordinator, Refused, label, require

UI = WORKSPACE / "apps" / "host-desktop" / "dist"
TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript",
    ".css": "text/css",
    ".woff2": "font/woff2",
    ".png": "image/png",
}


def database(profile, *, journal=False):
    # A dedicated namespace, separate even from isolated Seat fixtures.
    validate_profile(profile)
    base = WORKSPACE / ".platform-dev"
    if not check_parent(base):
        base.mkdir(mode=0o700)
    root = base / (("agent-" if journal else "control-") + profile)
    marker = root / "format"
    db = root / ("leases.sqlite3" if journal else "control.sqlite3")
    signature = b"AudaCity-Agent-1" if journal else b"AudaCity-Control-1"
    if not check_parent(root):
        root.mkdir(mode=0o700)
        with marker.open("xb") as out:
            out.write(signature)
        db.touch(exist_ok=False)
    for path in root.iterdir():
        info = path.lstat()
        require(
            path.name in {"format", db.name, db.name + "-journal"}
            and stat.S_ISREG(info.st_mode)
            and info.st_nlink == 1
            and not getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT,
            "Unexpected control state",
        )
    require(marker.read_bytes() == signature and db.is_file(), "Profile incomplete")
    return db


@contextmanager
def exclusive(path):
    """One control process per persistent profile. Never reset a running fleet."""
    if path == ":memory:":
        yield
        return
    with (path.parent / "format").open("r+b") as lock:
        if os.name == "nt":
            import msvcrt

            lock.seek(32)
            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl

            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield


class Access:
    def __init__(self, core):
        self.core = core
        self.tokens = {}
        self.launch = self.issue("boot")
        self.pair = None
        self.agents = {}
        self.claims = {}
        self.tickets = {}
        self.loads = {}
        self.failures = []
        self.director = None
        if core.demo:
            from services.director import Director
            self.director = Director()

    def issue(self, role):
        token = secrets.token_urlsafe(32)
        self.tokens[token] = (role, time.monotonic() + 8 * 3600)
        return token

    def route(self, token, resource, method, data):
        now = time.monotonic()
        self.tokens = {k: v for k, v in self.tokens.items() if v[1] > now}
        role = self.tokens.get(token, (None, 0))[0]
        core = self.core
        if self.director and method == "GET" and resource in ("storyboard", "transport"):
            if resource == "storyboard":
                return {"frames": self.director.frames}
            return self.director.state()
        if resource in ("handoff", "admit") and method == "POST":
            self.tickets = {k: v for k, v in self.tickets.items() if v[0] > now and v[1] in self.tokens}
            if resource == "handoff":
                require(role and role not in ("owner", "mobile", "boot"), "Player sign-in required")
                core.command(actor=role)
                s = core.read()[1]
                run = next((r for r in s["sessions"] if r["player"] == role), None)
                require(run and run["state"] == "Playing" and run["id"] == data["run"]
                        and run["generation"] == data["generation"] and run["host"] in self.agents,
                        "No ready agent assignment")
                ticket = secrets.token_urlsafe(32)
                self.tickets = {k: v for k, v in self.tickets.items() if v[1] != token}
                self.tickets[ticket] = (now + 20, token, s["id"], run["host"], run["id"],
                                        run["generation"], run["game"], run.get("connection", 0),
                                        self.agents[run["host"]])
                return {"ticket": ticket, "validFor": 20}
            claim = self.tickets.get(data["ticket"])
            require(claim and claim[8] == token and self.agents.get(claim[3]) == token,
                    "Unknown handoff")
            del self.tickets[data["ticket"]]
            player = self.tokens[claim[1]][0]
            core.command(actor=player)
            s = core.read()[1]
            run = next((r for r in s["sessions"] if r["player"] == player), None)
            require(run and run["state"] == "Playing" and claim[2:8] == (
                s["id"], run["host"], run["id"], run["generation"], run["game"], run.get("connection", 0)
            ), "Assignment changed")
            return {"run": run["id"], "generation": run["generation"], "game": run["game"]}
        if resource == "agent-code" and method == "POST":
            require(role in ("owner", "boot") and (role != "boot" or core.demo))
            h = next((h for h in core.read()[1]["hosts"] if h["id"] == data["id"]), None)
            require(
                h and h["mode"] in ("Maintenance", "Offline", "Needs review"),
                "Put this host in maintenance first",
            )
            require(h.get("expires", 0) <= core.clock(), "Agent still connected")
            code = secrets.token_urlsafe(24)
            self.claims[h["id"]] = (code, now + 120)
            return {
                "code": code,
                "games": [
                    {"id": g["id"], "name": g["name"]}
                    for g in core.read()[1]["games"]
                    if h["id"] in g["hosts"] and not g["archived"]
                ],
            }
        if resource == "agent" and method == "POST":
            if data.get("code"):
                key = next(
                    (
                        key
                        for key, (code, end) in self.claims.items()
                        if end > now and secrets.compare_digest(code, label(data["code"]))
                    ),
                    None,
                )
                require(key, "Invalid agent code")
                output = core.agent(key, data)
                del self.claims[key]
                self.loads.pop(key, None)
                self.agents[key] = secrets.token_urlsafe(32)
                return dict(output, token=self.agents[key])
            key = next(
                (key for key, proof in self.agents.items() if secrets.compare_digest(proof, token)), None
            )
            require(key, "Agent not paired")
            load = data.get("load")
            if load is not None:
                require(type(load) is dict and set(load) == {"cpu", "memory"}
                        and all(type(v) is int and 0 <= v <= 100 for v in load.values()), "Invalid load")
            result = core.agent(key, data)
            if load is not None:
                samples = self.loads.setdefault(key, [])
                samples.append(dict(load, at=int(core.clock())))
                del samples[:-32]
            return result
        if resource == "login" and method == "POST":
            self.failures = [t for t in self.failures if t > now - 60]
            require(len(self.failures) < 8, "Too many attempts. Wait a minute.")
            self.failures.append(now)
            state = core.read()[1]
            require(state)
            if data.get("pass"):
                role = core.redeem(data)
            elif data.get("code"):
                require(
                    self.pair
                    and self.pair[1] > now
                    and secrets.compare_digest(label(data["code"]), self.pair[0]),
                    "Pairing code invalid",
                )
                self.pair = None
                role = "mobile"
            else:
                name = label(data["name"]).casefold()
                if state["owner"].casefold() == name and role == "boot":
                    role = "owner"
                else:
                    role = next(
                        (
                            p["id"]
                            for p in state["players"]
                            if not p["suspended"] and p["name"].casefold() == name
                        ),
                        None,
                    )
                    require(role, "Sign-in failed")
                core.verify(role, data["password"])
            self.failures.pop()
            return {"token": self.issue(role)}
        require(role, "Open the current control link")
        if role == "boot":
            _, s = core.read()
            if core.demo or not s:
                role = "owner"
            elif resource == "service" and method == "GET":
                return dict(locked=True)
            else:
                raise Refused("Sign in first")
        if resource == "transport" and method == "POST":
            require(role == "owner" and self.director)
            return self.director.state(data)
        if resource == "invite" and method == "POST":
            require(role in ("owner", "mobile"))
            return core.invite(data, data["rev"])
        if resource == "pair" and method == "POST":
            require(role == "owner" and core.read()[1])
            self.pair = (secrets.token_hex(5), now + 120)
            return {"code": self.pair[0]}
        if resource == "unpair" and method == "POST":
            require(role == "owner")
            self.tokens = {k: v for k, v in self.tokens.items() if v[0] != "mobile"}
            self.pair = None
            return {"ok": True}
        if resource == "logout" and method == "POST":
            self.tokens.pop(token, None)
            return {"ok": True}
        actor = "owner" if role == "mobile" else role
        if method == "GET":
            snapshot = core.command(actor=actor)
            if resource == "service":
                if actor == "owner" and snapshot["service"]:
                    for h in snapshot["service"]["hosts"]:
                        if h["id"] in self.loads:
                            h["samples"] = self.loads[h["id"]]
                snapshot["mobile"] = role == "mobile"
                return snapshot
            require(
                resource
                in ("players", "games", "hosts", "bookings", "sessions", "queue", "saves", "events")
            )
            require(snapshot["service"] and resource in snapshot["service"])
            return {resource: snapshot["service"][resource], "rev": snapshot["rev"]}
        require(
            resource == "commands" and (data["action"] not in ("create", "resetDemo") or role == "owner")
        )
        result = core.command(data["action"], data["payload"], data["rev"], actor)
        result["mobile"] = role == "mobile"
        if data["action"] in ("player", "suspend") and data["payload"].get("id"):
            player_id = data["payload"]["id"]
            self.tokens = {k: v for k, v in self.tokens.items() if v[0] != player_id}
        if data["action"] == "resetDemo":
            self.agents.clear()
            self.claims.clear()
            self.tickets.clear()
            self.loads.clear()
            self.pair = None
            self.tokens = {k: v for k, v in self.tokens.items() if v[0] == "boot"}
        if data["action"] == "create":
            result["token"] = self.issue("owner")
        return result


class Handler(BaseHTTPRequestHandler):
    timeout = 3

    def log_message(self, *args):
        pass

    def send(self, status, body, kind="application/json"):
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
        )
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        origin = "%s:%d" % self.server.server_address
        if (
            self.headers.get_all("Host") != [origin]
            or "Forwarded" in self.headers
            or "X-Forwarded-For" in self.headers
            or self.headers.get_all("Origin") not in (None, ["http://" + origin])
        ):
            return self.send(403, b"{}")
        if self.path.startswith("/api/v1/"):
            try:
                data = {}
                if self.command == "POST":
                    size = int(self.headers.get("Content-Length", 0))
                    require(0 < size <= 32768 and self.headers.get_content_type() == "application/json")
                    data = json.loads(self.rfile.read(size))
                    require(type(data) is dict)
                token = self.headers.get("Authorization", "").removeprefix("Bearer ")
                result = self.server.access.route(token, self.path[8:], self.command, data)
                return self.send(200, json.dumps(result).encode())
            except Refused as exc:
                return self.send(403, json.dumps({"error": str(exc)}).encode())
            except (TypeError, ValueError, KeyError, AttributeError, OverflowError, RecursionError):
                return self.send(400, b'{"error":"Invalid request"}')
        name = "index.html" if self.path in ("/", "/play", "/stage", "/portrait") else self.path[1:]
        if self.command == "GET" and name in self.server.assets:
            return self.send(200, *self.server.assets[name])
        self.send(404, b"{}")

    do_POST = do_GET


def is_asset(p):
    return (
        p.suffix in TYPES
        and re.fullmatch(
            r"index\.html|main\.(js|css)|(?:after-dark|covers)-[A-Z0-9]+\.png|(?:manrope|yellowtail)-[\w-]+\.woff2",
            p.name,
        )
        and p.is_file()
        and not p.is_symlink()
        and p.stat().st_nlink == 1
    )


def run(core):
    with TCPServer((LOOPBACK, 0), Handler) as server:
        check_parent(UI)
        server.assets = {
            p.name: (p.read_bytes(), TYPES[p.suffix])
            for p in UI.iterdir()
            if is_asset(p)
        }
        server.access = Access(core)
        print("http://%s:%d/#" % server.server_address + server.access.launch, flush=True)
        server.timeout = 1
        last = time.monotonic()
        while True:
            server.handle_request()
            if time.monotonic() - last >= 1:
                core.command()
                core.checkpoint()
                last = time.monotonic()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    options = parser.add_mutually_exclusive_group(required=True)
    options.add_argument("--workspace", help="Create or open a named local control workspace")
    options.add_argument("--showcase", action="store_true", help="Disposable simulated fleet")
    args = parser.parse_args()
    if not (UI / "main.js").is_file():
        parser.error("Build the desktop UI first. See README.md")
    try:
        path = ":memory:" if args.showcase else database(args.workspace)
        with exclusive(path):
            engine = Coordinator(path, args.showcase)
            with closing(engine.db):
                engine.recover()
                run(engine)
    except KeyboardInterrupt:
        pass
