# Findings: the suite's failing turns, for her rules' own tests

Each run that has a failing case writes `STAMP.jsonl` here (`lifecycle-STAMP.jsonl` for lifecycle's Q5). The first
line (`kind: "nina"`) says which Nina it came from. Each line after it (`kind: "finding"`) is one failing turn:
- the case;
- where it ran, the build and her image;
- the person's exact words;
- every tool call of that turn, its args verbatim, with its result and her gate's verdict;
- her reply;
- what the case wanted.

The format and the rules are in `scripts/findings.mjs`; its tests are `npm run test:findings`. Only lab or throwaway
Ninas write here (an emulator, the invented desk, or `RELEASE_LAB=1`), never the house's. nina-controller turns
these into SITL scenarios in nina-narratives, and the fixes go into her rules.
