# The WhatsApp lab (two Ninas, one test group)

Layer 4 of the communication tests (subject s-d94b4fc0). It runs **on demand only, never in CI**: it needs two
running Ninas, each a linked device of a real WhatsApp number, and someone to send.

- **pero**: a Nina on a number of her own (her names "Nina"). Panel `LAB_PERO`, default `http://127.0.0.1:18781`.
- **lib**: a Nina on the person's own number (secretary mode: its names are theirs). Panel `LAB_LIB`, default
  `http://127.0.0.1:18782`.
- Both are in one test group, `LAB_GROUP` (default "Pero Theia"), and show only that group.

## Running it

```
adb -s emulator-5558 forward tcp:18781 tcp:8770     # pero's panel
adb -s emulator-5560 forward tcp:18782 tcp:8770     # lib's panel
node lab/whatsapp/lab.mjs preflight
node lab/whatsapp/lab.mjs run L2 L3 L7              # or: run all [--allow-dm] [--lib-serial emulator-5560]
node --test lab/whatsapp/lab.test.mjs               # the lab's own checks, without a device
```

The AVDs start with `-no-snapshot-load -feature -Vulkan`. They have no WhatsApp app: each Nina Pocket there is a
companion of a phone elsewhere.

## Who sends

No Nina can send a raw message. Her panel offers plugin calls only under `/ui/`. Her own sends also carry her mark,
which the other Nina never answers. So the sender is a third WhatsApp: pero's number's WhatsApp Web, in a browser.
Each scenario prints what to send (also into `runs/<run>/send.txt`) and waits until the message arrives on a
panel. A person or an agent with the browser (claude-in-chrome) types it into the group.

On pero, these messages are "me": they come from her own account, with a sender. Her own answers are "me" with no
sender, and only those count as hers.

## Safety

The preflight runs before anything is sent, and any other state aborts the run:

- both panels answer and the WhatsApp plugin is attached;
- each shows exactly one chat, the test group;
- pero answers;
- lib's answering is **off**;
- lib has a name to be called by.

lib's answering is turned on only for the scenarios that need it. It is turned off again when the run ends, however
it ends (Ctrl-C included), and the turn-off is verified. If it cannot be verified, the run says so: turn it off by
hand.

Messages go only into the test group. L4 is the exception: it sends a direct message to lib's number, so it runs
only with `--allow-dm`. L8 restarts lib's app, so it runs only with `--lib-serial`.

Nothing personal is written in the repo. lib's name (the person's) is read from its settings at run time. Raw events
stay in `runs/` (git-ignored). The report in `reports/<run>.md` has numbers, message ids and lib's names redacted.
The panels' event streams are read again by themselves when her app restarts (L8, or a new build installed during
a run).

## Scenarios

| | what it checks |
|---|---|
| L2 | lib named in the group: answered once there, under the account's name; no consent question after the fact; pero silent |
| L3 | a message naming no one: kept by both, answered by neither |
| L4 | a direct message to lib's number: answered there once (`--allow-dm`) |
| L5 | a burst of 5 in 3 s: all kept in order, each taken up (asked or queued), not throttled, 1–5 answers |
| L6 | a persona (Elio) on the person's number: "Elio, …" not answered there; their name answered under the account's name |
| L7 | answering off: kept, not answered; on again: answered |
| L8 | lib's app restarted while it answers: at most one answer, answering kept, answers after (`--lib-serial`) |
| L9 | 6 named messages 20 s apart: 6 answers; latencies |

Latency runs from the message's arrival at her panel to her answer's. Each surprise becomes a case in layers 1–3
(the plugin's moduletest, nina-live's chat tests, her rules' traces).
