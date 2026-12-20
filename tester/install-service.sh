#!/usr/bin/env bash
# Install the tester as a user service on this machine (tester/SERVICE.md): nina-tester.service, running
# tester/service.mjs from this checkout. Its settings live outside the repository, in ~/.config/nina-tester/env:
#   TESTER_OLLAMA=http://MODEL-HOST:PORT     the tester's model server (required)
#   TESTER_MODEL=qwen3.5:9b                  optional
#   TESTER_AVD=emulator-5580                 the tester's own lab emulator
#   TESTER_HOST_PANEL=http://127.0.0.1:PORT  optional: a harness on this machine (target host)
#   TESTER_TARGETS=pocket                    pocket, host, or both
# Then: systemctl --user enable --now nina-tester; journalctl --user -u nina-tester -f
set -euo pipefail
repo=$(cd "$(dirname "$0")/.." && pwd)
node=$(command -v node)
env="$HOME/.config/nina-tester/env"
mkdir -p "$(dirname "$env")" "$HOME/.config/systemd/user"
[ -f "$env" ] || { printf 'TESTER_OLLAMA=\nTESTER_TARGETS=pocket\n' > "$env"; chmod 600 "$env"; echo "wrote $env: set TESTER_OLLAMA in it"; }
cat > "$HOME/.config/systemd/user/nina-tester.service" <<UNIT
[Unit]
Description=Nina's local-model tester (nina-testing tester/service.mjs): asks on the agent-bus, the watcher, nightly
After=network-online.target

[Service]
WorkingDirectory=$repo
EnvironmentFile=$env
Environment=PATH=$(dirname "$node"):/usr/local/bin:/usr/bin:/bin
ExecStart=$node $repo/tester/service.mjs
Restart=on-failure
RestartSec=30

[Install]
WantedBy=default.target
UNIT
systemctl --user daemon-reload
echo "installed nina-tester.service (repo $repo)"
