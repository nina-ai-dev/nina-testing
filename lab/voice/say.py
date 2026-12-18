"""say.py: phrases said into an AVD's microphone (the lab's virtual mic), her panel's events read back.

    python3 say.py --serial emulator-5554 "kokoro:am_puck=Silas, what time is it?" "rhvoice:clb=Thank you." [--gap 6]

Each argument is VOICE=TEXT (tts.py's voices). For each: the phrase made (tts.py, cached), played into nina_lab_mic
(mic.sh; silent in the room), and her panel's events from just before it to --gap seconds after it are kept. One JSON
line per phrase: the voice, the text, what she heard, whether she woke (kws, bare_name, an oww_peak hit) and its peak,
her reply, and every event (--events). Her panel: --panel URL, or --serial SERIAL (an adb forward to its 8770 is made).
"""
import argparse, hashlib, json, os, queue, subprocess, sys, threading, time, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.environ.get("NINA_VOICE_CACHE", os.path.join(os.environ.get("XDG_CACHE_HOME", os.path.expanduser("~/.cache")), "nina-lab-voice"))
WAKE = ("kws", "bare_name")  # her name heard: the wake's own events


def py_for(backend):
    return os.environ.get(f"NINA_VOICE_PY_{backend.upper()}") or os.environ.get("NINA_VOICE_PY") or sys.executable


def clip(voice, text, phone=False, rate=1.0):
    """the phrase's WAV, made once (piper: a new speaker each time it is made, so cached by a run's own key too)."""
    os.makedirs(CACHE, exist_ok=True)
    key = hashlib.sha256(f"{voice}\n{text}\n{phone}\n{rate}".encode()).hexdigest()[:16]
    out = os.path.join(CACHE, f"{voice.replace(':', '_')}-{key}.wav")
    if not os.path.exists(out):
        backend = voice.split(":", 1)[0]
        cmd = [py_for(backend), os.path.join(HERE, "tts.py"), voice, text, out, "--rate", str(rate)] + (["--phone"] if phone else [])
        subprocess.run(cmd, check=True, capture_output=True)
    return out


class Events:
    """her panel's event stream (server-sent events), read on a thread into a queue of (time, kind, data)."""

    def __init__(self, panel):
        self.panel = panel
        self.q = queue.Queue()
        self.r = urllib.request.urlopen(urllib.request.Request(panel + "/api/events", headers={"Accept": "text/event-stream"}), timeout=3600)
        threading.Thread(target=self.read, daemon=True).start()

    def read(self):
        kind, data = None, []
        for raw in self.r:
            line = raw.decode("utf-8", "replace").rstrip("\n")
            if line.startswith("event: "):
                kind = line[7:]
            elif line.startswith("data: "):
                data.append(line[6:])
            elif line == "" and kind:
                try:
                    d = json.loads("\n".join(data))
                except ValueError:
                    d = "\n".join(data)
                self.q.put((time.time(), kind, d))
                kind, data = None, []

    def drain(self):
        out = []
        while True:
            try:
                out.append(self.q.get_nowait())
            except queue.Empty:
                return out


def summary(evs):
    s = {"heard": [], "woke": False, "peak": None, "reply": []}
    for _, k, d in evs:
        d = d if isinstance(d, dict) else {}
        k = d.get("ev", k)  # an "ev" line's kind is its data's ev
        if k in ("heard", "turn") and d.get("text") and d["text"] not in s["heard"]:
            s["heard"].append(d["text"])
        if k in WAKE:
            s["woke"] = True
            s.setdefault("keyword", d.get("keyword"))
        if k == "oww_peak":
            p = d.get("peak")
            if p is not None and (s["peak"] is None or p > s["peak"]):
                s["peak"] = round(float(p), 3)
            if d.get("hit"):
                s["woke"] = True
            s.setdefault("rtf", d.get("rtf"))
        if k == "reply_done" and d.get("said"):
            s["reply"].append(d["said"])
    return s


def panel_of(serial, port):
    subprocess.run(["adb", "-s", serial, "forward", f"tcp:{port}", "tcp:8770"], check=True, capture_output=True)
    return f"http://127.0.0.1:{port}"


def say(ev, wav, gap):
    ev.drain()  # what came before: not this phrase's
    t0 = time.time()
    # NINA_VOICE_VIA: remote (the default), her panel's remote microphone (remote-mic.mjs); mic, the AVD's own
    # microphone through the lab's null sink (2026-12-18: an Android 16 AVD gave her only zeros from it, from any source)
    if os.environ.get("NINA_VOICE_VIA", "remote") == "remote":
        subprocess.run(["node", os.path.join(os.path.dirname(os.path.abspath(__file__)), "remote-mic.mjs"), ev.panel,
                        "--lead", "0.5", "--tail", "0.5", wav], check=True, capture_output=True)
    else:
        subprocess.run(["paplay", "--device=nina_lab_mic", wav], check=True)
    time.sleep(gap)
    return [e for e in ev.drain() if e[0] >= t0 - 0.2]


def main():
    p = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    p.add_argument("said", nargs="+", help="VOICE=TEXT")
    p.add_argument("--serial"); p.add_argument("--panel"); p.add_argument("--port", type=int, default=18790)
    p.add_argument("--gap", type=float, default=6.0, help="seconds after each phrase to read her events")
    p.add_argument("--phone", action="store_true"); p.add_argument("--rate", type=float, default=1.0)
    p.add_argument("--events", action="store_true", help="every event in the JSON, not only the summary")
    a = p.parse_args()
    panel = a.panel or (panel_of(a.serial, a.port) if a.serial else sys.exit("say.py: --serial or --panel"))
    ev = Events(panel)
    time.sleep(1)
    for s in a.said:
        voice, _, text = s.partition("=")
        evs = say(ev, clip(voice, text, a.phone, a.rate), a.gap)
        out = {"voice": voice, "text": text, **summary(evs)}
        if a.events:
            out["events"] = [{"t": round(t, 2), "kind": k, "data": d} for t, k, d in evs]
        print(json.dumps(out, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
