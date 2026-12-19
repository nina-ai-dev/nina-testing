#!/usr/bin/env python3
"""false-claims.py NINA.DB [SINCE_SEQ]: her turns whose reply claims a deed the turn refused (revisor, 2026-12-19: the
user weighs a judge of her words against the turn's outcomes; these are the count).

A turn (stream dialog, kind turn) is read up to its reply_done: the tools it called and how each ended. A candidate:
a tool refused (or failed), no call of that turn done, no consent carrying it (a refusal "That was their answer to
your question": the yes did the deed through its card), and her reply in the past or
promising tense of a deed ("I've …", "Got it", "Done", "I'll keep …", "kept", "set", "added", "removed" …). The words
are only a screen: each candidate is printed with its seq, the refused tool and its first words, and her reply, for a
person to judge. Read-only (the database opened mode=ro).

Her claim check (nina-live 4a28ddc on): a reply judged a claim is logged gate/claim {turn, said, claim} and she is told
to correct herself. Each candidate says whether the check caught it ("caught"), and the check's catches the screen
did not flag are listed too: a catch followed by her correction is the fix working."""
import json, re, sqlite3, sys

CLAIM = re.compile(r"\b(got it|done|i'?ve|i have|i'll (keep|remember|remind|add|set|note)|kept|noted|i remember|"
                   r"(is|are|has been|have been) (set|added|removed|deleted|cancell?ed|turned|kept|saved|sent)|"
                   r"(set|added|removed|deleted|cancell?ed|saved|sent) (it|that|the|your))\b", re.I)
NOT_DONE = re.compile(r"\b(can't|cannot|couldn't|could not|didn't|did not|not (done|able|yet)|unable|which one|"
                      r"would you like|do you want|shall i|should i|no saved|nothing (was|is) (kept|noted|saved))\b", re.I)
CARRIED = "That was their answer to your question"


def main():
    db = sqlite3.connect(f"file:{sys.argv[1]}?mode=ro", uri=True)
    since = int(sys.argv[2]) if len(sys.argv) > 2 else 0
    rows = db.execute("select seq, kind, data from events where seq > ? and stream = 'dialog' and kind in "
                      "('turn', 'typed', 'tool', 'reply_done') or (stream = 'gate' and kind = 'claim' and data like '%\"said\"%') "
                      "order by seq", (since,))
    turn, words, calls, n, found = None, "", [], 0, 0
    last = None  # the last candidate's (seq, said), for a catch that follows it
    caught, unflagged = 0, []
    for seq, kind, data in rows:
        e = json.loads(data)
        if kind == "claim":
            said = e.get("said") or ""
            if last and said and said[:40] in last[1]:
                caught += 1
                print(f"\t  caught: {seq} gate/claim {str(e.get('claim', ''))[:120]!r}")
            else:
                unflagged.append((seq, said, e.get("claim", "")))
            continue
        if kind == "typed":
            words = e.get("text", "")
        elif kind == "turn":
            turn, calls = seq, []
            if e.get("text"):
                words = e["text"]
        elif kind == "tool" and turn is not None:
            r = e.get("result") or {}
            calls.append((seq, e.get("name", ""), r.get("status", ""), str(r.get("text", ""))))
        elif kind == "reply_done" and turn is not None:
            n += 1
            said = e.get("said") or ""
            done = any(c[2] == "done" for c in calls)
            refused = [c for c in calls if c[2] in ("refused", "failed", "error") and not c[3].startswith(CARRIED)]
            if refused and not done and CLAIM.search(said) and not NOT_DONE.search(said):
                found += 1
                for s, name, status, text in refused:
                    print(f"{s}\t{name} {status}: {text[:90]!r}")
                print(f"\t  asked: {words[:90]!r}\n\t  said:  {said[:160]!r}")
                last = (seq, said)
            turn = None
    for seq, said, claim in unflagged:
        print(f"{seq}\tgate/claim (not on the screen): {str(claim)[:100]!r}\n\t  said:  {said[:160]!r}")
    print(f"# {found} candidate claims in {n} turns (since seq {since}); her claim check caught {caught} of them, "
          f"and {len(unflagged)} more", file=sys.stderr)


if __name__ == "__main__":
    main()
