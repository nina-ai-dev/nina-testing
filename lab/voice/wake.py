"""wake.py: a wake word measured on an AVD through the lab's virtual mic: her name and the words near it, said by
voices of several families, and how often she woke and how high her detector's peak went.

    python3 wake.py --serial emulator-5554 --persona silas --name Silas --near Sheila Cilla --others Nina Elio [--n 10]

Before anything is said, her active persona must be --persona (her panel's personas), else it stops: a table is
measured against the model that is loaded. Each word is said --n times (the name) or --n-others times (the rest) in
each --family, cycling its voices (the defaults: voices the v3 models were not trained on; lab/voice/README.md).
Prints a markdown table: word, kind, family, said, woke (kws, bare_name or an oww_peak hit), the peaks' median and
highest; then per kind. --json FILE keeps every phrase's line (say.py's). Silent in the room (mic.sh).
"""
import argparse, json, statistics, sys, time, urllib.request
import say as S

FAMILIES = {  # held out from the v3 wake-word training (each family's own voices)
    "kokoro": ["kokoro:af_river", "kokoro:am_echo", "kokoro:bf_lily", "kokoro:bm_lewis"],
    "espeak": ["espeak:en-us+m6", "espeak:en-gb+f4", "espeak:en-gb-scotland+f5", "espeak:en-029+m6"],
    "rhvoice": ["rhvoice:clb"],
    "paradee": ["paradee:bm_fable"],
    "piper": ["piper:any"],
}


def active(panel):
    s = json.load(urllib.request.urlopen(panel + "/api/state", timeout=10))
    return ((s.get("facts") or {}).get("personas") or {}).get("active")


def main():
    p = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    p.add_argument("--serial"); p.add_argument("--panel"); p.add_argument("--port", type=int, default=18790)
    p.add_argument("--persona", required=True); p.add_argument("--name", required=True)
    p.add_argument("--near", nargs="*", default=[]); p.add_argument("--others", nargs="*", default=[])
    p.add_argument("--family", nargs="*", default=["kokoro", "espeak", "rhvoice", "paradee"])
    p.add_argument("--n", type=int, default=10); p.add_argument("--n-others", type=int, default=3)
    p.add_argument("--gap", type=float, default=4.0); p.add_argument("--json")
    a = p.parse_args()
    panel = a.panel or (S.panel_of(a.serial, a.port) if a.serial else sys.exit("wake.py: --serial or --panel"))
    if (got := active(panel)) != a.persona:
        sys.exit(f"wake.py: her active persona is {got!r}, not {a.persona!r}: nothing said")
    ev = S.Events(panel)
    time.sleep(1)
    rows, lines = [], []
    words = [(a.name, "name", a.n)] + [(w, "near", a.n_others) for w in a.near] + [(w, "other name", a.n_others) for w in a.others]
    for w, kind, n in words:
        for fam in a.family:
            vs = FAMILIES[fam]
            res = []
            for i in range(n):
                voice = vs[i % len(vs)]
                # piper: a new speaker each time (no cache key of its own: the run's count makes one)
                text = w + "." if fam != "piper" else w + "." + " " * i
                evs = S.say(ev, S.clip(voice, text), a.gap)
                s = S.summary(evs)
                res.append(s)
                lines.append({"voice": voice, "text": w, "kind": kind, **s})
            peaks = [r["peak"] for r in res if r["peak"] is not None]
            rows.append((w, kind, fam, n, sum(r["woke"] for r in res), statistics.median(peaks) if peaks else None, max(peaks) if peaks else None, len(peaks)))
            print(f"  {w} / {fam}: {rows[-1][4]}/{n} woke", file=sys.stderr, flush=True)
    f = lambda x: "-" if x is None else f"{x:.2f}"
    print(f"| word | kind | family | said | woke | peak median | peak max | peaks seen |\n|---|---|---|---|---|---|---|---|")
    for w, kind, fam, n, woke, med, mx, seen in rows:
        print(f"| {w} | {kind} | {fam} | {n} | {woke} ({woke / n:.0%}) | {f(med)} | {f(mx)} | {seen} |")
    print("\n| kind | said | woke |\n|---|---|---|")
    for kind in ("name", "near", "other name"):
        k = [r for r in rows if r[1] == kind]
        if k:
            n, woke = sum(r[3] for r in k), sum(r[4] for r in k)
            print(f"| {kind} | {n} | {woke} ({woke / n:.0%}) |")
    if a.json:
        with open(a.json, "w") as o:
            for l in lines:
                o.write(json.dumps(l, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
