# Deploying `docs.totoglu.com` on Ploi

This repository (`https://github.com/trk/docs.totoglu.com`) is a standalone Astro Starlight static documentation site configured for automatic, zero-downtime deployment on **Ploi**.

## 1. Ploi Site Settings

| Setting | Value |
| --- | --- |
| **Domain** | `docs.totoglu.com` |
| **Project Type** | Static HTML / NodeJS |
| **Repository** | `trk/docs.totoglu.com` |
| **Branch** | `main` |
| **Web Directory** | `/dist` |
| **Node.js Version** | `22.23.4+` (see `.nvmrc`) |
| **Quick Deploy (Auto-Deploy on `git push`)** | **Enabled** |
| **SSL (Let's Encrypt)** | Enabled + Force HTTPS |

## 2. Ploi Deploy Script

### Option A: Standard Ploi Site (Atomic Zero-Downtime Swap)

Paste this into **Ploi -> Site (`docs.totoglu.com`) -> Deploy -> Deploy Script**:

```bash
cd /home/ploi/docs.totoglu.com
git pull origin main
bash scripts/ploi-deploy.sh
```

`scripts/ploi-deploy.sh` loads NVM/Node 22+, runs `npm ci`, verifies the committed content manifest, builds into `dist-next/`, verifies `index.html`, `sitemap-index.xml`, `robots.txt`, and `pagefind/pagefind.js`, and atomically swaps `dist-next/` -> `dist/` so visitors never hit a half-built folder.

### Option B: Ploi Zero-Downtime Deployments Enabled

If Ploi's built-in **Zero-Downtime Deployments** feature is turned on, set **Web Directory** to `/dist` and use:

```bash
cd {RELEASE_DIRECTORY}
bash scripts/ploi-deploy.sh
```

## 3. Recommended Ploi Nginx Rules

Add inside the `server { ... }` block under **Ploi -> Site -> Manage -> Edit Nginx Configuration** (before the final `}`):

```nginx
error_page 404 /404.html;

location ^~ /_astro/ {
    expires 1y;
    add_header Cache-Control "public, max-age=31536000, immutable";
    access_log off;
}

location ^~ /images/ {
    expires 30d;
    add_header Cache-Control "public, max-age=2592000";
    access_log off;
}

location ^~ /pagefind/ {
    expires 7d;
    add_header Cache-Control "public, max-age=604800";
    access_log off;
}
```

## 4. Local Authoring & Auto-Deploy Workflow

Whenever you update module documentation (`site/modules/<Module>/docs/guide/`), screenshots, or module version numbers in your local ProcessWire workbench:

```bash
# 1. Sync from ../site/modules, run quality/coverage audit, typecheck, and test build
npm --prefix docs-site run verify

# 2. Commit and push from inside docs-site/ to trigger Ploi auto-deploy
cd docs-site
git add -A
git commit -m "docs: sync module guides and versions"
git push origin main
```

Ploi receives the GitHub webhook, runs `scripts/ploi-deploy.sh`, and serves the updated production site at `https://docs.totoglu.com`.

## 5. Syncing Docs Outside the Local Workbench (GitHub Mode)

When working outside the local ProcessWire workbench (or automating updates via GitHub Actions), `scripts/sync-modules.mjs` supports `--source=github`. It reads **only** allowlisted `docs/guide/**` files (`.mdx`, `.md`, `_meta.json`, and images) plus in-memory version numbers from `.info.php` / `composer.json` — module source code is never copied into this repository.

1. Create a **Fine-Grained Personal Access Token** in GitHub scoped to the `trk/*` module repositories (both public and private) with **`Contents: Read-only`** permission.
2. Add it as repository secret **`DOCS_SYNC_GITHUB_TOKEN`** in `trk/docs.totoglu.com` (**Settings -> Secrets and variables -> Actions**).
3. Trigger **Actions -> Sync Module Docs from GitHub -> Run workflow** (or run locally with `DOCS_SYNC_GITHUB_TOKEN=... npm run sync:github && npm run audit && npx astro build`).
4. When changes are detected, the workflow validates the build, commits the synced docs to `main`, and Ploi auto-deploys `https://docs.totoglu.com` without needing any private-repository credentials on the server.
