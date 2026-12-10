import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODULES_CATALOG } from '../config/modules-catalog.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const docsSiteRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(docsSiteRoot, '..');
const contentDocsRoot = path.join(docsSiteRoot, 'src', 'content', 'docs');
const publicImagesRoot = path.join(docsSiteRoot, 'public', 'images');
const generatedRoot = path.join(docsSiteRoot, 'src', 'generated');
const iconsOutlineRoot = path.join(docsSiteRoot, 'node_modules', '@tabler', 'icons', 'icons', 'outline');

const ALLOWLISTED_GUIDE_FILE = /^docs\/guide\/(.+\.(?:mdx|md|json|png|jpg|jpeg|webp|svg))$/i;

function formatProcessWireVersion(raw) {
  if (raw === null || raw === undefined) {
    return null;
  }
  const cleaned = String(raw).trim().replace(/^v/i, '');
  if (!cleaned) {
    return null;
  }
  if (/^\d+$/.test(cleaned)) {
    const padded = cleaned.padStart(3, '0');
    return `${padded[0]}.${padded[1]}.${padded.slice(2)}`;
  }
  return cleaned;
}

function extractVersionFromPhp(phpSource) {
  const match = phpSource.match(/['"]version['"]\s*=>\s*(?:['"]([^'"]+)['"]|(\d+))/);
  if (!match) {
    return null;
  }
  return formatProcessWireVersion(match[1] ?? match[2]);
}

function extractVersionBySource(rawText, pattern) {
  if (!rawText) {
    return null;
  }
  if (pattern === 'console-bin') {
    const m = rawText.match(/\$consoleVersion\s*=\s*['"]([^'"]+)['"]/);
    return m ? formatProcessWireVersion(m[1]) : null;
  }
  if (pattern === 'php-const-version') {
    const m = rawText.match(/\bconst\s+VERSION\s*=\s*['"]([^'"]+)['"]/);
    return m ? formatProcessWireVersion(m[1]) : null;
  }
  if (pattern === 'json-release') {
    try {
      const parsed = JSON.parse(rawText);
      return formatProcessWireVersion(parsed.release);
    } catch {
      return null;
    }
  }
  return null;
}

function resolveLocalVersion(mod, fallbackVersion) {
  if (mod.sourceKind === 'package' && mod.packageDir) {
    if (mod.versionSource?.file && mod.versionSource?.pattern) {
      const sourcePath = path.join(repoRoot, mod.packageDir, mod.versionSource.file);
      if (fs.existsSync(sourcePath)) {
        const extracted = extractVersionBySource(fs.readFileSync(sourcePath, 'utf8'), mod.versionSource.pattern);
        if (extracted) {
          return extracted;
        }
      }
    }
    const composerPath = path.join(repoRoot, mod.packageDir, 'composer.json');
    if (fs.existsSync(composerPath)) {
      try {
        const composer = JSON.parse(fs.readFileSync(composerPath, 'utf8'));
        const formatted = formatProcessWireVersion(composer.version);
        if (formatted) {
          return formatted;
        }
      } catch {
        // Fall back to _meta.json version
      }
    }
    return formatProcessWireVersion(fallbackVersion) || '1.0.0';
  }

  const moduleDirPath = path.join(repoRoot, 'site', 'modules', mod.moduleDir);
  const candidates = [
    `${mod.moduleDir}.info.php`,
    `Process${mod.moduleDir}.info.php`,
    `${mod.moduleDir}.module.php`,
    `Process${mod.moduleDir}.module.php`,
  ];

  for (const filename of candidates) {
    const fullPath = path.join(moduleDirPath, filename);
    if (!fs.existsSync(fullPath)) {
      continue;
    }
    const version = extractVersionFromPhp(fs.readFileSync(fullPath, 'utf8'));
    if (version) {
      return version;
    }
  }

  return formatProcessWireVersion(fallbackVersion) || '1.0.0';
}

function loadVectorIconSvg(iconName) {
  if (!iconName) {
    return '';
  }
  const svgPath = path.join(iconsOutlineRoot, `${iconName}.svg`);
  if (!fs.existsSync(svgPath)) {
    throw new Error(`Missing outline SVG icon '${iconName}' at ${svgPath}`);
  }
  let svg = fs.readFileSync(svgPath, 'utf8');
  svg = svg.replace(/<!--[\s\S]*?-->/g, '').trim();
  svg = svg.replace(/\sclass="[^"]*"/g, '');
  svg = svg.replace(/\swidth="[^"]*"/g, ' width="18"');
  svg = svg.replace(/\sheight="[^"]*"/g, ' height="18"');
  if (!/\saria-hidden=/.test(svg)) {
    svg = svg.replace('<svg', '<svg aria-hidden="true"');
  }
  return svg;
}

function countMarkdownFiles(dirPath) {
  let count = 0;
  if (!fs.existsSync(dirPath)) {
    return count;
  }
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      count += countMarkdownFiles(fullPath);
    } else if (entry.isFile() && /\.(md|mdx)$/i.test(entry.name)) {
      count += 1;
    }
  }
  return count;
}

function copyGuideFiles(sourceDir, targetDir) {
  fs.mkdirSync(targetDir, { recursive: true });
  for (const entry of fs.readdirSync(sourceDir, { withFileTypes: true })) {
    if (entry.name === '_meta.json' || entry.name === 'assets' || entry.name.startsWith('.')) {
      continue;
    }
    const srcPath = path.join(sourceDir, entry.name);
    const dstPath = path.join(targetDir, entry.name);
    if (entry.isDirectory()) {
      copyGuideFiles(srcPath, dstPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

function copyAssetFiles(sourceDir, targetDir) {
  let count = 0;
  if (!fs.existsSync(sourceDir)) {
    return count;
  }
  fs.mkdirSync(targetDir, { recursive: true });
  for (const entry of fs.readdirSync(sourceDir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) {
      continue;
    }
    const srcPath = path.join(sourceDir, entry.name);
    const dstPath = path.join(targetDir, entry.name);
    if (entry.isDirectory()) {
      count += copyAssetFiles(srcPath, dstPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, dstPath);
      count += 1;
    }
  }
  return count;
}

function cleanSyncedDirectories() {
  for (const entry of fs.readdirSync(contentDocsRoot, { withFileTypes: true })) {
    if (entry.isDirectory() && entry.name !== 'assets' && entry.name !== 'getting-started') {
      fs.rmSync(path.join(contentDocsRoot, entry.name), { recursive: true, force: true });
    }
  }
  for (const entry of fs.readdirSync(publicImagesRoot, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      fs.rmSync(path.join(publicImagesRoot, entry.name), { recursive: true, force: true });
    }
  }
}

function createInitialTopics() {
  return [
    {
      id: 'getting-started',
      label: 'Getting Started',
      link: '/getting-started/',
      icon: 'open-book',
      items: [
        {
          label: 'Ecosystem Guide',
          items: [
            { label: 'Overview & Install Order', slug: 'getting-started' },
            { label: 'Production Deployment', slug: 'getting-started/production-deployment' },
            { label: 'Cross-Module Recipes', slug: 'getting-started/cross-module-recipes' },
          ],
        },
      ],
    },
  ];
}

function parseGitHubRepo(repoUrl) {
  if (!repoUrl) {
    return null;
  }
  const match = repoUrl.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+?)(?:\.git)?\/?$/i);
  if (!match) {
    return null;
  }
  return { owner: match[1], repo: match[2] };
}

async function githubFetchJson(endpoint, token, allow404 = false) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'trk-docs-sync',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`https://api.github.com${endpoint}`, { headers });
  if (allow404 && res.status === 404) {
    return null;
  }
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub API ${res.status} on ${endpoint}: ${body.slice(0, 240)}`);
  }
  return res.json();
}

async function githubReadTextFile(owner, repo, filePath, ref, token) {
  const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
  const data = await githubFetchJson(
    `/repos/${owner}/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(ref)}`,
    token,
    true
  );
  if (!data || typeof data.content !== 'string') {
    return null;
  }
  return Buffer.from(data.content, 'base64').toString('utf8');
}

async function resolveGitHubVersion(mod, owner, repo, defaultBranch, token, fallbackVersion) {
  if (mod.sourceKind === 'package') {
    if (mod.versionSource?.file && mod.versionSource?.pattern) {
      const sourceRaw = await githubReadTextFile(owner, repo, mod.versionSource.file, defaultBranch, token);
      const extracted = extractVersionBySource(sourceRaw, mod.versionSource.pattern);
      if (extracted) {
        return extracted;
      }
    }
    const composerRaw = await githubReadTextFile(owner, repo, 'composer.json', defaultBranch, token);
    if (composerRaw) {
      try {
        const composer = JSON.parse(composerRaw);
        const formatted = formatProcessWireVersion(composer.version);
        if (formatted) {
          return formatted;
        }
      } catch {
        // Fall back to _meta.json version
      }
    }
    return formatProcessWireVersion(fallbackVersion) || '1.0.0';
  }

  const candidates = [
    `${mod.moduleDir}.info.php`,
    `Process${mod.moduleDir}.info.php`,
    `${mod.moduleDir}.module.php`,
    `Process${mod.moduleDir}.module.php`,
  ];
  for (const filename of candidates) {
    const phpRaw = await githubReadTextFile(owner, repo, filename, defaultBranch, token);
    if (!phpRaw) {
      continue;
    }
    const version = extractVersionFromPhp(phpRaw);
    if (version) {
      return version;
    }
  }
  return formatProcessWireVersion(fallbackVersion) || '1.0.0';
}

function resolvePackageGuideDir(mod) {
  if (!mod.guideSourceDir) {
    return null;
  }
  const rel = mod.guideSourceDir.replace(/^docs-site\//, '');
  return path.join(docsSiteRoot, rel);
}

async function syncFromGitHub() {
  const token = process.env.DOCS_SYNC_GITHUB_TOKEN || process.env.GITHUB_TOKEN || '';
  cleanSyncedDirectories();

  const manifestModules = [];
  const topics = createInitialTopics();

  for (const mod of MODULES_CATALOG) {
    const vectorIcon = mod.vectorIcon || '';
    const parsedRepo = parseGitHubRepo(mod.repoUrl);

    if (mod.sourceKind === 'package') {
      const localGuideDir = resolvePackageGuideDir(mod);
      const metaPath = localGuideDir ? path.join(localGuideDir, '_meta.json') : null;
      if (!metaPath || !fs.existsSync(metaPath)) {
        manifestModules.push({
          ...mod,
          vectorIcon,
          iconSvg: loadVectorIconSvg(vectorIcon),
          documented: false,
          pageCount: 0,
          assetCount: 0,
          version: null,
          repoUrl: mod.repoUrl || null,
      visibility: mod.visibility || 'public',
          link: `/${mod.slug}/`,
        });
        continue;
      }

      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      const topicId = meta.slug || mod.slug;
      const topicLabel = meta.title || mod.title;
      const topicLink = `/${topicId}/`;
      const topicIcon = meta.icon || mod.icon;
      const resolvedVectorIcon = meta.vectorIcon || vectorIcon;
      const iconSvg = loadVectorIconSvg(resolvedVectorIcon);

      let version = formatProcessWireVersion(meta.version) || '1.0.0';
      if (parsedRepo) {
        const repoInfo = await githubFetchJson(`/repos/${parsedRepo.owner}/${parsedRepo.repo}`, token, true);
        if (repoInfo?.default_branch) {
          version = await resolveGitHubVersion(
            mod,
            parsedRepo.owner,
            parsedRepo.repo,
            repoInfo.default_branch,
            token,
            meta.version
          );
        }
      }

      const targetDocsDir = path.join(contentDocsRoot, topicId);
      const targetAssetsDir = path.join(publicImagesRoot, topicId);
      copyGuideFiles(localGuideDir, targetDocsDir);
      const pageCount = countMarkdownFiles(targetDocsDir);
      const assetCount = copyAssetFiles(path.join(localGuideDir, 'assets'), targetAssetsDir);

      manifestModules.push({
        ...mod,
        slug: topicId,
        title: topicLabel,
        vectorIcon: resolvedVectorIcon,
        iconSvg,
        documented: true,
        pageCount,
        assetCount,
        version,
        repoUrl: mod.repoUrl || null,
      visibility: mod.visibility || 'public',
        link: topicLink,
      });

      topics.push({
        id: topicId,
        label: topicLabel,
        link: topicLink,
        icon: topicIcon,
        ...(meta.badge ? { badge: meta.badge } : {}),
        items: Array.isArray(meta.sidebar) ? meta.sidebar : [{ label: 'Overview', slug: topicId }],
      });
      continue;
    }

    if (!parsedRepo) {
      manifestModules.push({
        ...mod,
        vectorIcon,
        iconSvg: loadVectorIconSvg(vectorIcon),
        documented: false,
        pageCount: 0,
        assetCount: 0,
        version: null,
        repoUrl: mod.repoUrl || null,
      visibility: mod.visibility || 'public',
        link: `/${mod.slug}/`,
      });
      continue;
    }

    const repoInfo = await githubFetchJson(`/repos/${parsedRepo.owner}/${parsedRepo.repo}`, token, true);
    if (!repoInfo?.default_branch) {
      throw new Error(
        `Unable to access ${parsedRepo.owner}/${parsedRepo.repo} via GitHub API. Ensure DOCS_SYNC_GITHUB_TOKEN has Contents: Read-only access.`
      );
    }

    const defaultBranch = repoInfo.default_branch;
    const treeData = await githubFetchJson(
      `/repos/${parsedRepo.owner}/${parsedRepo.repo}/git/trees/${encodeURIComponent(defaultBranch)}?recursive=1`,
      token
    );
    const guideEntries = (treeData.tree || []).filter(
      (item) =>
        item.type === 'blob' &&
        typeof item.path === 'string' &&
        !item.path.includes('..') &&
        !/(^|\/)\.[^/]/.test(item.path) &&
        ALLOWLISTED_GUIDE_FILE.test(item.path)
    );

    const metaEntry = guideEntries.find((item) => item.path === 'docs/guide/_meta.json');
    if (!metaEntry) {
      manifestModules.push({
        ...mod,
        vectorIcon,
        iconSvg: loadVectorIconSvg(vectorIcon),
        documented: false,
        pageCount: 0,
        assetCount: 0,
        version: null,
        repoUrl: mod.repoUrl || null,
      visibility: mod.visibility || 'public',
        link: `/${mod.slug}/`,
      });
      continue;
    }

    const metaBlob = await githubFetchJson(
      `/repos/${parsedRepo.owner}/${parsedRepo.repo}/git/blobs/${metaEntry.sha}`,
      token
    );
    const meta = JSON.parse(Buffer.from(metaBlob.content, 'base64').toString('utf8'));

    const topicId = meta.slug || mod.slug;
    const topicLabel = meta.title || mod.title;
    const topicLink = `/${topicId}/`;
    const topicIcon = meta.icon || mod.icon;
    const resolvedVectorIcon = meta.vectorIcon || vectorIcon;
    const iconSvg = loadVectorIconSvg(resolvedVectorIcon);
    const version = await resolveGitHubVersion(
      mod,
      parsedRepo.owner,
      parsedRepo.repo,
      defaultBranch,
      token,
      meta.version
    );

    const targetDocsDir = path.join(contentDocsRoot, topicId);
    const targetAssetsDir = path.join(publicImagesRoot, topicId);
    fs.mkdirSync(targetDocsDir, { recursive: true });

    let assetCount = 0;
    for (const item of guideEntries) {
      if (item.path === 'docs/guide/_meta.json') {
        continue;
      }
      const relPath = item.path.slice('docs/guide/'.length);
      const blob = await githubFetchJson(
        `/repos/${parsedRepo.owner}/${parsedRepo.repo}/git/blobs/${item.sha}`,
        token
      );
      const buffer = Buffer.from(blob.content, 'base64');

      if (relPath.startsWith('assets/')) {
        const assetRel = relPath.slice('assets/'.length);
        const dst = path.join(targetAssetsDir, assetRel);
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.writeFileSync(dst, buffer);
        assetCount += 1;
      } else if (/\.(md|mdx)$/i.test(relPath)) {
        const dst = path.join(targetDocsDir, relPath);
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.writeFileSync(dst, buffer);
      }
    }

    const pageCount = countMarkdownFiles(targetDocsDir);
    manifestModules.push({
      ...mod,
      slug: topicId,
      title: topicLabel,
      vectorIcon: resolvedVectorIcon,
      iconSvg,
      documented: true,
      pageCount,
      assetCount,
      version,
      repoUrl: mod.repoUrl || null,
      visibility: mod.visibility || 'public',
      link: topicLink,
    });

    topics.push({
      id: topicId,
      label: topicLabel,
      link: topicLink,
      icon: topicIcon,
      ...(meta.badge ? { badge: meta.badge } : {}),
      items: Array.isArray(meta.sidebar) ? meta.sidebar : [{ label: 'Overview', slug: topicId }],
    });
  }

  writeManifest(manifestModules, topics, 'GitHub');
}

function syncFromLocal() {
  cleanSyncedDirectories();

  const manifestModules = [];
  const topics = createInitialTopics();

  for (const mod of MODULES_CATALOG) {
    const guideDir = mod.guideSourceDir
      ? path.join(repoRoot, mod.guideSourceDir)
      : path.join(repoRoot, 'site', 'modules', mod.moduleDir, 'docs', 'guide');
    const metaPath = path.join(guideDir, '_meta.json');
    const vectorIcon = mod.vectorIcon || '';

    if (!fs.existsSync(metaPath)) {
      manifestModules.push({
        ...mod,
        vectorIcon,
        iconSvg: loadVectorIconSvg(vectorIcon),
        documented: false,
        pageCount: 0,
        assetCount: 0,
        version: null,
        repoUrl: mod.repoUrl || null,
      visibility: mod.visibility || 'public',
        link: `/${mod.slug}/`,
      });
      continue;
    }

    const rawMeta = fs.readFileSync(metaPath, 'utf8');
    const meta = JSON.parse(rawMeta);

    const topicId = meta.slug || mod.slug;
    const topicLabel = meta.title || mod.title;
    const topicLink = `/${topicId}/`;
    const topicIcon = meta.icon || mod.icon;
    const resolvedVectorIcon = meta.vectorIcon || vectorIcon;
    const iconSvg = loadVectorIconSvg(resolvedVectorIcon);
    const version = resolveLocalVersion(mod, meta.version);

    const targetDocsDir = path.join(contentDocsRoot, topicId);
    const targetAssetsDir = path.join(publicImagesRoot, topicId);
    const sourceAssetsDir = path.join(guideDir, 'assets');

    copyGuideFiles(guideDir, targetDocsDir);
    const pageCount = countMarkdownFiles(targetDocsDir);
    const assetCount = copyAssetFiles(sourceAssetsDir, targetAssetsDir);

    manifestModules.push({
      ...mod,
      slug: topicId,
      title: topicLabel,
      vectorIcon: resolvedVectorIcon,
      iconSvg,
      documented: true,
      pageCount,
      assetCount,
      version,
      repoUrl: mod.repoUrl || null,
      visibility: mod.visibility || 'public',
      link: topicLink,
    });

    topics.push({
      id: topicId,
      label: topicLabel,
      link: topicLink,
      icon: topicIcon,
      ...(meta.badge ? { badge: meta.badge } : {}),
      items: Array.isArray(meta.sidebar) ? meta.sidebar : [{ label: 'Overview', slug: topicId }],
    });
  }

  writeManifest(manifestModules, topics, 'local workbench');
}

function writeManifest(manifestModules, topics, sourceLabel) {
  const manifest = {
    generatedAt: new Date().toISOString(),
    totalModules: manifestModules.length,
    documentedCount: manifestModules.filter((m) => m.documented).length,
    gettingStartedIconSvg: loadVectorIconSvg('book-2'),
    modules: manifestModules,
    topics,
  };

  fs.writeFileSync(
    path.join(generatedRoot, 'modules-manifest.json'),
    JSON.stringify(manifest, null, 2) + '\n',
    'utf8'
  );

  console.log(
    `Synced ${manifest.documentedCount}/${manifest.totalModules} documented modules into src/content/docs/ (source: ${sourceLabel}).`
  );
  for (const item of manifestModules.filter((m) => m.documented)) {
    console.log(
      `  - ${item.title} (/${item.slug}/): v${item.version}, ${item.pageCount} pages, ${item.assetCount} assets`
    );
  }
}

async function main() {
  fs.mkdirSync(contentDocsRoot, { recursive: true });
  fs.mkdirSync(publicImagesRoot, { recursive: true });
  fs.mkdirSync(generatedRoot, { recursive: true });

  const args = process.argv.slice(2);
  const sourceArg = args.find((arg) => arg.startsWith('--source='));
  const requestedSource = sourceArg ? sourceArg.slice('--source='.length) : 'auto';

  if (requestedSource === 'github') {
    await syncFromGitHub();
    return;
  }

  const monorepoModulesDir = path.join(repoRoot, 'site', 'modules');
  if (!fs.existsSync(monorepoModulesDir)) {
    const manifestFile = path.join(generatedRoot, 'modules-manifest.json');
    if (!fs.existsSync(manifestFile)) {
      console.error(
        'Standalone checkout is missing src/generated/modules-manifest.json. Run "npm run sync" in the ProcessWire workbench or "npm run sync:github" before building.'
      );
      process.exit(1);
    }
    const existing = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
    console.log(
      `Standalone checkout detected (no ../site/modules): keeping committed docs, assets, and manifest (${existing.documentedCount}/${existing.totalModules} documented).`
    );
    return;
  }

  syncFromLocal();
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
