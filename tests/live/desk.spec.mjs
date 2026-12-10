// The desk on a running Nina (plugin-desk, s-72d06f8e; the user, 2026-12-10): its plugins installed are ready, at the
// versions desk/suite.yaml names or later. Read only: no tool is called here (a deed would change the person's
// calendar or Drive, and an invitation mails people); the tools' own checks are the unit tests (npm run test:desk).
import fs from "node:fs";
import YAML from "yaml";
import { test, expect, state } from "./live.mjs";

const suite = YAML.parse(fs.readFileSync(new URL("../../desk/suite.yaml", import.meta.url), "utf8"));
const newer = (have, want) => {
  const a = String(have).split(".").map(Number), b = String(want).split(".").map(Number);
  for (let k = 0; k < 3; k++) if ((a[k] || 0) !== (b[k] || 0)) return (a[k] || 0) > (b[k] || 0);
  return true;
};

for (const [name, s] of Object.entries(suite.plugins)) {
  test(`the desk's ${name} plugin is ready, ${s.version} or later`, async () => {
    const installed = (await state()).facts?.settings?.market?.installed || [];
    const p = installed.find((x) => x.name === name);
    test.skip(!p, `the ${name} plugin is not installed here`);
    expect(p.state, `${name}'s state`).toBe("ready");
    expect(newer(p.version, s.version), `${name} ${p.version}: ${s.version} or later`).toBe(true);
  });
}
