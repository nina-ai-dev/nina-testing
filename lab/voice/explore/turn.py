"""turn.py: the voice explorer's one move: lines said to her (or near her) through her panel's remote microphone, and
what she did, read back from her events (lab/voice/explore/README.md).

    python3 turn.py --panel URL [--mic URL] [--log RUN.jsonl] [--wait 60] [--quiet 4] "VOICE=TEXT" ["VOICE=TEXT"...]

Each argument is said in turn (tts.py's voices; several people are several voices). After the last, her events are read
until her reply is done and she has been quiet --quiet seconds, or --wait seconds in all; when nothing she says starts
within --idle seconds (speech not meant for her) the move ends there. One JSON line on stdout, and appended to --log:
what was said and by whom, what she heard, whether she took it as a turn, each tool she called (name, arguments,
result's status and text), her replies, and the other telling events (confirm cards, a hush, an attention).
"""
import argparse, json, os, sys, time, urllib.request

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from say import Events, clip  # noqa: E402

import subprocess  # noqa: E402

REMOTE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "remote-mic.mjs")
TELLING = ("confirm", "choice", "hush", "attention", "refused", "plan", "persona")  # beside heard/turn/tool/said


def kind(k, d):
    return (d.get("ev") if isinstance(d, dict) else None) or k


def move(ev, said, wait, quiet, idle, mic=None):
    wavs = [clip(v, t) for v, t in said]
    ev.drain()
    t0 = time.time()
    if mic:  # the scene's one microphone (mic-session.mjs): her floor kept, no greeting over the person's words
        req = urllib.request.Request(mic.rstrip("/") + "/say", data=json.dumps({"wavs": wavs, "gap": 1.2}).encode(),
                                     headers={"Content-Type": "application/json"})
        urllib.request.urlopen(req, timeout=300).read()
    else:
        subprocess.run(["node", REMOTE, ev.panel, "--lead", "0.5", "--gap", "1.2", "--tail", "0.5", *wavs], check=True, capture_output=True)
    sent = time.time()
    evs, last, started, done = [], sent, False, False
    while True:
        now = time.time()
        got = ev.drain()
        evs += got
        for _, k, d in got:
            k = kind(k, d)
            if k in ("turn", "tool", "said", "reply_done", "confirm", "choice"):
                last, started = now, True
            if k == "reply_done":
                done = True
        if now - t0 > wait:
            break
        if not started and now - sent > idle:
            break
        if done and now - last > quiet:
            break
        time.sleep(0.2)
    return [e for e in evs if e[0] >= t0 - 0.2], round(time.time() - sent, 1)


def summary(said, evs, secs):
    out = {"said": [{"voice": v, "text": t} for v, t in said], "heard": [], "turns": [], "tools": [], "replies": [],
           "other": [], "secs": secs}
    for _, k, d in evs:
        d = d if isinstance(d, dict) else {}
        k = kind(k, d)
        if k == "heard" and d.get("text") and not d.get("tentative"):
            out["heard"].append(d["text"])
        elif k == "turn":
            out["turns"].append(d.get("text", ""))
        elif k == "tool":
            r = d.get("result") if isinstance(d.get("result"), dict) else {"text": str(d.get("result"))}
            out["tools"].append({"name": d.get("name"), "args": d.get("args"), "status": r.get("status"),
                                 "text": (r.get("text") or r.get("note") or "")[:600]})
        elif k == "reply_done" and d.get("said"):
            out["replies"].append(d["said"])
        elif k in TELLING:
            out["other"].append({"ev": k, **{x: d[x] for x in ("text", "title", "kind", "why", "question") if x in d}})
    return out


def main():
    p = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    p.add_argument("said", nargs="+", help="VOICE=TEXT")
    p.add_argument("--panel", required=True)
    p.add_argument("--mic", help="a scene's open microphone (mic-session.mjs's URL); none: a new socket for this move")
    p.add_argument("--log", help="a run's JSON lines, appended")
    p.add_argument("--wait", type=float, default=60.0)
    p.add_argument("--quiet", type=float, default=4.0)
    p.add_argument("--idle", type=float, default=12.0, help="seconds with nothing of hers before a move is taken as not hers")
    a = p.parse_args()
    said = [tuple(s.split("=", 1)) for s in a.said]
    ev = Events(a.panel.rstrip("/"))
    time.sleep(0.5)
    evs, secs = move(ev, said, a.wait, a.quiet, a.idle, a.mic)
    s = summary(said, evs, secs)
    print(json.dumps(s, ensure_ascii=False), flush=True)
    if a.log:  # the log keeps every event too, short, for finding out afterwards what happened
        s["events"] = [{"t": round(t - evs[0][0], 2), "ev": kind(k, d), "d": json.dumps(d, ensure_ascii=False)[:300]}
                       for t, k, d in evs if kind(k, d) not in ("status", "interim", "said")] if evs else []
        with open(a.log, "a") as f:
            f.write(json.dumps(s, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
