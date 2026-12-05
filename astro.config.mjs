import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import mermaid from 'astro-mermaid';
import starlightSidebarTopics from 'starlight-sidebar-topics';
import starlightLinksValidator from 'starlight-links-validator';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const manifestPath = path.join(__dirname, 'src', 'generated', 'modules-manifest.json');

let topics = [];
const topicPatterns = {};

if (fs.existsSync(manifestPath)) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  topics = Array.isArray(manifest.topics) ? manifest.topics : [];
  for (const topic of topics) {
    if (topic && typeof topic.id === 'string') {
      topicPatterns[topic.id] = [`/${topic.id}/**`];
    }
  }
}

export default defineConfig({
  site: 'https://docs.totoglu.com',
  integrations: [
    mermaid({
      autoTheme: true,
      enableLog: false,
    }),
    starlight({
      title: 'ProcessWire Module Docs',
      description:
        'End-user guides, Admin UI walkthroughs, and template recipes for trk/ ProcessWire 3 modules.',
      defaultLocale: 'root',
      locales: {
        root: {
          label: 'English',
          lang: 'en',
        },
      },
      customCss: ['./src/styles/custom.css'],
      components: {
        Sidebar: './src/components/Sidebar.astro',
      },
      expressiveCode: {
        themes: ['github-dark-default', 'github-light-default'],
        styleOverrides: {
          borderRadius: '0.625rem',
          codeFontSize: '0.875rem',
        },
      },
      pagefind: true,
      pagination: true,
      lastUpdated: false,
      plugins: [
        starlightSidebarTopics(topics, {
          topics: topicPatterns,
        }),
        starlightLinksValidator({
          errorOnRelativeLinks: false,
        }),
      ],
    }),
  ],
});
