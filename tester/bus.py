#!/usr/bin/env python3
"""The tester's door on the agent-bus (agent-comm): take the rows addressed to it.

    bus.py take [AGENT]     print, as one JSON array, the inbox rows whose to_agent is AGENT (default nina-tester),
                            and archive them to read.jsonl, as inbox-drain.py does

Only rows addressed to the agent by name are taken: a row with no to_agent is shared by every session on the host
and is never the tester's to archive. The inbox is locked the way every appender and drain locks it (flock on the
spool), so no row is lost. Answers go out through agent-comm's own tip.py, with AGENT_BUS_AGENT set (tester/service.mjs).
"""
import fcntl
import json
import os
import pathlib
import sys


def bus_home() -> pathlib.Path:
    env = os.environ.get("AGENT_BUS_HOME")
    return pathlib.Path(env) if env else pathlib.Path.home() / ".claude" / "bus"


def take(agent: str) -> list:
    inbox, read = bus_home() / "inbox.jsonl", bus_home() / "read.jsonl"
    if not inbox.exists():
        return []
    with open(inbox, "r+") as f:
        fcntl.flock(f, fcntl.LOCK_EX)
        lines = [l for l in f.read().splitlines() if l.strip()]
        mine, rest = [], []
        for l in lines:
            try:
                m = json.loads(l)
            except json.JSONDecodeError:
                rest.append(l)  # never drop what cannot be read
                continue
            (mine if m.get("to_agent") == agent else rest).append(l)
        if mine:
            with open(read, "a") as r:
                r.write("\n".join(mine) + "\n")
            f.seek(0)
            f.truncate()
            f.write("".join(l + "\n" for l in rest))
    return [json.loads(l) for l in mine]


if __name__ == "__main__":
    if len(sys.argv) < 2 or sys.argv[1] != "take":
        print(__doc__, file=sys.stderr)
        sys.exit(2)
    print(json.dumps(take(sys.argv[2] if len(sys.argv) > 2 else "nina-tester")))
