#!/usr/bin/env bash
# hrnet-front-8-react-table.sh — react-ts-tab-lib s'appelle désormais @zarakeye/react-table.
# Changent : l'import du tableau, le chemin @source de Tailwind, le README et les dépendances.
#
# À déposer à la racine du dépôt hrnet (le front) sur le Mac, après « git pull », une fois la 2.0.2
# publiée sur npm, et lancer :   bash hrnet-front-8-react-table.sh
# Vérification : installation, npm run build, puis commit. Rien n'est poussé.
# HRNET_APPLY_ONLY=1 : modifications du code seulement.
set -euo pipefail
cd "$(dirname "$0")"

OLD=react-ts-tab-lib
NEW=@zarakeye/react-table
VERSION=${REACT_TABLE_VERSION:-2.0.2}
[ -f src/app/api/employee.api.ts ] || { echo "✗ à lancer à la racine du dépôt hrnet (le front)"; exit 1; }
if grep -q "\"$NEW\"" package.json; then echo "✔ déjà appliqué"; exit 0; fi
pending=$(git status --porcelain --untracked-files=no | wc -l | tr -d ' ')
[ "$pending" = 0 ] || { echo "✗ $pending fichier(s) suivi(s) modifié(s) : committe-les ou annule-les d'abord"; exit 1; }
[ -n "$(npm view "$NEW@$VERSION" version 2>/dev/null)" ] || { echo "✗ $NEW $VERSION n'est pas encore sur npm : publie-la d'abord (npm publish --access public)"; exit 1; }

python3 - "$OLD" "$NEW" "$VERSION" package.json src README.md <<'PY' || { git checkout -q -- .; echo "✗ renommage impossible, rien n'est changé"; exit 1; }
import json, subprocess, sys
OLD, NEW, VERSION, pkg_path, *scope = sys.argv[1:]
files = subprocess.run(["git", "grep", "-lz", OLD, "--", *scope], capture_output=True, text=True, check=True).stdout.split("\0")[:-1]
for path in files:
    s = open(path, encoding="utf-8").read()
    # L'adresse GitHub ne porte pas le « @zarakeye/ » du paquet : on la traite d'abord.
    s = s.replace("github.com/zarakeye/" + OLD, "github.com/" + NEW[1:]).replace(OLD, NEW)
    open(path, "w", encoding="utf-8").write(s)
raw = open(pkg_path, encoding="utf-8").read()
pkg = json.loads(raw)
deps = pkg["dependencies"]
assert deps.pop(OLD, None), pkg_path
deps[NEW] = "^" + VERSION
pkg["dependencies"] = dict(sorted(deps.items()))
open(pkg_path, "w", encoding="utf-8").write(json.dumps(pkg, indent=2, ensure_ascii=False) + ("\n" if raw.endswith("\n") else ""))
print(f"✔ {len(files)} fichiers renommés, et {pkg_path}")
PY
[ "${HRNET_APPLY_ONLY:-0}" = "1" ] && { echo "HRNET_APPLY_ONLY : ni installation, ni build, ni commit"; exit 0; }

if ! { npm install --no-audit --no-fund && npm run build; } > /tmp/hrnet-front-build.log 2>&1; then
  echo "✗ installation ou build en échec :"; grep -E -i 'error' /tmp/hrnet-front-build.log | head -10 || true
  git checkout -q -- .; npm ci --no-audit --no-fund >/dev/null 2>&1 || true
  echo "↩ tout est remis comme avant"; exit 1
fi
echo "✔ build avec $NEW $(node -p "require('./node_modules/$NEW/package.json').version")"
git add -u
git commit -q -m "react-ts-tab-lib devient @zarakeye/react-table"
echo "✔ commit : $(git log -1 --format='%h %s')"
echo "  ensuite : git push ; puis sur le serveur : bash deploy-front.sh hrnet"