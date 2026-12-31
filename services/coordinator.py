"""Single-service coordinator. Only synthetic host adapters are enabled here."""

import hashlib
import json
import secrets
import sqlite3
import time
import uuid
from contextlib import contextmanager


class Refused(ValueError):
    pass


def require(ok, message="Request declined"):
    if not ok:
        raise Refused(message)


def uid():
    return uuid.uuid4().hex


def label(raw, limit=48):
    require(
        isinstance(raw, str) and 0 < len(raw.strip()) <= limit and raw.isprintable(),
        f"Enter a name of 1 to {limit} characters",
    )
    return raw.strip()


def number(raw, minimum=1, maximum=100000):
    require(
        type(raw) is int and minimum <= raw <= maximum,
        f"Enter a whole number from {minimum} to {maximum}",
    )
    return raw


def limits(d):
    height, fps = d.get("height", 2160), d.get("fps", 60)
    require(height in (720, 1080, 1440, 2160) and fps in (30, 45, 60), "Unsupported stream profile")
    return dict(height=height, fps=fps, mbps=number(d.get("mbps", 55), 5, 65))


def find(rows, key):
    item = next((v for v in rows if v["id"] == key), None)
    require(item, "Item unavailable. Refresh and retry.")
    return item


def secret(password, salt):
    require(isinstance(password, str) and 10 <= len(password) <= 128, "Use 10 to 128 characters")
    return hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 600000).hex()


def fresh(name, owner, **settings):
    return dict(
        id=uid(),
        name=label(name),
        owner=label(owner),
        online=True,
        budget=number(settings.get("budget", 80), 5, 10000),
        accent="Peach",
        **limits(settings),
        hosts=[],
        players=[],
        games=[],
        sessions=[],
        queue=[],
        bookings=[],
        saves=[],
        history=[],
        events=[],
        cancelled=[],
    )


def audit(s, now, message):
    s["sequence"] = s.get("sequence", 0) + 1
    s["events"].insert(0, dict(at=now, sequence=s["sequence"], message=message))
    del s["events"][200:]


def current(s, field, value):
    return next((r for r in s["sessions"] if r[field] == value), None)


def entitled(player, game):
    return not player["suspended"] and not game["archived"] and (
        player["id"] in game["players"] or bool(set(player.get("groups", [])) & set(game.get("groups", [])))
    )


def branding(s, d):
    for key, options in (("accent", ("Peach", "Mint", "Lavender")),
                         ("sky", ("Sunset", "Midnight", "Dawn", "Auto")),
                         ("logo", ("Signature", "Orbit", "Arcade"))):
        if key in d:
            require(d[key] in options)
            s[key] = d[key]
    if "welcome" in d:
        s["welcome"] = label(d["welcome"], 96) if d["welcome"] else ""


def ids(s, d, key):
    require(type(d[key]) is list)
    return list(dict.fromkeys(find(s[key], v)["id"] for v in d[key]))


def allowed(s, p, g, now):
    return (
        entitled(p, g)
        and (not p["expires"] or now < p["expires"])
        and (p["minutes"] is None or p["minutes"] > 0)
        and (
            not p["scheduled"]
            or any(
                b["player"] == p["id"] and b["start"] <= now < b["end"] and b["game"] in ("", g["id"])
                for b in s["bookings"]
            )
        )
    )


def progress(s, player, game):
    return next((v for v in s["saves"] if v["player"] == player and v["game"] == game), None)


def placement(s, p, g, h, now):
    """Single source of truth for scheduling and owner-visible explanations."""
    save = progress(s, p["id"], g["id"])
    if save and save["review"]:
        return None, "Save needs review"
    if h["id"] not in g["hosts"]:
        return None, "Game not installed"
    if save and h["id"] != save["host"]:
        return None, "Progress on another PC"
    if h["mode"] != "Available":
        return None, h["mode"]
    if h.get("expires") and h["expires"] <= now:
        return None, "Offline"
    if current(s, "host", h["id"]):
        return None, "In use"
    if h.get("agent") and g["id"] not in h["approved"]:
        return None, "Waiting for local approval"
    live = [b for b in s["bookings"] if b["start"] <= now < b["end"]]
    if any(b["player"] == p["id"] and (b["host"] != h["id"] or b["game"] != g["id"]) for b in live):
        return None, "Waiting for reserved PC"
    if any(b["host"] == h["id"] and b["player"] != p["id"] for b in live):
        return None, "PC reserved"
    policies = [s, p, g, h] + ([h["local"]] if h.get("agent") else [])
    cap = {k: min(x[k] for x in policies) for k in ("height", "fps", "mbps")}
    cap["mbps"] = min(cap["mbps"], {720: 12, 1080: 25, 1440: 40, 2160: 60}[cap["height"]])
    if cap["mbps"] > s["budget"] - sum(r["mbps"] for r in s["sessions"]):
        return None, "Waiting for upload capacity"
    return cap, "Ready" if s["online"] else "Admissions closed"


def eligible(s, p, g, now):
    choices = []
    reason = "Waiting for the PC with your progress" if progress(s, p["id"], g["id"]) else "No compatible PC available"
    for h in s["hosts"]:
        cap, why = placement(s, p, g, h, now)
        if cap:
            choices.append((h, cap))
        elif why.startswith("Waiting") or why in ("Save needs review", "PC reserved"):
            reason = why
    choices.sort(
        key=lambda x: (-x[1]["height"], -x[1]["fps"], -x[0]["height"], x[0]["name"], x[0]["id"])
    )
    return choices, reason


def milestone(r, now, message):
    r.setdefault("timeline", []).append(dict(at=now, message=message))


def dispatch(s, now):
    waiting = []
    for q in s["queue"]:
        p, g = find(s["players"], q["player"]), find(s["games"], q["game"])
        if not allowed(s, p, g, now):
            audit(s, now, f"{p['name']} · request no longer eligible")
            continue
        choices, reason = eligible(s, p, g, now)
        if not s["online"] or not choices:
            q["reason"] = reason if s["online"] else "Admissions closed"
            waiting.append(q)
            continue
        h, cap = choices[0]
        h["generation"] += 1
        r = dict(
            id=uid(),
            request=q["id"],
            player=p["id"],
            host=h["id"],
            game=g["id"],
            generation=h["generation"],
            state="Playing",
            started=now,
            since=now,
            elapsed=0,
            notice="",
            deadline=0,
            **cap,
        )
        if h.get("agent"):
            r.update(state="Starting", deadline=now + 15)
        milestone(r, now, "PC assigned" if h.get("agent") else "Connected")
        s["sessions"].append(r)
        audit(s, now, f"{p['name']} assigned {g['name']} on {h['name']}")
    s["queue"] = waiting


def elapsed(r, now):
    return r["elapsed"] + (max(0, now - r["since"]) if r["state"] == "Playing" else 0)


def finish(s, r, now, unsafe=False):
    """Synthetic adapter acknowledges close. Uncertain exits quarantine the writer."""
    p, h = find(s["players"], r["player"]), find(s["hosts"], r["host"])
    v = progress(s, r["player"], r["game"])
    if not v:
        v = dict(id=uid(), player=r["player"], game=r["game"], host=h["id"], versions=[], selected=0)
        s["saves"].append(v)
    v["review"] = unsafe
    if unsafe:
        h["mode"] = "Needs review"
    else:
        parent = v["selected"]
        v["selected"] = len(v["versions"]) + 1
        v["versions"].append(dict(revision=v["selected"], parent=parent, at=now, run=r["id"]))
    if h["mode"] == "Draining":
        h["mode"] = h.pop("after", "Maintenance")
    played = elapsed(r, now)
    if p["minutes"] is not None:
        p["minutes"] = max(0, p["minutes"] - max(0, played - 180) / 60)
    milestone(r, now, "Save needs review" if unsafe else "Progress confirmed")
    s["history"].insert(0, dict(**r, ended=now, seconds=played, review=unsafe))
    s["sessions"].remove(r)
    audit(s, now, h["name"] + " · " + ("save needs review" if unsafe else "progress confirmed"))


def stop(s, r, now):
    h = find(s["hosts"], r["host"])
    if h.get("agent"):
        if r["state"] != "Saving":
            milestone(r, now, "Saving progress")
            r.update(elapsed=elapsed(r, now), state="Saving", deadline=now + 15)
    else:
        finish(s, r, now)


def tick(s, now):
    for h in s["hosts"]:
        if h.get("expires") and h["expires"] <= now and h["mode"] != "Needs review":
            h["mode"] = "Offline"
    for r in s["sessions"][:]:
        h, p, g = (find(s[k + "s"], r[k]) for k in ("host", "player", "game"))
        if h.get("expires") and h["expires"] <= now:
            finish(s, r, now, True)
        elif r["state"] in ("Starting", "Saving") and r["deadline"] <= now:
            finish(s, r, now, True)
        elif (
            r["deadline"]
            and now >= r["deadline"]
            or not allowed(s, p, g, now)
            or p["minutes"] is not None
            and elapsed(r, now) >= 180 + p["minutes"] * 60
        ):
            stop(s, r, now)
    dispatch(s, now)


def enqueue(s, d, now):
    p, g = find(s["players"], d["player"]), find(s["games"], d["game"])
    require(allowed(s, p, g, now), "Check account access, schedule, game permission and balance")
    request = label(d["request"], 80)
    require(request not in s.get("cancelled", []), "Request cancelled")
    for item in s["sessions"] + s["queue"] + s["history"]:
        if item.get("request", item["id"]) == request:
            require((item["player"], item["game"]) == (p["id"], g["id"]), "Request already used")
            return
    require(s["online"], "Admissions closed")
    require(
        not current(s, "player", p["id"]) and not any(q["player"] == p["id"] for q in s["queue"]),
        "Player already playing or waiting",
    )
    s["queue"].append(dict(id=request, player=p["id"], game=g["id"], at=now))
    dispatch(s, now)


def configure(s, action, d, now):
    key = d.get("id")
    if action == "service":
        budget = number(d["budget"], 5, 10000)
        require(
            budget >= sum(r["mbps"] for r in s["sessions"]), "Active reservations exceed this budget"
        )
        require(d["accent"] in ("Peach", "Mint", "Lavender"))
        branding(s, d)
        s.update(name=label(d["name"]), budget=budget, accent=d["accent"], **limits(d))
    elif action == "admissions":
        s["online"] = not s["online"]
    elif action == "host":
        h = find(s["hosts"], key) if key else dict(id=uid(), mode="Available", generation=0)
        h.update(name=label(d["name"]), gpu=label(d["gpu"]), **limits(d))
        if not key:
            s["hosts"].append(h)
    elif action == "removeHost":
        h = find(s["hosts"], key)
        require(
            not current(s, "host", key) and not any(v["host"] == key for v in s["saves"]),
            "Keep the PC holding a session or progress",
        )
        require(
            not any(b["host"] == key and b["end"] > now for b in s["bookings"]),
            "Cancel upcoming bookings first",
        )
        require(not h.get("agent") or h["expires"] <= now, "Disconnect the agent first")
        for g in s["games"]:
            if key in g["hosts"]:
                g["hosts"].remove(key)
        h["mode"] = "Removed"
        h.pop("expires", None)
        h.pop("agent", None)
    elif action == "mode":
        h = find(s["hosts"], key)
        require(h["mode"] not in ("Removed", "Needs review"), "Host removed or awaiting review")
        mode = d["mode"]
        require(mode in ("Available", "Maintenance", "Draining", "Personal", "Offline"))
        if current(s, "host", key):
            require(mode in ("Available", "Draining"), "Drain or end the current session first")
        elif mode == "Draining":
            mode = "Maintenance"
        h.pop("after", None)
        if mode == "Draining" and d.get("personal") is True:
            h["after"] = "Personal"
        h["mode"] = mode
    elif action == "player":
        p = find(s["players"], key) if key else dict(id=uid(), suspended=False)
        require(not current(s, "player", p["id"]), "Use Extend during play")
        minutes = d["minutes"]
        if minutes is not None:
            number(minutes, 0)
        p.update(
            name=label(d["name"]),
            minutes=minutes,
            expires=number(d.get("expires", 0), 0, 10**11),
            scheduled=d.get("scheduled") is True,
            **limits(d),
        )
        require(p["name"].casefold() != s["owner"].casefold(), "Name reserved for the owner")
        if not key:
            s["players"].append(p)
    elif action == "suspend":
        p = find(s["players"], key)
        p["suspended"] = not p["suspended"]
    elif action == "game":
        g = find(s["games"], key) if key else dict(id=uid(), archived=False)
        require(not current(s, "game", g["id"]), "Wait for this game to close")
        for k in ("hosts", "players"):
            require(type(d[k]) is list)
            for i in d[k]:
                find(s[k], i)
            g[k] = list(dict.fromkeys(d[k]))
        g.update(
            name=label(d["name"]),
            collection=label(d["collection"]),
            art=number(d["art"], 0, 2),
            **limits(d),
        )
        for v in s["saves"]:
            require(
                v["game"] != g["id"] or v["host"] in g["hosts"], "Keep the installation holding progress"
            )
        if not key:
            s["games"].append(g)
    elif action == "archive":
        g = find(s["games"], key)
        require(not current(s, "game", key), "Wait for this game to close")
        g["archived"] = not g["archived"]
    elif action == "group":
        group = find(s.get("groups", []), key) if key else dict(id=uid())
        group.update(name=label(d["name"]), games=ids(s, d, "games"), players=ids(s, d, "players"))
        groups = s.setdefault("groups", [])
        require(all(v is group or v["name"].casefold() != group["name"].casefold() for v in groups), "Group exists")
        if not key:
            groups.append(group)
        for kind in ("players", "games"):
            for item in s[kind]:
                item["groups"] = [v for v in item.get("groups", []) if v != group["id"]]
                if item["id"] in group[kind]:
                    item["groups"].append(group["id"])
    elif action == "night":
        group = find(s.get("groups", []), d["group"])
        g = find(s["games"], d["game"])
        require(group["players"] and g["id"] in group["games"], "Choose a populated group and one of its games")
        start = number(d["start"], now - 60, now + 366 * 86400)
        end = start + number(d["duration"], 1, 1440) * 60
        event = uid()
        # Place players with pinned progress first, inside one write transaction.
        for player in sorted(group["players"], key=lambda k: not progress(s, k, g["id"])):
            save = progress(s, player, g["id"])
            host = next((h for h in s["hosts"] if h["mode"] == "Available"
                         and h["id"] in g["hosts"]
                         and (not h.get("agent") or g["id"] in h["approved"])
                         and (not save or (not save["review"] and h["id"] == save["host"]))
                         and not any(b["host"] == h["id"] and b["start"] < end and b["end"] > start
                                     for b in s["bookings"])), None)
            require(host, "Not enough compatible PCs for this group")
            configure(s, "book", dict(d, player=player, host=host["id"]), now)
            s["bookings"][-1].update(event=event, title=group["name"])
    elif action == "cancelNight":
        find(s["bookings"], key)
        event = find(s["bookings"], key).get("event")
        require(event)
        s["bookings"] = [b for b in s["bookings"] if b.get("event") != event]
    elif action == "favorite":
        p = find(s["players"], d["player"])
        require(entitled(p, find(s["games"], key)))
        favorites = p.setdefault("favorites", [])
        if key in favorites:
            favorites.remove(key)
        else:
            favorites.append(key)
    elif action == "revokePass":
        s["passes"].remove(find(s["passes"], key))
    elif action == "book":
        p = find(s["players"], d["player"])
        g = find(s["games"], d["game"])
        h = find(s["hosts"], d["host"])
        require(entitled(p, g) and h["id"] in g["hosts"], "Check game access and installation")
        start = number(d["start"], now - 60, now + 366 * 86400)
        end = start + number(d["duration"], 1, 1440) * 60
        for b in s["bookings"]:
            require(
                b["end"] <= start
                or b["start"] >= end
                or (b["player"] != p["id"] and b["host"] != h["id"]),
                "Booking conflict",
            )
        s["bookings"].append(
            dict(id=uid(), player=p["id"], game=g["id"], host=h["id"], start=start, end=end)
        )
    elif action in ("cancel", "unbook"):
        rows = s["queue" if action == "cancel" else "bookings"]
        rows.remove(find(rows, key))
        if action == "cancel":
            s.setdefault("cancelled", []).append(key)
    elif action == "play":
        enqueue(s, d, now)
    elif action in ("extend", "warn", "disconnect", "reconnect", "end", "emergency"):
        r = find(s["sessions"], key)
        require(r["generation"] == d["generation"], "Session changed")
        p = find(s["players"], r["player"])
        if action == "extend":
            require(p["minutes"] is not None, "Unlimited session")
            p["minutes"] += number(d["minutes"], 1, 1440)
            milestone(r, now, f"+{d['minutes']} min")
        elif action == "warn":
            r["notice"] = label(d["message"], 120)
            milestone(r, now, "Message sent")
        elif action == "disconnect":
            require(r["state"] == "Playing")
            r["connection"] = r.get("connection", 0) + 1
            milestone(r, now, "Link lost")
            r.update(elapsed=elapsed(r, now), state="Reconnecting", deadline=now + 120)
        elif action == "reconnect":
            require(r["state"] == "Reconnecting" and now < r["deadline"], "Reconnect expired")
            milestone(r, now, "Reconnected")
            r.update(state="Playing", since=now, deadline=0)
        else:
            if action == "emergency":
                finish(s, r, now, True)
            else:
                stop(s, r, now)
    elif action == "restore":
        v = find(s["saves"], key)
        require(
            not find(s["hosts"], v["host"]).get("agent") or find(s["hosts"], v["host"])["expires"] > now,
            "Agent offline",
        )
        require(
            not current(s, "player", v["player"]) and not current(s, "host", v["host"]),
            "Writer still active",
        )
        revision = number(d["revision"], 0, len(v["versions"]))
        require(revision or not v["versions"], "Select a confirmed revision")
        v.update(review=False, selected=revision)
        h = find(s["hosts"], v["host"])
        if h["mode"] == "Needs review" and not any(
            x["review"] and x["host"] == h["id"] for x in s["saves"]
        ):
            h["mode"] = "Maintenance"
    else:
        raise Refused("Unknown command")
    for k in ("hosts", "players", "games"):
        names = [item["name"].casefold() for item in s[k] if item.get("mode") != "Removed"]
        require(len(set(names)) == len(names), "Name already exists")
    audit(
        s,
        now,
        action.capitalize()
        + " · "
        + next(
            (item["name"] for k in ("hosts", "players", "games") for item in s[k] if item["id"] == key),
            s["name"],
        ),
    )
    tick(s, now)


def showcase(now, populate=True):
    s = fresh("Midnight Arcade", "Alex", budget=100)
    for name, gpu, height in (
        ("Studio PC", "RTX 4090", 2160),
        ("Orbit", "RTX 4070", 1440),
        ("Nova", "RTX 3060", 1080),
    ):
        configure(s, "host", dict(name=name, gpu=gpu, height=height), now - 3600)
    for name in ("Riya", "Aarav", "Kai", "Maya"):
        configure(s, "player", dict(name=name, minutes=120), now - 3300)
    for art, (name, category) in enumerate(
        (("Coastline", "Racing"), ("Beyond Atlas", "Exploration"), ("Emberfall", "Adventure"))
    ):
        configure(
            s,
            "game",
            dict(
                name=name,
                collection=category,
                art=art,
                players=[p["id"] for p in s["players"]],
                hosts=[h["id"] for h in s["hosts"][: 2 if art == 2 else 3]],
                height=[1440, 1080, 1080][art],
            ),
            now - 3000,
        )
    if not populate:
        return s
    for i, start in enumerate((2562, 960, 120)):
        enqueue(
            s, dict(player=s["players"][i]["id"], game=s["games"][i]["id"], request=uid()), now - start
        )
    configure(
        s,
        "book",
        dict(
            host=s["hosts"][2]["id"],
            game=s["games"][0]["id"],
            player=s["players"][3]["id"],
            start=now + 3600,
            duration=60,
        ),
        now - 60,
    )
    return s


class Coordinator:
    """One transaction per command, no network calls while holding the write lock."""

    def __init__(self, path, demo=False, clock=time.time):
        self.clock = clock
        self.demo = demo
        self.db = sqlite3.connect(path, timeout=5, isolation_level=None)
        self.db.executescript("""
            PRAGMA foreign_keys=ON;
            CREATE TABLE IF NOT EXISTS service(id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER,
                payload TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS heartbeat(id INTEGER PRIMARY KEY CHECK(id=1), checked INTEGER);
            CREATE TABLE IF NOT EXISTS credentials(id TEXT PRIMARY KEY, salt TEXT, proof TEXT);
            CREATE TABLE IF NOT EXISTS leases(host TEXT PRIMARY KEY, player TEXT UNIQUE,
                run TEXT UNIQUE, generation INTEGER, game TEXT);
        """)
        if demo:
            with self.transaction():
                if not self.read()[1]:
                    self.write(showcase(int(clock())), 1)

    @contextmanager
    def transaction(self):
        self.db.execute("BEGIN IMMEDIATE")
        try:
            yield
            self.db.commit()
        except BaseException:
            self.db.rollback()
            raise

    def read(self):
        row = self.db.execute("SELECT revision,payload FROM service WHERE id=1").fetchone()
        return (row[0], json.loads(row[1])) if row else (0, None)

    def write(self, s, rev):
        self.db.execute("DELETE FROM leases")
        self.db.executemany(
            "INSERT INTO leases VALUES(?,?,?,?,?)",
            [(r["host"], r["player"], r["id"], r["generation"], r["game"]) for r in s["sessions"]],
        )
        self.db.execute("INSERT OR REPLACE INTO service VALUES(1,?,?)", (rev, json.dumps(s)))

    def checkpoint(self):
        if not self.demo and self.db.execute("SELECT 1 FROM leases LIMIT 1").fetchone():
            self.db.execute("INSERT OR REPLACE INTO heartbeat VALUES(1,?)", (int(self.clock()),))

    def recover(self):
        """On process restart, never bill downtime or infer a successful close."""
        if self.demo:
            return
        with self.transaction():
            rev, s = self.read()
            if not s:
                return
            last = self.db.execute("SELECT checked FROM heartbeat WHERE id=1").fetchone()
            for r in s["sessions"][:]:
                finish(s, r, max(r["since"], last[0] if last else r["since"]), True)
            for h in s["hosts"]:
                if h.get("agent"):
                    h["expires"] = 1
                    if h["mode"] != "Needs review":
                        h["mode"] = "Offline"
            if s["queue"]:
                s["online"] = False
                audit(s, int(self.clock()), "Restart · review queue before reopening admissions")
            self.write(s, rev + 1)

    def password(self, identifier, password):
        salt = secrets.token_hex(16)
        self.db.execute(
            "INSERT OR REPLACE INTO credentials VALUES(?,?,?)",
            (identifier, salt, secret(password, salt)),
        )

    def verify(self, identifier, password):
        row = self.db.execute("SELECT salt,proof FROM credentials WHERE id=?", (identifier,)).fetchone()
        require(row and secrets.compare_digest(row[1], secret(password, row[0])), "Sign-in failed")

    def invite(self, d, revision):
        now = int(self.clock())
        with self.transaction():
            rev, s = self.read()
            require(s and rev == revision, "Refresh and retry")
            games = ids(s, d, "games")
            require(games and all(not find(s["games"], i)["archived"] for i in games), "Select active games")
            code = secrets.token_hex(12)
            expires = number(d["expires"], now + 60, now + 366 * 86400)
            entry = dict(id=uid(), games=games, minutes=number(d["minutes"], 1, 10080),
                         expires=expires, proof=hashlib.sha256(code.encode()).hexdigest())
            s["passes"] = [v for v in s.get("passes", []) if v["expires"] > now] + [entry]
            audit(s, now, "Guest pass issued")
            self.write(s, rev + 1)
            return dict(code=code)

    def redeem(self, d):
        now = int(self.clock())
        with self.transaction():
            rev, s = self.read()
            require(s, "Service unavailable")
            proof = hashlib.sha256(label(d["pass"]).encode()).hexdigest()
            entry = next((v for v in s.get("passes", []) if secrets.compare_digest(proof, v["proof"])), None)
            require(entry and entry["expires"] > now, "Pass invalid or expired")
            configure(s, "player", dict(name=d["name"], minutes=entry["minutes"], expires=entry["expires"]), now)
            player = s["players"][-1]["id"]
            for i in entry["games"]:
                game = find(s["games"], i)
                require(not game["archived"], "Game no longer available")
                game["players"].append(player)
            self.password(player, d["password"])
            s["passes"].remove(entry)
            audit(s, now, "Guest pass redeemed")
            self.write(s, rev + 1)
            return player

    def agent(self, host_id, receipt):
        """Receive the local adapter's acknowledgement, then return only its next command."""
        now = int(self.clock())
        with self.transaction():
            rev, s = self.read()
            h = find(s["hosts"], host_id)
            require(h["mode"] != "Removed", "Host removed")
            tick(s, now)
            if not h.get("agent"):
                require(
                    not current(s, "host", host_id) and h["mode"] == "Maintenance",
                    "Put this PC in maintenance before attaching",
                )
                h.update(agent=True, approved=[], local=limits(receipt))
            h["expires"] = now + 12
            # Authorization is intersected with the service's catalog on every placement.
            approved = receipt["approved"]
            require(isinstance(approved, list) and all(isinstance(i, str) for i in approved))
            h["approved"] = [
                g["id"] for g in s["games"] if g["id"] in approved and host_id in g["hosts"]
            ]
            h["local"] = limits(receipt)
            r = current(s, "host", host_id)
            if r and r["state"] != "Saving" and (
                r["game"] not in h["approved"] or any(r[k] > h["local"][k] for k in ("fps", "height", "mbps"))
            ):
                stop(s, r, now)
            if r and receipt.get("run"):
                require(
                    (receipt["run"], receipt["generation"]) == (r["id"], r["generation"]),
                    "Stale assignment",
                )
                if receipt["status"] == "ready" and r["state"] == "Starting":
                    require(r["game"] in h["approved"])
                    r.update(state="Playing", since=now, deadline=0)
                    milestone(r, now, "Connected")
                    audit(s, now, h["name"] + " · adapter ready")
                elif receipt["status"] == "closed" and r["state"] == "Saving":
                    finish(s, r, now)
                elif receipt["status"] == "rejected":
                    finish(s, r, now, True)
            # Heartbeats alone do not invalidate open edit forms.
            dispatch(s, now)
            r = current(s, "host", host_id)
            old = self.read()[1]
            find(old["hosts"], host_id)["expires"] = h["expires"]
            self.write(s, rev + int(old != s))
            return dict(
                service=s["id"], host=host_id,
                mode=h["mode"],
                assignment=None
                if not r
                else {k: r[k] for k in ("id", "generation", "state", "game", "height", "fps", "mbps")},
            )

    def command(self, action=None, d=None, revision=None, actor="owner"):
        now = int(self.clock())
        with self.transaction():
            rev, s = self.read()
            before = json.dumps(s)
            if s:
                tick(s, now)
            if action:
                require(type(d) is dict and type(action) is str)
                require(
                    revision == rev or action == "play",
                    "Another window made changes. Refresh and retry.",
                )
                if actor != "owner":
                    require(
                        s and action in ("play", "cancel", "end", "reconnect", "favorite"), "Owner access required"
                    )
                    if action in ("play", "favorite"):
                        d = dict(d, player=actor)
                    else:
                        require(
                            find(s["queue" if action == "cancel" else "sessions"], d["id"])["player"]
                            == actor
                        )
                if action == "create":
                    require(not s and actor == "owner")
                    s = fresh(d["name"], d["owner"], budget=d["budget"], **limits(d))
                    branding(s, d)
                    self.password("owner", d["password"])
                    audit(s, now, "Service created")
                elif action == "resetDemo":
                    require(self.demo)
                    s = showcase(now)
                    self.db.execute("DELETE FROM credentials")
                else:
                    require(s, "Create your service first")
                    configure(s, action, d, now)
                    if action == "player" and (not d.get("id") or d.get("password")):
                        self.password(d.get("id") or s["players"][-1]["id"], d["password"])
            if s and (action or json.dumps(s) != before):
                rev += 1
                self.write(s, rev)
            if s:
                s["hosts"] = [h for h in s["hosts"] if h["mode"] != "Removed"]
                for q in s["queue"]:
                    p, g = find(s["players"], q["player"]), find(s["games"], q["game"])
                    q["checks"] = [dict(host=h["id"], reason=placement(s, p, g, h, now)[1]) for h in s["hosts"]]
                for invite in s.get("passes", []):
                    invite.pop("proof", None)
            if actor != "owner":
                p = find(s["players"], actor)
                require(
                    not p["suspended"] and (not p["expires"] or now < p["expires"]), "Access expired"
                )
                last = next((r for r in s["history"] if r["player"] == actor), None)
                s = dict(
                    name=s["name"],
                    **{k: s.get(k) for k in ("welcome", "sky", "accent", "logo")},
                    recap={k: last[k] for k in ("game", "height", "fps", "seconds", "ended", "review")} if last else None,
                    bookings=[{k: b[k] for k in ("game", "start", "end")} for b in s["bookings"]
                              if b["player"] == actor and b["end"] > now],
                    player=p["name"],
                    games=[
                        dict(id=g["id"], name=g["name"], art=g["art"], collection=g["collection"],
                             favorite=g["id"] in p.get("favorites", []),
                             save=("Review" if v["review"] else "Saved") if (v := progress(s, actor, g["id"])) else "New",
                             **{k: min(s[k], p[k], g[k]) for k in ("height", "fps", "mbps")})
                        for g in s["games"]
                        if entitled(p, g)
                    ],
                    queue=[
                        {"id": q["id"], "reason": q["reason"], "game": q["game"]}
                        for q in s["queue"]
                        if q["player"] == actor
                    ],
                    sessions=[
                        {k: r[k] for k in ("id", "game", "state", "generation", "notice", "height", "fps", "mbps")}
                        for r in s["sessions"]
                        if r["player"] == actor
                    ],
                )
            return dict(rev=rev, now=now, demo=self.demo, service=s)
