"""A camera feed with a private clock and a disposable pair of simulation agents."""

import time
from contextlib import closing

from agent import SimulatedAdapter
from services.coordinator import Coordinator, current, require, showcase


def storyboard():
    # No owner data, host credentials, API tokens or workspace resources enter this feed.
    now = 1_800_000_000
    c = Coordinator(":memory:", clock=lambda: now)
    frames = []
    with closing(c.db):
        seed = showcase(now, populate=False)
        hosts, players, games = seed["hosts"], seed["players"], seed["games"]
        agents = [SimulatedAdapter([g["id"] for g in games], h) for h in hosts[:2]]
        for host in hosts[:2]:
            host["mode"] = "Maintenance"
        with c.transaction():
            c.write(seed, 1)

        def do(action, **fields):
            c.command(action, fields, c.read()[0])

        def pulse(i, run=None):
            if run is None:
                run = current(c.read()[1], "host", hosts[i]["id"])
            return c.agent(hosts[i]["id"], agents[i].receipt(run))["assignment"]

        def shot(at, label):
            state = c.command()["service"]
            frames.append(dict(at=at, label=label, service={k: state[k] for k in
                               ("name", "hosts", "players", "games", "queue", "sessions", "saves")}))
            return state

        def play(i):
            do("play", player=players[i]["id"], game=games[i]["id"], request=f"take-{i}")

        shot(0, "After Dark")
        for i in range(2):
            pulse(i)
            do("mode", id=hosts[i]["id"], mode="Available")
        shot(3, "Fleet online")
        now += 3
        for i in range(2):
            play(i)
            pulse(i, pulse(i))
        state = shot(6, "Two players")
        studio, orbit = state["sessions"]
        now += 3
        play(2)
        shot(9, "Why Kai waits")
        now += 3
        for i in range(2):
            pulse(i)
        do("extend", id=orbit["id"], generation=orbit["generation"], minutes=15)
        shot(12, "Pocket Control")
        now += 3
        do("end", id=studio["id"], generation=studio["generation"])
        shot(15, "Saving progress")
        now += 2
        incoming = pulse(0)
        shot(17, "Save confirmed")
        now += 1
        pulse(0, incoming)
        shot(18, "Emberfall")
        now += 4
        pulse(1, orbit)
        shot(22, "Midnight Arcade")
    return frames


class Director:
    def __init__(self, clock=time.monotonic):
        self.clock = clock
        self.start = clock()
        self.position = 0
        self.speed = 1
        self.playing = False
        self.revision = 0
        self.frames = storyboard()

    def state(self, edit=None):
        now = self.clock()
        seconds = min(25, self.position + ((now - self.start) * self.speed if self.playing else 0))
        if edit is not None:
            position = edit.get("position", seconds)
            speed = edit.get("speed", self.speed)
            playing = edit.get("playing", self.playing and seconds < 25)
            require(type(position) in (int, float) and 0 <= position <= 25)
            require(type(playing) is bool and type(speed) in (int, float) and speed in (0.5, 1, 1.5, 2))
            self.position, self.start, self.playing, self.speed = position, now, playing, speed
            seconds = position
            self.revision += 1
        return dict(seconds=seconds, playing=self.playing and seconds < 25, speed=self.speed, revision=self.revision)
