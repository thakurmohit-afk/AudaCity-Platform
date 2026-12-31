"""Local-only scheduler, authentication and simulated adapter tests."""

import unittest
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Barrier
from unittest.mock import patch

import control
from agent import SimulatedAdapter
from services.coordinator import Coordinator, Refused, uid


class PlatformTests(unittest.TestCase):
    def setUp(self):
        self.t = 100000
        self.core = Coordinator(":memory:", True, lambda: self.t)
        self.addCleanup(self.core.db.close)
        self.access = control.Access(self.core)
        self.token = self.access.launch

    @property
    def state(self):
        return self.core.read()[1]

    def send(self, action, **data):
        return self.core.command(action, data, self.core.read()[0])["service"]

    def run_action(self, r, action, **extra):
        return self.send(action, id=r["id"], generation=r["generation"], **extra)

    def test_showcase_drain_and_queue(self):
        s = self.state
        self.assertEqual((len(s["sessions"]), len(s["queue"])), (2, 1))
        a, b = s["sessions"]
        self.send("mode", id=a["host"], mode="Draining")
        s = self.run_action(a, "end")
        self.assertEqual(s["hosts"][0]["mode"], "Maintenance")
        self.assertEqual(s["sessions"], [b])
        self.assertEqual(s["players"][2]["minutes"], 120)
        s = self.run_action(b, "end")
        self.assertEqual(s["sessions"][0]["player"], s["players"][2]["id"])
        self.assertFalse(s["queue"])

    def test_save_affinity_and_recovery(self):
        a = self.state["sessions"][0]
        self.run_action(a, "emergency")
        s = self.send("play", player=a["player"], game=a["game"], request=uid())
        self.assertTrue(s["saves"][0]["review"])
        self.assertEqual(s["queue"][-1]["reason"], "Save needs review")
        with self.assertRaises(Refused):
            self.send("mode", id=a["host"], mode="Available")
        self.send("restore", id=s["saves"][0]["id"], revision=0)
        self.assertEqual(len(self.state["sessions"]), 1)
        self.send("cancel", id=s["queue"][0]["id"])
        s = self.send("mode", id=a["host"], mode="Available")
        self.assertEqual(s["sessions"][-1]["host"], a["host"])
        self.assertEqual(s["sessions"][-1]["player"], a["player"])

    def test_reconnect_and_stale_commands(self):
        a = self.state["sessions"][0]
        self.run_action(a, "disconnect")
        self.t += 80
        s = self.run_action(a, "reconnect")
        self.assertEqual(s["sessions"][0]["elapsed"], 2562)
        with self.assertRaises(Refused):
            self.send("end", id=a["id"], generation=0)
        self.run_action(a, "disconnect")
        self.t += 121
        self.core.command()
        self.assertEqual(self.state["history"][0]["seconds"], 2562)
        with self.assertRaises(Refused):
            self.run_action(a, "reconnect")

    def test_optimistic_edit_conflict(self):
        version = self.core.read()[0]
        self.send("admissions")
        with self.assertRaises(Refused):
            self.core.command("admissions", {}, version)
        self.assertFalse(self.state["online"])

    def test_limits_missing_capacity_and_duplicate_request(self):
        s = self.state
        request = dict(player=s["players"][-1]["id"], game=s["games"][0]["id"], request=uid())
        self.send("service", name="Night Club", budget=66, accent="Mint", height=720, mbps=8, fps=30)
        s = self.send("play", **request)
        self.assertEqual(s["queue"][-1]["reason"], "Waiting for upload capacity")
        s = self.send("service", name="Night Club", budget=80, accent="Mint", height=720, mbps=8, fps=30)
        self.assertEqual(s["sessions"][-1]["mbps"], 8)
        self.assertEqual(s["sessions"][-1]["height"], 720)
        self.assertEqual(s["sessions"][-1]["fps"], 30)
        s = self.send("play", **request)
        self.assertEqual(len(s["sessions"]), 3)
        with self.assertRaises(Refused):
            self.send("play", **dict(request, request=uid()))

    def test_booking_conflict_revocation_and_cancellation(self):
        b = self.state["bookings"][0]
        with self.assertRaises(Refused):
            self.send("book", duration=60, **b)
        q = self.state["queue"][0]
        self.send("cancel", id=q["id"])
        with self.assertRaises(Refused):
            self.send("play", request=q["id"], game=q["game"], player=q["player"])
        r = self.state["sessions"][0]
        self.send("suspend", id=r["player"])
        self.assertEqual(len(self.state["sessions"]), 1)
        with self.assertRaises(Refused):
            self.send("play", request=uid(), game=r["game"], player=r["player"])

    def test_actor_scope_reset_and_mobile_revoke(self):
        a = self.access
        s = self.send("player", name="June", minutes=100, password="fixture-only")
        pid = s["players"][-1]["id"]
        token = a.route("", "login", "POST", dict(name="June", password="fixture-only"))["token"]
        player = a.route(token, "service", "GET", {})["service"]
        self.assertEqual(player["games"], [])
        self.assertNotIn("hosts", player)
        with self.assertRaises(Refused):
            a.route(
                token, "commands", "POST", dict(action="admissions", payload={}, rev=self.core.read()[0])
            )
        with self.assertRaises(Refused):
            self.core.command("play", dict(game=s["games"][0]["id"], request=uid()), actor=pid)
        code = a.route(self.token, "pair", "POST", {})
        mobile = a.route("", "login", "POST", code)["token"]
        self.assertTrue(a.route(mobile, "service", "GET", {})["mobile"])
        with self.assertRaises(Refused):
            a.route("", "login", "POST", code)
        a.route(self.token, "unpair", "POST", {})
        with self.assertRaises(Refused):
            a.route(mobile, "service", "GET", {})

    def attach(self):
        h = self.state["hosts"][2]["id"]
        self.send("mode", id=h, mode="Maintenance")
        a = self.access
        claim = a.route(self.token, "agent-code", "POST", {"id": h})
        adapter = SimulatedAdapter([claim["games"][0]["id"]], dict(height=720, mbps=10))
        payload = dict(adapter.receipt(None), code=claim["code"])
        result = a.route("", "agent", "POST", payload)
        with self.assertRaises(Refused):
            a.route("", "agent", "POST", payload)
        self.send("mode", id=h, mode="Available")
        s = self.state
        self.send("play", player=s["players"][-1]["id"], game=s["games"][0]["id"], request=uid())

        def heartbeat(assignment):
            return a.route(result["token"], "agent", "POST", adapter.receipt(assignment))["assignment"]

        return heartbeat

    def test_director_uses_fresh_verified_frames_and_separate_transport(self):
        api = self.access.route
        before = self.core.read()
        frames = api("", "storyboard", "GET", {})["frames"]
        self.assertEqual([f["at"] for f in frames], [0, 3, 6, 9, 12, 15, 17, 18, 22])
        shots = [f["service"] for f in frames]
        self.assertEqual(shots[3]["queue"][0]["checks"][-1]["reason"], "Game not installed")
        self.assertEqual(shots[4]["players"][1]["minutes"], 135)
        self.assertEqual(shots[5]["sessions"][0]["state"], "Saving")
        self.assertEqual(shots[6]["saves"][0]["selected"], 1)
        self.assertEqual(shots[6]["sessions"][-1]["state"], "Starting")
        self.assertEqual([v["state"] for v in shots[-1]["sessions"]], ["Playing", "Playing"])
        self.assertEqual(shots[-1]["sessions"][-1]["player"], shots[3]["queue"][0]["player"])
        self.assertFalse(shots[-1]["queue"])
        self.assertNotEqual(shots[0]["hosts"][0]["id"], self.state["hosts"][0]["id"])
        with self.assertRaises(Refused):
            api("", "transport", "POST", dict(position=2))
        with self.assertRaises(Refused):
            api(self.token, "transport", "POST", dict(position=26))
        api(self.token, "transport", "POST", dict(position=13, playing=False))
        self.assertEqual(api("", "transport", "GET", {})["seconds"], 13)
        self.assertEqual(before, self.core.read())
        with closing((clean := Coordinator(":memory:")).db):
            with self.assertRaises(Refused):
                control.Access(clean).route("", "storyboard", "GET", {})

    def test_pass_redemption_expiry_and_favorite_scope(self):
        api = self.access.route
        g = self.state["games"][0]["id"]
        code = api(self.token, "invite", "POST", dict(
            rev=1, minutes=20, games=[g], expires=self.t+600
        ))["code"]
        self.assertNotIn("proof", self.core.command()["service"]["passes"][0])
        creds = {"pass": code, "name": "Guest", "password": "a disposable password"}
        with self.assertRaises(Refused):
            api("", "login", "POST", dict(creds, name="Riya"))
        token = api("", "login", "POST", creds)["token"]
        with self.assertRaises(Refused):
            api("", "login", "POST", dict(creds, name="Next guest"))
        snapshot = api(token, "service", "GET", {})
        self.assertEqual(len(snapshot["service"]["games"]), 1)
        result = api(token, "commands", "POST", dict(
            rev=snapshot["rev"], action="favorite", payload=dict(id=g, player=self.state["players"][0]["id"])
        ))
        self.assertTrue(result["service"]["games"][0]["favorite"])
        self.assertNotIn("favorites", self.state["players"][0])
        self.assertNotIn("passes", result["service"])
        self.t += 601
        with self.assertRaises(Refused):
            api(token, "service", "GET", {})

    def test_group_night_is_all_or_nothing(self):
        s = self.state
        members = [v["id"] for v in s["players"]]
        game = s["games"][2]["id"]
        group = self.send("group", name="Club", players=members, games=[game])["groups"][0]
        night = dict(group=group["id"], game=game, start=self.t+1800, duration=20)
        with self.assertRaises(Refused):
            self.send("night", **night)
        self.assertEqual(self.state["bookings"], s["bookings"])
        self.send("group", id=group["id"], name="Club", players=members[:2], games=[game])
        booked = self.send("night", **night)["bookings"]
        self.assertEqual(len(booked), 3)
        self.assertNotEqual(booked[-1]["host"], booked[-2]["host"])
        self.assertEqual(booked[-1]["event"], booked[-2]["event"])
        self.assertEqual(self.send("cancelNight", id=booked[-1]["id"])["bookings"], s["bookings"])

    def test_timeline_and_personal_reservation(self):
        r = self.state["sessions"][0]
        self.run_action(r, "extend", minutes=15)
        self.run_action(r, "disconnect")
        self.run_action(r, "reconnect")
        self.send("mode", id=r["host"], mode="Draining", personal=True)
        s = self.run_action(r, "end")
        self.assertEqual(s["hosts"][0]["mode"], "Personal")
        self.assertTrue(s["queue"])
        self.assertEqual([v["message"] for v in s["history"][0]["timeline"]], [
            "Connected", "+15 min", "Link lost", "Reconnected", "Progress confirmed"
        ])

    def test_handoff_scoped_to_player_agent_and_connection(self):
        heartbeat = self.attach()
        r = heartbeat(heartbeat(None))
        api = self.access.route
        token = self.access.issue(self.state["players"][-1]["id"])
        other = self.access.issue(self.state["players"][0]["id"])
        agent = self.access.agents[self.state["hosts"][-1]["id"]]
        session = dict(run=r["id"], generation=r["generation"])
        with self.assertRaises(Refused):
            api(other, "handoff", "POST", session)
        ticket = api(token, "handoff", "POST", session)
        with self.assertRaises(Refused):
            api(other, "admit", "POST", ticket)
        self.assertEqual(api(agent, "admit", "POST", ticket)["run"], r["id"])
        with self.assertRaises(Refused):
            api(agent, "admit", "POST", ticket)
        ticket = api(token, "handoff", "POST", session)
        self.run_action(r, "disconnect")
        self.run_action(r, "reconnect")
        with self.assertRaises(Refused):
            api(agent, "admit", "POST", ticket)

    def test_journal_fences_closed_and_interrupted_writers(self):
        import sqlite3
        from agent import LeaseJournal

        with TemporaryDirectory(prefix=".isolation-test-", dir=control.WORKSPACE) as root, patch.object(
            control, "WORKSPACE", Path(root)
        ):
            path = control.database("test", journal=True)
            assignment = dict(id="first", generation=1, game="title", state="Starting", height=720, fps=30, mbps=5)
            message = dict(service="arcade", host="test", assignment=assignment)
            adapter = SimulatedAdapter(["title"], {})
            with closing(sqlite3.connect(path)) as db:
                journal = LeaseJournal(db, "arcade", "test")
                self.assertEqual(journal.receipt(adapter, message)["status"], "ready")
                assignment["state"] = "Saving"
                self.assertEqual(journal.receipt(adapter, message)["status"], "closed")
            with closing(sqlite3.connect(path)) as db:
                journal = LeaseJournal(db, "arcade", "test")
                self.assertEqual(journal.receipt(adapter, message)["status"], "closed")
                assignment["state"] = "Starting"
                self.assertEqual(journal.receipt(adapter, message)["status"], "rejected")
                assignment.update(id="second", generation=2)
                self.assertEqual(journal.receipt(adapter, message)["status"], "ready")
                self.assertEqual(journal.receipt(SimulatedAdapter(["title"], {}), message)["status"], "rejected")

    def test_load_report_is_owner_only_and_does_not_invalidate_edits(self):
        self.attach()
        s = self.state
        host = s["hosts"][-1]
        api = self.access.route
        agent = self.access.agents[host["id"]]
        rev = self.core.read()[0]
        message = dict(host["local"], approved=host["approved"], load=dict(cpu=25, memory=51))
        api(agent, "agent", "POST", message)
        owner = api(self.token, "service", "GET", {})
        self.assertEqual(owner["rev"], rev)
        self.assertEqual(owner["service"]["hosts"][-1]["samples"][0]["cpu"], 25)
        self.assertNotIn("samples", self.state["hosts"][-1])
        player = self.access.issue(s["players"][-1]["id"])
        self.assertNotIn("samples", str(api(player, "service", "GET", {})))
        with self.assertRaises(Refused):
            api(agent, "agent", "POST", dict(message, load=dict(cpu=101, memory=51)))

    def test_independent_agent_lifecycle(self):
        heartbeat = self.attach()
        r = heartbeat(None)
        self.assertEqual((r["state"], r["height"], r["mbps"]), ("Starting", 720, 10))
        with self.assertRaises(Refused):
            self.core.agent(
                self.state["hosts"][2]["id"],
                dict(run=r["id"], generation=0, approved=[], status="ready"),
            )
        r = heartbeat(r)
        self.assertEqual(r["state"], "Playing")
        self.run_action(r, "end")
        r = heartbeat(r)
        self.assertEqual(r["state"], "Saving")
        self.assertIsNone(heartbeat(r))
        self.assertFalse(self.state["saves"][0]["review"])

    def test_lost_agent_quarantines_only_its_session(self):
        heartbeat = self.attach()
        heartbeat(heartbeat(None))
        self.t += 15
        self.core.command()
        self.assertEqual(len(self.state["sessions"]), 2)
        self.assertTrue(self.state["saves"][0]["review"])
        self.assertEqual(self.state["hosts"][-1]["mode"], "Needs review")

    def test_persistence_and_conflicting_requests(self):
        with (
            TemporaryDirectory(prefix=".isolation-test-", dir=control.WORKSPACE) as path,
            patch.object(control, "WORKSPACE", Path(path)),
        ):
            db = control.database("sample")
            with closing((app := Coordinator(db, True, lambda: self.t)).db):
                original = app.read()[1]
                app.command("service", dict(name="Renamed", accent="Mint", budget=100), 1)
            barrier = Barrier(2)

            def race(i):
                with closing((app := Coordinator(db, clock=lambda: self.t)).db):
                    barrier.wait(timeout=5)
                    try:
                        app.command(
                            "play",
                            dict(
                                player=original["players"][-1]["id"],
                                game=original["games"][i]["id"],
                                request=uid(),
                            ),
                        )
                        return True
                    except Refused:
                        return False

            with ThreadPoolExecutor(2) as workers:
                self.assertEqual(sum(workers.map(race, [0, 1])), 1)
            with closing((app := Coordinator(control.database("sample"), clock=lambda: self.t)).db):
                s = app.read()[1]
                self.assertEqual(s["id"], original["id"])
                self.assertEqual(s["name"], "Renamed")
                self.assertEqual(len(s["sessions"]), 3)
            (db.parent / "bad").touch()
            with self.assertRaises(Refused):
                control.database("sample")

    def test_restart_uses_last_checkpoint_and_blocks_uncertain_writers(self):
        self.core.demo = False
        self.core.checkpoint()
        self.t += 7200
        self.core.recover()
        s = self.state
        self.assertFalse(s["online"])
        self.assertFalse(s["sessions"])
        self.assertEqual({r["seconds"] for r in s["history"]}, {2562, 960})
        self.assertTrue(all(v["review"] for v in s["saves"]))
        self.assertEqual([h["mode"] for h in s["hosts"]], ["Needs review", "Needs review", "Available"])

    def test_remove_host_cannot_lose_progress_or_bookings(self):
        a, b, c = self.state["hosts"]
        with self.assertRaises(Refused):
            self.send("removeHost", id=c["id"])
        self.send("unbook", id=self.state["bookings"][0]["id"])
        s = self.send("removeHost", id=c["id"])
        self.assertEqual(len(s["hosts"]), 2)
        self.assertFalse(any(c["id"] in g["hosts"] for g in s["games"]))
        self.send("admissions")
        self.run_action(self.state["sessions"][0], "end")
        with self.assertRaises(Refused):
            self.send("removeHost", id=a["id"])

    def test_persistent_workspace_excludes_linked_database(self):
        with (
            TemporaryDirectory(prefix=".isolation-test-", dir=control.WORKSPACE) as path,
            patch.object(control, "WORKSPACE", Path(path)),
        ):
            db = control.database("safe")
            with control.exclusive(db):
                with self.assertRaises(OSError), control.exclusive(db):
                    self.fail("Two processes acquired exclusive control")
            alias = Path(path) / "alias"
            alias.hardlink_to(db)
            with self.assertRaises(Refused):
                control.database("safe")

    def test_timeout_without_close_acknowledgement_is_not_a_save(self):
        heartbeat = self.attach()
        r = heartbeat(heartbeat(None))
        self.run_action(r, "end")
        self.t += 10
        heartbeat(r)
        self.t += 6
        self.core.command()
        s = self.state
        self.assertTrue(s["saves"][0]["review"])
        self.assertEqual(s["saves"][0]["versions"], [])
        self.assertEqual(s["hosts"][-1]["mode"], "Needs review")

    def test_loopback_two_agents_three_players(self):
        from agent import heartbeat

        s = self.state
        self.send("cancel", id=s["queue"][0]["id"])
        for r in s["sessions"]:
            self.run_action(r, "end")
        with (
            control.TCPServer(("127.0.0.1", 0), control.Handler) as server,
            ThreadPoolExecutor(2) as workers,
        ):
            server.timeout = 3
            server.access = self.access

            def exchange(*requests):
                futures = [
                    workers.submit(heartbeat, server.server_address[1], token, body)
                    for token, body in requests
                ]
                for _ in requests:
                    server.handle_request()
                return [f.result(timeout=5) for f in futures]

            adapters = []
            tokens = []
            for host in s["hosts"][:2]:
                self.send("mode", id=host["id"], mode="Maintenance")
                issue = self.access.route(self.token, "agent-code", "POST", dict(id=host["id"]))
                adapter = SimulatedAdapter([g["id"] for g in issue["games"]], dict(height=1080, mbps=15))
                adapters.append(adapter)
                reply = exchange(("", dict(adapter.receipt(None), code=issue["code"])))[0]
                tokens.append(reply["token"])
                self.send("mode", id=host["id"], mode="Available")
            self.assertNotEqual(tokens[0], tokens[1])
            for i in range(3):
                self.send("play", player=s["players"][i]["id"], game=s["games"][i]["id"], request=uid())

            def both(assignments):
                return [
                    res["assignment"]
                    for res in exchange(
                        *[(tokens[i], adapters[i].receipt(assignments[i])) for i in range(2)]
                    )
                ]

            started = both([None, None])
            self.assertEqual([r["state"] for r in started], ["Starting", "Starting"])
            live = both(started)
            self.assertEqual([r["state"] for r in live], ["Playing", "Playing"])
            self.assertEqual(len(self.state["queue"]), 1)
            with self.assertRaises(Refused):
                exchange((tokens[0], adapters[1].receipt(live[1])))
            self.run_action(live[0], "end")
            saving = both(live)
            self.assertEqual(saving[0]["state"], "Saving")
            next_runs = both(saving)
            self.assertEqual(next_runs[1], live[1])
            self.assertEqual(next_runs[0]["state"], "Starting")
            self.assertGreater(next_runs[0]["generation"], live[0]["generation"])
            self.assertEqual(both(next_runs)[0]["state"], "Playing")
            self.assertFalse(self.state["queue"])
