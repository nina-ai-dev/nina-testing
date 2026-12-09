// paths.mjs: where her screens' files are, for the fake panel. Each from its environment variable, else the first
// that exists of the usual places (a checkout beside this one, a Nina machine's own).
//
//   NINA_WWW           acasa's ha-ui/www/nina (her screens: shell.html, side.html, the cards)
//   NINA_PLUGINS_WEB   a folder of her plugins' web folders, one per plugin name (a Nina's plugins-web)
//   NINA_PERSONAS_WEB  her personas' faces (a Nina's personas-web); none: her own face only
//   NINA_POCKET        a nina-pocket checkout (Nina Pocket, the Android app): its own plugin's card (plugin/web), for the
//                      phone project
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const home = os.homedir();
const first = (env, ...c) => process.env[env] || c.find((d) => d && fs.existsSync(d)) || "";

export function paths() {
  return {
    www: first("NINA_WWW", path.join(repo, "..", "acasa", "ha-ui", "www", "nina"), path.join(home, "repo", "acasa", "ha-ui", "www", "nina")),
    pluginsWeb: first("NINA_PLUGINS_WEB", path.join(home, ".local", "share", "nina", "plugins-web")),
    personasWeb: first("NINA_PERSONAS_WEB", path.join(home, ".local", "share", "nina", "personas-web")),
    pocketWeb: (() => { const p = first("NINA_POCKET", path.join(repo, "..", "nina-pocket"), path.join(home, "repo", "nina-pocket")); return p ? path.join(p, "plugin", "web") : ""; })(),
  };
}
