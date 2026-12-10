import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODULES_CATALOG } from '../config/modules-catalog.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const docsSiteRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(docsSiteRoot, '..');

const FORBIDDEN_BRANDS = [
  'Craft',
  'PutYourLightsOn',
  'Twig',
  'Mailchimp',
  'Klaviyo',
  'Tabler',
  'Lucide',
  'shadcn',
  'Iconify',
  'Figma',
  'YOOtheme',
  'WordPress',
  'Directus',
  'Statamic',
  'Filament',
  'SEOmatic',
  'Formie',
  'Retour',
  'Verbb',
  'Sanity',
  'Strapi',
  'ACF',
  'Eloquent',
  'Artisan',
  'Blade',
  'Laravel',
  'Payload CMS',
  'PayloadCMS',
  'Sulu',
  'MediaHub',
];

const BANNED_PROSE_PHRASES = [
  "let's dive in",
  "let's explore",
  "here's what you need to know",
  'without further ado',
  'delve',
  'tapestry',
  'testament',
  'game-changer',
  'TODO',
  'TBD',
  'FIXME',
];

function walkFiles(dirPath, exts) {
  const results = [];
  if (!fs.existsSync(dirPath)) {
    return results;
  }
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.astro') {
      continue;
    }
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, exts));
    } else if (entry.isFile()) {
      if (!exts || exts.some((ext) => entry.name.toLowerCase().endsWith(ext))) {
        results.push(full);
      }
    }
  }
  return results;
}

function scanForbiddenBrands(files) {
  const issues = [];
  const patterns = FORBIDDEN_BRANDS.map((brand) => ({
    brand,
    regex: new RegExp(`\\b${brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'),
  }));

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      for (const { brand, regex } of patterns) {
        if (regex.test(line)) {
          issues.push(`${path.relative(repoRoot, file)}:${i + 1} matches forbidden brand '${brand}'`);
        }
      }
    }
  }
  return issues;
}

function validateFrontmatter(mdFiles) {
  const issues = [];
  for (const file of mdFiles) {
    const content = fs.readFileSync(file, 'utf8');
    const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!match) {
      issues.push(`${path.relative(repoRoot, file)}: missing YAML frontmatter block`);
      continue;
    }
    const fm = match[1];
    if (!/^title:\s*.+/m.test(fm)) {
      issues.push(`${path.relative(repoRoot, file)}: missing non-empty 'title' in frontmatter`);
    }
    if (!/^description:\s*.+/m.test(fm)) {
      issues.push(`${path.relative(repoRoot, file)}: missing non-empty 'description' in frontmatter`);
    }
  }
  return issues;
}

function scanProseQuality(mdFiles, guideDir, slug) {
  const issues = [];
  const assetsDir = path.join(guideDir, 'assets');

  for (const file of mdFiles) {
    const content = fs.readFileSync(file, 'utf8');
    const relPath = path.relative(repoRoot, file);
    const lines = content.split(/\r?\n/);
    let inFence = false;
    let inFrontmatter = false;

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (i === 0 && line.trim() === '---') {
        inFrontmatter = true;
        continue;
      }
      if (inFrontmatter) {
        if (line.trim() === '---') {
          inFrontmatter = false;
        }
        continue;
      }
      if (/^\s*(`{3,}|~{3,})/.test(line)) {
        inFence = !inFence;
        continue;
      }
      if (inFence) {
        continue;
      }

      // Strip inline code spans before scanning prose
      const proseOnly = line.replace(/`[^`]*`/g, '');

      if (/[—–]/.test(proseOnly)) {
        issues.push(`${relPath}:${i + 1} contains em-dash or en-dash in prose`);
      }

      for (const phrase of BANNED_PROSE_PHRASES) {
        const re = new RegExp(`\\b${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        if (re.test(proseOnly)) {
          issues.push(`${relPath}:${i + 1} contains banned prose phrase '${phrase}'`);
        }
      }
    }

    // Verify all referenced /images/<slug>/... assets exist on disk
    const imageRefRegex = new RegExp(`/images/${slug}/([A-Za-z0-9._/-]+)`, 'g');
    for (const match of content.matchAll(imageRefRegex)) {
      const assetRel = match[1];
      const assetAbs = path.join(assetsDir, assetRel);
      if (!fs.existsSync(assetAbs)) {
        issues.push(`${relPath}: missing image asset '${path.relative(repoRoot, assetAbs)}'`);
      }
    }

    // Verify <Screenshot> tags always have non-empty alt attributes
    for (const match of content.matchAll(/<Screenshot\b([\s\S]*?)\/>/g)) {
      const attrs = match[1];
      if (!/\balt\s*=\s*["'][^"']+["']/.test(attrs)) {
        issues.push(`${relPath}: <Screenshot> component missing non-empty 'alt' attribute`);
      }
    }
  }

  return issues;
}

const HOOK_LIFECYCLE_SKIP = new Set([
  'install',
  'uninstall',
  'upgrade',
  'getModuleConfigInputfields',
  'getConfigInputfields',
  'getConfigAllowContext',
  'getConfigArray',
  'breadcrumb',
]);

const FIELDTYPE_STORAGE_SKIP = new Set([
  'sanitizeValue',
  'sleepValue',
  'wakeupValue',
  'formatValue',
  'getBlankValue',
  'getDatabaseSchema',
  'getInputfield',
  'getLoadQuery',
  'getMatchQuery',
  'savePageField',
  'deletePageField',
  'createField',
  'deleteField',
  'emptyPageField',
  'replacePageField',
  'renamedField',
  'getSelectorInfo',
]);

const INPUTFIELD_UI_SKIP = new Set([
  'render',
  'renderReady',
  'processInput',
  'renderValue',
  'isLanguageEditable',
]);

const BOILERPLATE_HOOK_CLASSES = new Set([
  'InteractWithReactTranslations',
  'InteractWithReactMediaInputfield',
  'MarkupReactTab',
]);

function walkModulePhpFiles(dirPath, out = []) {
  if (!fs.existsSync(dirPath)) return out;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (
      ['tests', 'node_modules', 'dist', 'docs', 'examples', 'vendor', 'resources', 'languages', '.astro'].includes(
        entry.name
      )
    ) {
      continue;
    }
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      walkModulePhpFiles(full, out);
    } else if (entry.isFile() && entry.name.endsWith('.php')) {
      out.push(full);
    }
  }
  return out;
}

function extractCoverageItems(moduleDirPath) {
  const expected = {
    commands: [],
    permissions: [],
    hooks: [],
  };

  // 1. CLI Commands
  const commandsDir = path.join(moduleDirPath, 'commands');
  if (fs.existsSync(commandsDir)) {
    for (const file of fs.readdirSync(commandsDir)) {
      if (!file.endsWith('Command.php')) continue;
      const src = fs.readFileSync(path.join(commandsDir, file), 'utf8');
      for (const m of src.matchAll(/->setName\(\s*['"]([^'"]+)['"]\s*\)/g)) {
        expected.commands.push(m[1]);
      }
    }
  }

  // 2. RBAC Permissions from *.module.php and *.info.php
  for (const file of fs.readdirSync(moduleDirPath)) {
    if (!file.endsWith('.module.php') && !file.endsWith('.info.php')) continue;
    const src = fs.readFileSync(path.join(moduleDirPath, file), 'utf8');
    const permBlock = src.match(/'permissions'\s*=>\s*\[([\s\S]*?)\]/);
    if (permBlock) {
      for (const m of permBlock[1].matchAll(/['"]([a-z0-9-]+)['"]\s*=>/g)) {
        expected.permissions.push(m[1]);
      }
    }
  }

  // 3. Domain Hookable Methods (public function ___*)
  for (const file of walkModulePhpFiles(moduleDirPath)) {
    const src = fs.readFileSync(file, 'utf8');
    const classMatch = src.match(/^(?:final\s+|abstract\s+)?(?:class|trait)\s+(\w+)/m);
    const cls = classMatch ? classMatch[1] : path.basename(file, '.php');
    if (BOILERPLATE_HOOK_CLASSES.has(cls)) continue;

    for (const m of src.matchAll(/public\s+function\s+___(\w+)\s*\(/g)) {
      const name = m[1];
      if (HOOK_LIFECYCLE_SKIP.has(name)) continue;
      if ((cls.startsWith('Process') || cls === 'WorkspaceLauncherProcess') && (name === 'execute' || name.startsWith('execute'))) {
        continue;
      }
      if (cls.startsWith('Fieldtype') && FIELDTYPE_STORAGE_SKIP.has(name)) continue;
      if ((cls.startsWith('Inputfield') || cls.startsWith('AbstractInputfield')) && INPUTFIELD_UI_SKIP.has(name)) continue;
      expected.hooks.push(`${cls}::${name}`);
    }
  }

  for (const key of Object.keys(expected)) {
    expected[key] = [...new Set(expected[key])].sort();
  }
  return expected;
}

function collectSidebarSlugs(items, out = new Set()) {
  if (!Array.isArray(items)) return out;
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    if (typeof item.slug === 'string' && item.slug.trim() !== '') {
      out.add(item.slug.replace(/^\/+|\/+$/g, ''));
    }
    if (typeof item.link === 'string' && item.link.trim() !== '') {
      out.add(item.link.replace(/^\/+|\/+$/g, ''));
    }
    if (Array.isArray(item.items)) {
      collectSidebarSlugs(item.items, out);
    }
  }
  return out;
}

function validateSidebarMeta(meta, mdFiles, guideDir, slug, metaPath) {
  const issues = [];
  const relMeta = path.relative(repoRoot, metaPath);

  if (!Array.isArray(meta.sidebar) || meta.sidebar.length === 0) {
    issues.push(`${relMeta} must define a non-empty "sidebar" array for Starlight navigation`);
    return issues;
  }

  const hasAutogenerate = JSON.stringify(meta.sidebar).includes('"autogenerate"');
  if (hasAutogenerate) {
    return issues;
  }

  const listedSlugs = collectSidebarSlugs(meta.sidebar);
  for (const file of mdFiles) {
    const rel = path.relative(guideDir, file).replace(/\\/g, '/').replace(/\.(md|mdx)$/i, '');
    const expectedSlug = rel === 'index' ? slug : `${slug}/${rel}`;
    if (!listedSlugs.has(expectedSlug)) {
      issues.push(`${relMeta} sidebar is missing page slug '${expectedSlug}'`);
    }
  }

  return issues;
}

function extractPackageCoverageItems(packageDirPath) {
  const expected = {
    commands: [],
    permissions: [],
    hooks: [],
  };

  const commandsDir = path.join(packageDirPath, 'src', 'Commands');
  if (fs.existsSync(commandsDir)) {
    for (const file of fs.readdirSync(commandsDir)) {
      if (!file.endsWith('Command.php')) continue;
      const src = fs.readFileSync(path.join(commandsDir, file), 'utf8');
      for (const m of src.matchAll(/->setName\(\s*['"]([^'"]+)['"]\s*\)/g)) {
        expected.commands.push(m[1]);
      }
      for (const m of src.matchAll(/#\[AsCommand\([^\]]*name:\s*['"]([^'"]+)['"]/g)) {
        expected.commands.push(m[1]);
      }
    }
  }

  const mcpPath = path.join(packageDirPath, 'src', 'Mcp', 'McpServer.php');
  if (fs.existsSync(mcpPath)) {
    const mcpSrc = fs.readFileSync(mcpPath, 'utf8');
    const tools = [...new Set([...mcpSrc.matchAll(/['"](pw_[a-z]+_[a-z_]+|pw_query|pw_execute)['"]/g)].map((m) => m[1]))]
      .filter((t) => !t.endsWith('_'));
    expected.commands.push(...tools);
  }

  expected.commands = [...new Set(expected.commands)].sort();
  return expected;
}

const SENSITIVE_PATTERNS = [
  { label: 'GitHub classic token', regex: /\bghp_[A-Za-z0-9]{20,}\b/ },
  { label: 'GitHub fine-grained PAT', regex: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/ },
  { label: 'GitHub OAuth token', regex: /\bgho_[A-Za-z0-9]{20,}\b/ },
  { label: 'Google API key', regex: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { label: 'AWS access key', regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { label: 'Slack token', regex: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/ },
  { label: 'PEM private key header', regex: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/ },
  { label: 'Live Stripe secret key', regex: /\bsk_live_[0-9A-Za-z]{16,}\b/ },
  { label: 'Live webhook signing secret', regex: /\bwhsec_[0-9A-Za-z]{16,}\b/ },
  { label: 'Local macOS user path', regex: /\/Users\/[A-Za-z0-9._-]+\// },
  { label: 'Personal email address', regex: /\btotoglu@gmail\.com\b/i },
];

function scanSensitiveData(files) {
  const issues = [];
  for (const file of files) {
    const rel = path.relative(docsSiteRoot, file).replace(/\\/g, '/');
    if (
      rel === 'scripts/audit-docs.mjs' ||
      /^scripts\/capture-.*-screenshots\.mjs$/.test(rel) ||
      rel.startsWith('scripts/lib/')
    ) {
      continue;
    }
    const content = fs.readFileSync(file, 'utf8');
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      for (const { label, regex } of SENSITIVE_PATTERNS) {
        if (regex.test(line)) {
          issues.push(`Sensitive data (${label}) found in ${rel}:${i + 1}`);
        }
      }
    }
  }
  return issues;
}

function main() {
  const brandFiles = [
    ...walkFiles(path.join(docsSiteRoot, 'src'), ['.md', '.mdx', '.astro', '.ts', '.tsx', '.css', '.mjs', '.js']),
    ...walkFiles(path.join(docsSiteRoot, 'config'), ['.mjs', '.js', '.ts', '.json']),
    path.join(docsSiteRoot, 'README.md'),
  ].filter((f) => fs.existsSync(f));
  const publishableFiles = [
    ...brandFiles,
    ...walkFiles(path.join(docsSiteRoot, 'content-packages'), ['.md', '.mdx', '.json']),
    ...walkFiles(path.join(docsSiteRoot, 'scripts'), ['.mjs', '.js', '.sh']),
    path.join(docsSiteRoot, 'DEPLOY.md'),
    path.join(docsSiteRoot, 'astro.config.mjs'),
  ].filter((f) => fs.existsSync(f));

  const allIssues = [];
  const allWarnings = [];
  allIssues.push(...scanForbiddenBrands(brandFiles));
  allIssues.push(...scanSensitiveData(publishableFiles));

  const hasMonorepoModules = fs.existsSync(path.join(repoRoot, 'site', 'modules'));
  if (!hasMonorepoModules) {
    const manifestPath = path.join(docsSiteRoot, 'src', 'generated', 'modules-manifest.json');
    if (!fs.existsSync(manifestPath)) {
      allIssues.push('Missing src/generated/modules-manifest.json in standalone checkout');
    } else {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      const syncedMdFiles = walkFiles(path.join(docsSiteRoot, 'src', 'content', 'docs'), ['.md', '.mdx']);
      allIssues.push(...validateFrontmatter(syncedMdFiles));
      for (const mod of manifest.modules || []) {
        if (!mod.documented) {
          continue;
        }
        if (!mod.repoUrl || !/^https:\/\/github\.com\/trk\/[A-Za-z0-9._-]+$/i.test(mod.repoUrl)) {
          allIssues.push(`${mod.moduleDir} is missing a valid repoUrl in modules-manifest.json`);
        }
      }
    }
    if (allIssues.length > 0) {
      console.error(`\nStandalone audit failed with ${allIssues.length} issue(s):`);
      for (const issue of allIssues) {
        console.error(`  - ${issue}`);
      }
      process.exit(1);
    }
    console.log('Standalone audit passed: 0 forbidden brands, 0 sensitive data leaks, valid frontmatter & repo URLs.');
    return;
  }

  const summaryRows = [];

  for (const mod of MODULES_CATALOG) {
    const isPackage = mod.sourceKind === 'package';
    const moduleDirPath = isPackage
      ? path.join(repoRoot, mod.packageDir)
      : path.join(repoRoot, 'site', 'modules', mod.moduleDir);
    const guideDir = mod.guideSourceDir
      ? path.join(repoRoot, mod.guideSourceDir)
      : path.join(moduleDirPath, 'docs', 'guide');
    const metaPath = path.join(guideDir, '_meta.json');
    if (!fs.existsSync(metaPath)) {
      continue;
    }

    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    const slug = meta.slug || mod.slug;
    const qualityGate = meta.qualityGate || 'v1';

    const mdFiles = walkFiles(guideDir, ['.md', '.mdx']);
    allIssues.push(...scanForbiddenBrands(mdFiles));
    allIssues.push(...validateFrontmatter(mdFiles));

    const proseIssues = [
      ...validateSidebarMeta(meta, mdFiles, guideDir, slug, metaPath),
      ...scanProseQuality(mdFiles, guideDir, slug),
    ];

    // Enforce single unified 3-method installation (<Tabs>: Composer + ProcessWire Admin + Manual) on v2 module guides
    const installFile = fs.existsSync(path.join(guideDir, 'installation.mdx'))
      ? path.join(guideDir, 'installation.mdx')
      : fs.existsSync(path.join(guideDir, 'getting-started.mdx'))
        ? path.join(guideDir, 'getting-started.mdx')
        : null;
    if (installFile) {
      const installTxt = fs.readFileSync(installFile, 'utf8');
      const relInstall = path.relative(repoRoot, installFile);
      if (!mod.noComposer && !/composer require/i.test(installTxt)) {
        proseIssues.push(`${relInstall}: missing Composer installation method`);
      }
      if (mod.noComposer && !/Setup\s*->\s*Languages|<lang>\.zip/i.test(installTxt)) {
        proseIssues.push(`${relInstall}: missing standalone installation instructions`);
      }
      if (!isPackage) {
        if (!/Modules\s*->\s*New/i.test(installTxt)) {
          proseIssues.push(`${relInstall}: missing ProcessWire Admin (Modules -> New) installation method`);
        }
        if (!/site\/modules\//i.test(installTxt)) {
          proseIssues.push(`${relInstall}: missing manual site/modules/<Module>/ installation method`);
        }
        const adminTabCount = (installTxt.match(/<TabItem\s+label=["']Admin["']/g) || []).length;
        if (adminTabCount !== 1) {
          proseIssues.push(`${relInstall}: expected exactly 1 <TabItem label="Admin">, found ${adminTabCount}`);
        }
        if (!/<TabItem\s+label=["']Composer["']/.test(installTxt)) {
          proseIssues.push(`${relInstall}: missing <TabItem label="Composer">`);
        }
        if (!/<TabItem\s+label=["']Manual["']/.test(installTxt)) {
          proseIssues.push(`${relInstall}: missing <TabItem label="Manual">`);
        }
        if (/##\s+Alternative Installation Methods/i.test(installTxt)) {
          proseIssues.push(`${relInstall}: consolidate 'Alternative Installation Methods' into one unified 3-tab <Tabs> block`);
        }
      }
    }

    // Enforce unified 3-method upgrading (<Tabs>: Composer / Admin / Manual) on v2 module uninstalling guides
    const uninstallFile = !isPackage && fs.existsSync(path.join(guideDir, 'uninstalling.mdx'))
      ? path.join(guideDir, 'uninstalling.mdx')
      : null;
    if (uninstallFile) {
      const unTxt = fs.readFileSync(uninstallFile, 'utf8');
      const relUn = path.relative(repoRoot, uninstallFile);
      if (!/<Tabs>/.test(unTxt)) {
        proseIssues.push(`${relUn}: missing unified <Tabs> block for Upgrading methods`);
      }
      if (!/<TabItem\s+label=["']Composer["']/.test(unTxt) || !/<TabItem\s+label=["']Admin["']/.test(unTxt) || !/<TabItem\s+label=["']Manual["']/.test(unTxt)) {
        proseIssues.push(`${relUn}: Upgrading <Tabs> must use concise labels 'Composer', 'Admin', and 'Manual'`);
      }
      if (!/composer update/i.test(unTxt)) {
        proseIssues.push(`${relUn}: missing Composer upgrade method (composer update)`);
      }
      if (!/Modules\s*->\s*(?:Refresh|New)|ProcessWireUpgrade|Setup\s*->\s*Upgrades/i.test(unTxt)) {
        proseIssues.push(`${relUn}: missing ProcessWire Admin upgrade method`);
      }
      if (!/site\/modules\//i.test(unTxt)) {
        proseIssues.push(`${relUn}: missing manual site/modules/<Module>/ upgrade method`);
      }
    }

    if (qualityGate === 'v2') {
      allIssues.push(...proseIssues);
    } else {
      allWarnings.push(...proseIssues.map((msg) => `[v1 warning] ${msg}`));
    }

    const combinedDocsText = mdFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    const expected = isPackage ? extractPackageCoverageItems(moduleDirPath) : extractCoverageItems(moduleDirPath);

    const row = { module: mod.moduleDir, gate: qualityGate, pages: mdFiles.length };
    for (const [category, items] of Object.entries(expected)) {
      const missing = items.filter((item) => {
        if (category === 'hooks') {
          const [cls, method] = item.split('::');
          if (method === 'translations' || method === 'render' || method === 'path' || method === 'url') {
            return !new RegExp(`\\b${cls}::(?:___)?${method}\\b`).test(combinedDocsText);
          }
          return !new RegExp(`\\b(?:___)?${method}\\b`).test(combinedDocsText);
        }
        return !combinedDocsText.includes(item);
      });
      row[category] = `${items.length - missing.length}/${items.length}`;
      for (const m of missing) {
        allIssues.push(`${mod.moduleDir} docs/guide missing ${category} item '${m}'`);
      }
    }
    if (qualityGate === 'v2' && expected.hooks.length > 0 && !/addHook(?:Before|After)?\s*\(/.test(combinedDocsText)) {
      allIssues.push(
        `${mod.moduleDir} docs/guide has ${expected.hooks.length} hookable method(s) but zero addHookBefore/addHookAfter usage examples`
      );
    }

    // Self-sufficiency operational checks on v2 modules (skip module-only checks on Composer library packages)
    if (qualityGate === 'v2' && !isPackage) {
      const queueDir = path.join(moduleDirPath, 'queue');
      if (fs.existsSync(queueDir) && fs.readdirSync(queueDir).some((f) => f.endsWith('.php'))) {
        if (!/queue:work/i.test(combinedDocsText)) {
          allIssues.push(`${mod.moduleDir} docs/guide ships queue jobs but does not document 'wire queue:work'`);
        }
      }

      const scheduleDir = path.join(moduleDirPath, 'schedule');
      if (fs.existsSync(scheduleDir) && fs.readdirSync(scheduleDir).some((f) => f.endsWith('.php'))) {
        if (!/schedule:run|cron|\* \* \* \* \*/i.test(combinedDocsText)) {
          allIssues.push(`${mod.moduleDir} docs/guide ships scheduled tasks but does not document cron / 'wire schedule:run'`);
        }
      }

      const langDir = path.join(moduleDirPath, 'languages');
      if (fs.existsSync(langDir) && fs.readdirSync(langDir).some((f) => f.endsWith('.csv'))) {
        if (!/languages\/|LanguageSupport|localization|multi-language|translating|i18n/i.test(combinedDocsText)) {
          allIssues.push(`${mod.moduleDir} docs/guide ships languages/*.csv packs but does not document localization`);
        }
      }

      const modulePhpText = walkModulePhpFiles(moduleDirPath)
        .map((f) => fs.readFileSync(f, 'utf8'))
        .join('\n');

      const logChannels = [
        ...new Set(
          [...modulePhpText.matchAll(/log->save\(\s*['"]([a-z0-9_-]+)['"]/g)]
            .map((m) => m[1])
            .filter((ch) => ch !== 'errors')
        ),
      ];
      for (const ch of logChannels) {
        if (!combinedDocsText.includes(ch)) {
          allIssues.push(`${mod.moduleDir} docs/guide missing log channel '${ch}'`);
        }
      }

      if (/public\s+(?:static\s+)?function\s+(?:fake|setHttpTransport|setWebhookTransport)\s*\(/i.test(modulePhpText)) {
        if (!/Pest|PHPUnit|fake\(|setHttpTransport|setWebhookTransport|AssertableInertia|test double/i.test(combinedDocsText)) {
          allIssues.push(`${mod.moduleDir} docs/guide exposes test doubles/transports but has zero testing/mocking documentation`);
        }
      }

      if (!mod.repoUrl || !/^https:\/\/github\.com\/trk\/[A-Za-z0-9._-]+$/i.test(mod.repoUrl)) {
        allIssues.push(`${mod.moduleDir} is missing a valid repoUrl in docs-site/config/modules-catalog.mjs`);
      }

      if (mod.visibility !== 'public' && mod.visibility !== 'private') {
        allIssues.push(`${mod.moduleDir} is missing a valid visibility ('public' | 'private') in docs-site/config/modules-catalog.mjs`);
      }

      if (/https:\/\/github\.com\/trk\/[^)\s"']+\/(?:blob|tree)\//i.test(combinedDocsText)) {
        allIssues.push(`${mod.moduleDir} docs/guide links to private GitHub blob/tree URL instead of local API.md / CLI docs`);
      }
    }
    summaryRows.push(row);
  }

  console.log('=== Documentation Quality & Coverage Audit ===');
  if (summaryRows.length === 0) {
    console.log('No documented modules found yet.');
  } else {
    console.table(summaryRows);
  }

  if (allWarnings.length > 0) {
    console.warn(`\nWarnings (${allWarnings.length} on legacy v1 guides):`);
    for (const warning of allWarnings.slice(0, 15)) {
      console.warn(`  - ${warning}`);
    }
    if (allWarnings.length > 15) {
      console.warn(`  ... and ${allWarnings.length - 15} more v1 warning(s).`);
    }
  }

  if (allIssues.length > 0) {
    console.error(`\nAudit failed with ${allIssues.length} issue(s):`);
    for (const issue of allIssues) {
      console.error(`  - ${issue}`);
    }
    process.exit(1);
  }

  console.log('Audit passed: 0 forbidden brands, valid frontmatter, 0 v2 prose/asset issues, 100% CLI, permission & hook coverage.');
}

main();
