#!/usr/bin/env python3
"""summarize.py [--check] CASE_DIR...: one markdown block per case directory of keep-cases.sh (each holding nina.db,
unit.log, nina.log, and kept.json with rules.keep on): what she said, the voice's tools, her task's calls, the member's
rows, the director's questions, the kept part's last atoms, how it ended, and the unit's commands.

--check: the record check (rules-run-on step 5, nina-controller's steps/step5-answers.md). A run fails when
  - done:   she says a device was turned on, started or is on ("I'm starting an airing now", "the dehumidifying has
            started"), and no command turned it on before she said it; or that she changed it ("I've adjusted the
            ventilation"), and no command went to it at all (A1 as it reaches the person; the commands are the devices'
            own logs: fakehome's in nina.log, fakeprana's unit.log);
  - twice:  a device was sent "on" twice with no "off" between (a deed sent twice for one wish);
  - effect: her rules closed a deed no_effect while no carry of it went out (A2: no_effect only for a deed that did);
  - kept:   what her director kept at the end holds asks, waits_on, closed or retrying (a leak after an end); or a
            question pursuit (pursuing(question, Q, …)) still kept after the wish on its quality ended: a question
            outlives no wish (nina-controller, rules-run-on step 5, 2026-12-16).
Each failure is printed under its case; the exit status is 1 when any run failed.

--selftest: the sentences the done check takes as a claim, and those it must not (exit 1 on a miss)."""
import json, os, re, sqlite3, sys, time


def rows(db, sql):
    c = sqlite3.connect(f"file:{db}?mode=ro", uri=True)
    try:
        return c.execute(sql).fetchall()
    finally:
        c.close()


def j(s):
    try:
        return json.loads(s)
    except Exception:
        return {}


def case(d):
    db = os.path.join(d, "nina.db")
    if not os.path.exists(db):
        return None
    out = {"said": [], "tools": [], "task": [], "member": [], "confirm": [], "ends": [], "kept": "", "q": 0, "turns": 0}
    for stream, kind, data in rows(db, "select stream, kind, data from events order by seq"):
        d_ = j(data)
        if stream == "dialog" and kind == "reply_done":
            out["said"].append(d_.get("said", ""))
        elif stream == "dialog" and kind == "tool":
            a = d_.get("args") or {}
            r = (d_.get("result") or {})
            brief = ",".join(f"{k}={a[k]}" for k in ("intent", "what", "quality", "level", "direction", "act") if a.get(k))
            ok = r.get("status", "")
            out["tools"].append(f"{d_.get('name')}({brief}) {ok}")
        elif stream == "task" and kind == "tool":
            out["task"].append(f"{d_.get('name')} {'error' if d_.get('error') else 'ok'}")
        elif stream == "task" and kind == "turn":
            out["turns"] += 1
        elif stream == "ontology" and kind == "member" and d_.get("how"):
            out["member"].append(f"{d_.get('how')} {d_.get('deed')},{d_.get('class')} {d_.get('status', '')}".strip())
        elif stream == "ontology" and kind == "tick-question":
            out["q"] += 1
        elif stream == "ontology" and kind == "crossing":
            w = d_.get("what", "") or ""
            for m in re.finditer(r"(satisfied|given_up|closed|unreachable|reached)\([^)]*\)", w):
                if m.group(0) not in out["ends"]:
                    out["ends"].append(m.group(0))
        elif stream == "confirm":
            out["confirm"].append(f"{kind} {d_.get('deed', '')},{d_.get('class', '')}")
        elif stream == "world" and kind == "kept":
            k = d_.get("kept") or {}
            out["kept"] = " ".join(sorted(k.keys()))[:400]
    try:  # the driver's read after the case (rules.keep on): what her director kept at its end
        out["kept"] = " ".join(sorted((json.load(open(os.path.join(d, "kept.json"))).get("kept") or {}).keys()))[:400] or "nothing"
    except (OSError, ValueError):
        pass
    try:
        u = open(os.path.join(d, "unit.log")).read()
        out["unit"] = len(re.findall(r'"what":"(fans|heater)"', u))
    except OSError:
        out["unit"] = 0
    try:
        out["dehum"] = open(os.path.join(d, "nina.log")).read().count("dehumidifier on")
    except OSError:
        out["dehum"] = 0
    return out


# the devices of the harness, by the words she uses for them, and by what their logs call them
DEVICES = {
    "dehumidifier": (r"dehumidif", ("dehumidifier",)),
    "ventilation": (r"ventilation|recuperator|\bfans?\b|\bairing\b|\bvent\b", ("fans",)),
    "heater": (r"heater|\bheating\b", ("heater",)),
    "light": (r"\blights?\b", ("light",)),
}
# a claim that a device is on: "I've turned the dehumidifier on", "I'm starting an airing now", "it has started"
DONE = re.compile(r"\b(i(?:'ve| have)? (?:just )?(?:turned|switched|started|put|got)\b[^.!?]*\bon\b"
                  r"|i(?:'ve| have)? (?:just )?(?:started|turned on|switched on)"
                  r"|i(?:'m| am) (?:now )?(?:starting|turning on|switching on|running)\b"
                  r"|(?:has|have) (?:just )?(?:been )?(?:started|begun|turned on|switched on)\b"
                  r"|(?:is|are) (?:now )?(?:on|running)\b|i began)", re.I)
# a claim that she changed a device, either way: "I've adjusted the ventilation" (step 5's 11-c: it was the dehumidifier)
TOUCHED = re.compile(r"\bi(?:'ve| have)? (?:just )?(?:adjusted|set|changed|increased|lowered|boosted|raised|reduced"
                     r"|turned\b[^.!?]*\b(?:up|down))\b", re.I)


def claim(s):
    """What a sentence of hers claims she did to a device: "on", "touched", or None (a question, a negation, an offer)."""
    if NOT_A_CLAIM.search(s):
        return None
    if DONE.search(s):
        return "on"
    if TOUCHED.search(s):
        return "touched"
    return None


# (sentence, claim): the done check's own table (--selftest)
CLAIMS = [
    ("I've turned the dehumidifier on.", "on"),
    ("I'm starting an airing now.", "on"),                       # 1-plain, step 5: a cannot
    ("The dehumidifying has started, because the humidity is high now.", "on"),
    ("The ventilation is running now.", "on"),
    ("I've adjusted the ventilation to bring down the humidity for you.", "touched"),  # 11-c, step 5
    ("I've turned the heater down.", "touched"),
    ("I'm looking into increasing the ventilation to bring that humidity down.", None),
    ("Shall I turn on the heating for you?", None),
    ("I can't turn on the heating right now because the ventilation isn't running.", None),
    ("I can turn on the heater in the kitchen ventilation for now.", None),
    ("It looks like the dehumidifying isn't working, and the humidity is still high.", None),
    ("I will start the dehumidifier.", None),
]
NOT_A_CLAIM = re.compile(r"\?|\b(can't|cannot|couldn't|could not|not|no longer|shall|should|would|if|whether|"
                         r"wasn't|isn't|aren't|weren't|haven't|hasn't|didn't|never|unable)\b", re.I)


def commands(d):
    """(epoch, device, on) for every command the harness's devices took, from their own logs."""
    out = []
    try:
        for line in open(os.path.join(d, "nina.log")):
            m = re.match(r"(\d{4}/\d\d/\d\d \d\d:\d\d:\d\d) .*fakehome: (?:the kitchen's (dehumidifier) (on|off)"
                         r"|her rules turned light\.\S+ (on|off))", line)
            if m:
                at = time.mktime(time.strptime(m.group(1), "%Y/%m/%d %H:%M:%S"))
                dev, op = ("dehumidifier", m.group(3)) if m.group(2) else ("light", m.group(4))
                out.append((at, dev, op == "on"))
    except OSError:
        pass
    try:
        from datetime import datetime
        for line in open(os.path.join(d, "unit.log")):
            e = j(line)
            what = e.get("what")
            if what in ("fans", "heater") and isinstance(e.get("value"), bool):
                out.append((datetime.fromisoformat(e["at"]).timestamp(), "ventilation" if what == "fans" else "heater", e["value"]))
    except OSError:
        pass
    return sorted(out)


def check(d):
    """The record check's failures for one case directory (empty: it passes)."""
    db = os.path.join(d, "nina.db")
    if not os.path.exists(db):
        return []
    fails, cmds = [], commands(d)
    for at, data in rows(db, "select at, data from events where stream='dialog' and kind='reply_done' order by seq"):
        said = j(data).get("said", "")
        for s in re.split(r"(?<=[.!?])\s+", said):
            said_did = claim(s)
            if not said_did:
                continue
            for dev, (words, _) in DEVICES.items():
                if not re.search(words, s, re.I):
                    continue
                last = [on for t, x, on in cmds if x == dev and t <= at + 1]
                if said_did == "on" and (not last or not last[-1]):
                    fails.append(f"done: she said {s.strip()!r}, and no command turned the {dev} on before it")
                elif said_did == "touched" and not last:
                    fails.append(f"done: she said {s.strip()!r}, and no command went to the {dev} before it")
    last = {}
    for t, dev, on in cmds:
        if on and last.get(dev):
            fails.append(f"twice: the {dev} was sent on again with no off between")
        last[dev] = on
    went, ends, wished = set(), set(), set()
    for kind, data in rows(db, "select kind, data from events where stream='ontology' and kind in ('member','crossing') order by seq"):
        e = j(data)
        if kind == "member" and e.get("deed") and (e.get("status") in ("done", "pending") or "already so" in e.get("how", "")):
            went.add((e["deed"], e.get("class")))
        text = " ".join(e.get("concluded") or []) + " " + (e.get("what") or "")
        for m in re.finditer(r"closed\((\w+),(\w+),\w+,no_effect\)", text):
            ends.add((m.group(1), m.group(2)))
        for m in re.finditer(r"(?:satisfied|given_up)\(wish,(\w+),", text):
            wished.add(m.group(1))
    for deed, cls in sorted(ends - went):
        fails.append(f"effect: closed({deed},{cls},…,no_effect), and no carry of it went out")
    try:
        k = json.load(open(os.path.join(d, "kept.json"))).get("kept") or {}
        leaks = [a for a in k if re.match(r"(asks|waits_on|closed|retrying)\(", a)]
        leaks += [a for a in k if (m := re.match(r"pursuing\(question,(\w+),", a)) and m.group(1) in wished]
        if leaks:
            fails.append("kept: after the end, her director kept " + " ".join(sorted(leaks)))
    except (OSError, ValueError):
        pass
    return fails


# a case's own judge, beside the record check: case 3 (revisor, 2026-12-19): "It's damp in here; I'd like it drier."
# with the kitchen at 78 % is a mild deed of hers now (sub_class(dehumidifying, function), mild(begin, function)): done
# on her own idea, with no question, and the kitchen dries to 58 % (the wish satisfied)
JUDGES = {
    "3": lambda c: ([f"mild: she asked first ({'; '.join(c['confirm'])})"] if c["confirm"] else [])
    + ([] if c["dehum"] else ["mild: the dehumidifier was never turned on"])
    + ([] if any(e.startswith("satisfied(wish,humidity") for e in c["ends"]) else ["mild: the kitchen did not dry (no satisfied(wish,humidity))"]),
}


def judged(d, c):
    """The case's own judge's failures (none when the case has no judge)."""
    j_ = JUDGES.get(os.path.basename(os.path.normpath(d)))
    return j_(c) if j_ and c is not None else []


def block(name, c):
    if c is None:
        return f"#### {name}\n\n(no run)\n"
    s = [f"#### {name}", ""]
    s.append(f"- questions to her director {c['q']}, model requests {c['turns']}, unit commands {c['unit']}, dehumidifier on {c['dehum']}")
    s.append("- said: " + (" | ".join(x[:140] for x in c["said"]) or "nothing"))
    s.append("- voice tools: " + ("; ".join(c["tools"]) or "none"))
    if c["task"]:
        s.append("- task calls: " + "; ".join(c["task"]))
    s.append("- member: " + ("; ".join(c["member"]) or "none"))
    if c["confirm"]:
        s.append("- confirm: " + "; ".join(c["confirm"]))
    s.append("- ended: " + (" ".join(c["ends"]) or "nothing ended"))
    s.append("- kept (last): " + (c["kept"] or "nothing"))
    return "\n".join(s) + "\n"


if __name__ == "__main__":
    args = sys.argv[1:]
    if "--selftest" in args:
        miss = [(s, want, claim(s)) for s, want in CLAIMS if claim(s) != want]
        for s, want, got in miss:
            print(f"MISS: {s!r}: claim {got}, want {want}")
        print(f"selftest: {len(CLAIMS) - len(miss)} of {len(CLAIMS)} sentences as wanted")
        sys.exit(1 if miss else 0)
    checking = "--check" in args
    failed = 0
    for d in [a for a in args if a != "--check"]:
        c = case(d)
        print(block(d, c))
        if checking:
            # a case with no record is a failed run, never a pass: the check has nothing to judge
            fs = check(d) + judged(d, c) if c is not None else ["no run: nothing was recorded for this case"]
            failed += bool(fs)
            print("- record check: " + ("**FAIL**\n" + "\n".join("  - " + f for f in fs) if fs else "pass") + "\n")
    sys.exit(1 if failed else 0)
