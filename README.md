<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./src/assets/totoglu-logo-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="./src/assets/totoglu-logo-light.svg" />
    <img src="./src/assets/totoglu-logo-light.svg" alt="TOTOGLU STUDIO" width="64" height="64" />
  </picture>
</p>

<h1 align="center">TOTOGLU STUDIO — Documentation</h1>

<p align="center">
  End-user guides, Admin UI walkthroughs, hooks, CLI references, and template recipes for the <strong>TOTOGLU STUDIO</strong> ProcessWire 3 ecosystem.<br />
  <strong>Live Portal:</strong> <a href="https://docs.totoglu.com">docs.totoglu.com</a> · <a href="https://totoglu.com">totoglu.com</a> · <a href="https://github.com/trk">GitHub</a>
</p>

---

## Ecosystem Structure

The portal covers two first-party product tracks under the `trk/` namespace:

- **ProcessWire 3 Modules (`Modules`):** Standalone frontend/core modules (`Vite`, `Htmx`, `InterventionImage`, `WireMailPHPMailer`, `Inertia`, `Mystique`), UI runtime & admin console (`React`, `WireConsole`, `ProcessReactExportProfile`), content engine (`Entries`), and domain modules (`Contacts`, `Account`, `Blocks`, `Media`, `Navigation`, `Seo`, `Forms`, `Campaign`, `Currency`, `Payments`, `Charter`, `Packages`, `Ai`, `Headless`).
- **Optional Tooling & Localization (`Packages`):** CLI, AI developer tooling, and core admin panel language packs (`trk/processwire-console`, `trk/processwire-boost`, `trk/pw-translations`).

## Quick Commands

Requires **Node.js `>= 22.23.4`** (see `.nvmrc`).

```bash
# Install dependencies
npm ci

# Local development server (syncs from ../site/modules when inside the workbench)
npm run dev

# Sync allowlisted docs + live versions from GitHub (public & private trk/* repos)
DOCS_SYNC_GITHUB_TOKEN=<read-only-pat> npm run sync:github

# Run quality, brand, link, and sensitive-data leak checks + production build
npm run verify

# Production build only
npm run build
```

## Architecture

- `config/modules-catalog.mjs` — Canonical registry of all modules, packages, categories, icons, and GitHub repository URLs.
- `scripts/sync-modules.mjs` — Synchronizes `docs/guide/**` pages, screenshots, and live module/package versions from either the local ProcessWire workbench (`--source=local`) or GitHub (`--source=github`, allowlisted docs & images only; never copies module source code).
- `scripts/audit-docs.mjs` — Enforces documentation quality gates, 100% CLI/permission/hook coverage, valid frontmatter, zero forbidden external brand references, and zero sensitive data leaks.
- `.github/workflows/sync-docs.yml` — Automated GitHub Actions workflow to sync docs and live versions from `trk/*` repositories and trigger production deployment.

## Deployment

See [DEPLOY.md](./DEPLOY.md) for zero-downtime Ploi static deployment (`scripts/ploi-deploy.sh`), Nginx cache rules, and GitHub Actions sync setup.
