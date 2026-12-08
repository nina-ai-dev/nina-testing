// capture-state.mjs: a fixture of her panel's /api/state from a running Nina, with everything personal replaced by
// invented values (WhatsApp, backups, her screen's lines, names) and the times fixed. Review the output before
// committing it: this repository is public.
//
//   node scripts/capture-state.mjs [PANEL] > fixtures/state.json      (PANEL: http://127.0.0.1:8770)
const panel = process.argv[2] || "http://127.0.0.1:8770";
const s = await (await fetch(panel + "/api/state")).json();
const f = s.facts, st = f.settings;
const T = 1000, SINCE = "2026-12-08T09:00:00+02:00";
const zeroT = (o) => JSON.parse(JSON.stringify(o, (k, v) => (k === "t" ? T : k === "since" ? SINCE : v)));
const out = {
  status: { floor: "FREEu", awake: false, hearing: false, replying: false, speaking: false, mind: false, pending: 0, heeding: false, ears: "local" },
  prefs: s.prefs,
  choices: s.choices,
  facts: zeroT({
    persona: { ...f.persona, override: "" },
    personas: f.personas,
    surprises: { ev: "surprises", open: 3, unseen: 1 },
    narration: f.narration,
    view: { ev: "view", lines: [] },
    whatsapp: { ev: "whatsapp", linked: true, mode: "self", number: "+10000000000", chats: [{ name: "Test group", id: "1@g.us" }] },
    settings: {
      ...st,
      name: "",
      whatsapp: { linked: true, mode: "self", number: "+10000000000" },
      whatsapp_show: ["Test group"],
      backups: [{ name: "nina-20261207-2200.db", at: "2026-12-07T22:00:00+02:00", size: 1048576 }],
    },
  }),
};
out.prefs = { ...out.prefs, bubble_points: [[1, 3]] };
const m = out.facts.settings.market;
if (m) { // her marketplaces as the public one only; the premises' candidate devices invented
  m.marketplaces = (m.marketplaces || []).filter((x) => x.name === "nina-plugins").map((x) => ({ ...x, from: "https://github.com/nina-ai-dev/nina-plugins" }));
  m.available = (m.available || []).filter((x) => !/@nina-near-test$|@nina-local$/.test(x.id || ""));
  if (m.home) m.home.candidates = [ // the house's devices invented: a light, a sensor, a room, one left out
    { slot: "r1", room: "living room", kind: "room", entity: "living_room", name: "living room", status: "bound", device: "device1" },
    { slot: "r1", room: "living room", kind: "light", entity: "light.living_room_lamp", name: "living room lamp", status: "bound", device: "device2" },
    { slot: "r2", room: "kitchen", kind: "sensor", entity: "sensor.kitchen_temperature", name: "kitchen temperature", status: "bound", device: "device3" },
    { slot: "", room: "", kind: "sensor", entity: "sensor.backup_state", name: "backup state", status: "skipped", reason: "diagnostic", device: "device4" },
  ];
  for (const set of m.settings || []) for (const fl of set.fields || []) // its settings' values: none of this machine's
    fl.value = fl.kind === "secret" ? "" : fl.key === "list" ? "192.0.2.10=living room" : fl.key === "playlists" ? "Test=PLtest" : fl.default || "";
}
for (const p of out.facts.settings.plugins || []) // her playlist and album as test ones
  for (const row of p.cards?.home || []) for (const c of (Array.isArray(row[1]) ? row[1] : [row])) {
    if (c[1]?.videos?.playlist) c[1].videos.playlist = "PLtest";
    if (c[1]?.photos?.album) c[1].photos.album = "Test album";
  }
out.facts.settings.dnd = { spans: [{ from: "22:00", to: "07:00" }] };
// her personas: Nina only (the others here are this machine's own, from a local marketplace)
const ps = out.facts.personas;
if (ps?.list) { ps.list = ps.list.filter((x) => x.name === "nina"); ps.active = "nina"; }
if (m?.installed) m.installed = m.installed.filter((x) => x.marketplace === "nina-plugins");
process.stdout.write(JSON.stringify(out, null, 1) + "\n");
