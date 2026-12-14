// unit.mjs: her screens' own unit tests (nina-kiosk ha-ui/test/*.test.mjs: node --test on fake windows), run from here so one
// command checks her screens at each step: npm run test:unit
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { paths } from "../fake/paths.mjs";

const www = paths().www;
const dir = www && path.resolve(www, "..", "..", "test");
if (!dir || !fs.existsSync(dir)) { console.error("nina-kiosk's ha-ui/test not found (NINA_WWW: nina-kiosk's ha-ui/www/nina)"); process.exit(2); }
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".test.mjs")).map((f) => path.join(dir, f));
const r = spawnSync(process.execPath, ["--test", ...files], { stdio: "inherit" });
process.exit(r.status ?? 1);
