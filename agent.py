"""Independent local capacity simulator. It has no input, capture, launch or file access API."""

import argparse
import json
import time
import sqlite3
from contextlib import closing
from getpass import getpass
from http.client import HTTPConnection

from services.coordinator import limits, number, require


class SimulatedAdapter:
    def __init__(self, approved, caps):
        self.approved = list(approved)
        self.caps = limits(caps)
        self.run = None
        self.generation = 0

    def receipt(self, assignment):
        fields = dict(approved=self.approved, **self.caps)
        if assignment is None:
            self.run = None
            return fields
        a = assignment
        result = dict(fields, run=a["id"], generation=a["generation"], status="rejected")
        if (
            self.run
            and self.run != a["id"]
            or a["generation"] < self.generation
            or a["generation"] == self.generation
            and self.run != a["id"]
        ):
            return result
        if a["state"] == "Saving":
            if self.run == a["id"]:
                self.run = None
                result["status"] = "closed"
            return result
        if a["game"] not in self.approved or any(a[k] > v for k, v in self.caps.items()):
            return result
        if self.run is None and a["state"] != "Starting":
            return result
        self.run, self.generation = a["id"], a["generation"]
        result["status"] = "ready"
        return result


class LeaseJournal:
    """Record simulated writer ownership before returning a ready or closed receipt."""

    def __init__(self, connection, service, host):
        self.db = connection
        self.scope = (service, host)
        self.db.execute("""CREATE TABLE IF NOT EXISTS journal(
            service TEXT, host TEXT, generation INTEGER, run TEXT, game TEXT, state TEXT,
            PRIMARY KEY(service, host, generation))""")

    def receipt(self, adapter, message):
        require((message["service"], message["host"]) == self.scope, "Agent identity changed")
        a = message["assignment"]
        with self.db:
            last = self.db.execute(
                """SELECT generation, run, game, state FROM journal
                WHERE service=? AND host=? ORDER BY generation DESC LIMIT 1""", self.scope
            ).fetchone()
            if not a:
                if last and last[3] == "ready":
                    require(message["mode"] in ("Maintenance", "Needs review"), "Review interrupted lease")
                    self.db.execute("UPDATE journal SET state='interrupted' WHERE service=? AND host=? AND generation=?",
                                    (*self.scope, last[0]))
                return adapter.receipt(None)
            lease = (a["generation"], a["id"], a["game"])
            if last and last[3] == "closed" and last[:3] == lease and a["state"] == "Saving":
                return dict(adapter.receipt(None), run=a["id"], generation=a["generation"], status="closed")
            if last and (a["generation"] < last[0]
                         or (a["generation"] == last[0] and (last[:3] != lease or last[3] != "ready"))
                         or (last[3] == "ready" and adapter.run != last[1])):
                return dict(approved=adapter.approved, **adapter.caps, run=a["id"],
                            generation=a["generation"], status="rejected")
            result = adapter.receipt(a)
            if result["status"] != "rejected" and (not last or (*lease, result["status"]) != last):
                self.db.execute("INSERT OR REPLACE INTO journal VALUES(?,?,?,?,?,?)",
                                (*self.scope, *lease, result["status"]))
            return result


class WindowsLoad:
    """Optional read-only, host-wide counters. No process names or identifiers."""

    def __init__(self):
        import ctypes

        self.ct = ctypes
        self.kernel = ctypes.WinDLL("kernel32", use_last_error=True)
        self.previous = self.times()

    def times(self):
        counters = [self.ct.c_uint64() for _ in range(3)]
        if not self.kernel.GetSystemTimes(*(self.ct.byref(v) for v in counters)):
            raise self.ct.WinError(self.ct.get_last_error())
        idle, kernel, user = (v.value for v in counters)
        return idle, kernel + user

    def sample(self):
        class Memory(self.ct.Structure):
            _fields_ = [("size", self.ct.c_uint32), ("percent", self.ct.c_uint32),
                        ("counts", self.ct.c_uint64 * 7)]

        info = Memory()
        info.size = self.ct.sizeof(info)
        if not self.kernel.GlobalMemoryStatusEx(self.ct.byref(info)):
            raise self.ct.WinError(self.ct.get_last_error())
        idle, total = self.times()
        old_idle, old_total = self.previous
        self.previous = idle, total
        cpu = round(100 * (1 - (idle - old_idle) / max(1, total - old_total)))
        return dict(cpu=max(0, min(cpu, 100)), memory=info.percent)


def heartbeat(port, token, data):
    connection = HTTPConnection("127.0.0.1", number(port, 1024, 65535), timeout=4)
    try:
        connection.request(
            "POST",
            "/api/v1/agent",
            json.dumps(data),
            {"Content-Type": "application/json", "Authorization": "Bearer " + token},
        )
        response = connection.getresponse()
        message = json.loads(response.read(32768))
        require(response.status == 200, message.get("error", "Connection refused"))
        return message
    finally:
        connection.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("port", type=int)
    parser.add_argument(
        "--allow", action="append", default=[], help="Approved game ID, repeat for multiple"
    )
    parser.add_argument("--height", type=int, default=1080)
    parser.add_argument("--fps", type=int, default=60)
    parser.add_argument("--mbps", type=int, default=25)
    parser.add_argument("--journal", help="Named local lease journal. Defaults to the paired host ID.")
    parser.add_argument("--report-load", action="store_true", help="Opt in to Windows CPU and RAM counters")
    args = parser.parse_args()
    load = WindowsLoad() if args.report_load else None
    adapter = SimulatedAdapter(args.allow, vars(args))
    message = heartbeat(
        args.port, "", dict(adapter.receipt(None), code=getpass("One-time agent code: "))
    )
    token = message.pop("token")
    from control import database, exclusive
    path = database(args.journal or message["host"], journal=True)
    with exclusive(path), closing(sqlite3.connect(path)) as db:
        journal = LeaseJournal(db, message["service"], message["host"])
        last = None
        try:
            while True:
                if last != message:
                    print("Simulation", message, flush=True)
                    last = message
                time.sleep(2)
                receipt = journal.receipt(adapter, message)
                if load:
                    receipt["load"] = load.sample()
                message = heartbeat(args.port, token, receipt)
        except KeyboardInterrupt:
            pass
