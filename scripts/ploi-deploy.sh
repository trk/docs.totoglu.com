#!/usr/bin/env bash
set -euo pipefail

# Atomic production build script for Ploi auto-deploy (https://docs.totoglu.com)
# Works both on standalone Ploi checkouts (trk/docs.totoglu.com) and local workbench builds.

# Load NVM / fnm / Volta if installed on the Ploi server
if [ -s "${HOME}/.nvm/nvm.sh" ]; then
  # shellcheck disable=SC1091
  . "${HOME}/.nvm/nvm.sh"
  if [ -f .nvmrc ]; then
    nvm use --silent || true
  fi
elif [ -d "${HOME}/.local/share/fnm" ]; then
  export PATH="${HOME}/.local/share/fnm:${PATH}"
  eval "$(fnm env --use-on-cd 2>/dev/null || true)"
elif [ -d "${HOME}/.volta/bin" ]; then
  export PATH="${HOME}/.volta/bin:${PATH}"
fi

# Verify Node >= 22.23.4 (required by Astro 7)
node -e '
const [maj, min, pat] = process.versions.node.split(".").map(Number);
const ok = maj > 22 || (maj === 22 && (min > 23 || (min === 23 && pat >= 4)));
if (!ok) {
  console.error(`Error: Node.js >= 22.23.4 is required for Astro 7, found v${process.versions.node}. Enable Node 22+ in Ploi or install via nvm.`);
  process.exit(1);
}
console.log(`Using Node.js v${process.versions.node}`);
'

# Install exact locked dependencies
if [ -f package-lock.json ]; then
  npm ci --no-audit --no-fund
else
  npm install --no-audit --no-fund
fi

# Verify standalone committed content (or sync from ../site/modules when running locally)
npm run sync

# Build atomically into dist-next so dist/ stays live with zero downtime during builds
rm -rf dist-next dist-old
npx astro build --outDir dist-next

# Smoke-test critical build artifacts before swapping
test -f dist-next/index.html
test -f dist-next/sitemap-index.xml
test -f dist-next/robots.txt
test -f dist-next/pagefind/pagefind.js

if [ -d dist ]; then
  mv dist dist-old
fi
mv dist-next dist
rm -rf dist-old

echo "Deployed https://docs.totoglu.com production build to ./dist"
