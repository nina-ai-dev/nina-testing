# The plugins' tests

Two levels, both against the marketplace as it is (nina-plugins `.nina-plugin/marketplace.json`: each plugin at the
commit it is listed with), both judged by her rules.

    npm run test:plugin [-- NAME ...]     # component: each plugin alone
    npm run test:group  [-- GROUP ...]    # component integration: the plugins of one area together

**A plugin alone** (`scripts/plugins.mjs plugin`):
1. its manifest is the one the marketplace lists (name, version);
2. its tools are tied to her ontology (nina-narratives `ontology/providers.py --strict`);
3. its own tests: its Go tests (`METIS_RT` for those built on Metis), else its repository's certification
   (`certify.sh`); with `--their-ci`, what its repository's CI said of that very commit instead;
4. what Nina reads of it, for a plugin that is data, not code: a persona (persona.yaml, its face's frames, its
   temperament's moods each one of the house's eight kinds, its wake model and threshold, CREDIT.md), a rules bundle
   (every file its manifest names, every `include` inside the bundle, the plugins it binds in the marketplace; its rules
   compile only inside her composition: nina-live's image build), app data (nina-android's intents: each one fills in
   only its own arguments; its card's script parses);
5. **her rules' answers** (the procedural regression): every deed it is tied to, asked of the director (nina-narratives
   `devices/director/director.llp`, as the SITL runs it: `scripts/judge.py`) as each role (owner, member, guest,
   nina, service, standing), compared with `plugins/judged/NAME.json`.

**A group** (`plugins/groups.yaml`; `scripts/plugins.mjs group`): each of its plugins alone; their ties together; no
tool name twice (Nina's own `nina_*` host tools aside); each operation of its ontology field reached by one of its
plugins (a read, or the same deed on the same class); its own suite (the desk's: `npm run test:desk`); and her rules
asked the group's deeds in order of ONE director, its memory carried (an evening: as the owner, a guest, Nina herself),
compared with `plugins/groups/GROUP.json`.

| group | plugins | field |
|---|---|---|
| house | household, home-assistant, tuya, prana, host | (none yet: the qualities of a place) |
| provisioning | kitchen, google-services | provisioning |
| office | office-worker, travel | travel (its scenarios: office-worker's certify.sh) |
| desk | google-services, feeds, search | desk (its suite: desk/suite.yaml) |
| channels | communication, nina-android | |
| personas | persona-elio, -juliette, -silas, -solenne, -teodor | |

**When her rules change** (a new deed, class or fact in nina-narratives): the run fails, listing each answer that
moved (`remove(feed).guest: turned_away -> go`). Read each change; if it is meant, `--update` records it, and the diff
of `plugins/judged/` and `plugins/groups/` goes in the commit. Never record an answer you have not read.

**Checkouts**: `NINA_PLUGINS` (default `../nina-plugins`), `NINA_NARRATIVES` (`../nina-narratives`), `PLUGIN_CACHE`
(`.plugins`: each plugin's repository, fetched and checked out at the marketplace's commit), `METIS_PY` (metis-agent's
Python) and `METISC` for the director, `PYTHON` with PyYAML for nina-narratives' checks. `--no-unit` skips the plugins'
own tests, `--no-judge` her rules (both say so in the report). CI: `.github/workflows/plugins.yml`, daily as well.
