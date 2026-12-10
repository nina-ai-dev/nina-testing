"""judge.py: her rules' answer to a plugin's deeds (the procedural regression of plugins.mjs).

    METIS_PY judge.py NARRATIVES IN.json OUT.json

IN: {"deeds": [[deed, class], ...], "sequence": [[deed, class, role], ...]}. Each deed is asked of the director once as
each role (ontology/agency/facts.llp's: owner, member, guest, nina, service, standing), alone, in a fresh director:
asked(D,K) asker(R), as nina-live asks it when a plugin's tool is called (ontology/INTEGRATION-TESTS.md, level 2).
The sequence is asked in order of ONE director, its memory carried from beat to beat (a group's evening).
OUT: {"roles": {"D(K)": {"R": answer}}, "sequence": [answer, ...]}, an answer being go, held, doubted, turned_away or
none (nothing concluded: no rule of hers applies), or error: why. Needs metis (metis-agent's Python) and metisc.
"""
import json
import sys
from pathlib import Path

ROLES = ("owner", "member", "guest", "nina", "service", "standing")


def answer(after):
    names = {a.split("(")[0] for a in after}
    if "turned_away" in names:
        return "turned_away"
    if "go" in names:
        return "go"
    if "held" in names:
        return "doubted" if "doubt" in names else "held"
    return "none"


def main(narratives, src, dst):
    sys.path.insert(0, str(Path(narratives) / "sitl"))
    import ontology_feed as of  # noqa: E402  (nina-narratives sitl: the director the SITL drives)

    program = Path(narratives) / "devices/director/director.llp"
    want = json.loads(Path(src).read_text())

    def ask(director, deed, cls, role):
        try:
            _, after = director.beat(["asked(%s,%s)" % (deed, cls), "asker(%s)" % role])
            return answer(after)
        except of.DirectorFailed as e:
            return "error: %s" % str(e)[:120]

    roles = {}
    for deed, cls in want.get("deeds", []):
        roles["%s(%s)" % (deed, cls)] = {r: ask(of.Director(program), deed, cls, r) for r in ROLES}
    one = of.Director(program)
    seq = [ask(one, d, k, r) for d, k, r in want.get("sequence", [])]
    Path(dst).write_text(json.dumps({"roles": roles, "sequence": seq}, indent=1, sort_keys=True) + "\n")


if __name__ == "__main__":
    main(*sys.argv[1:4])
