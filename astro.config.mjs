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
      title: 'TOTOGLU STUDIO',
      description:
        'End-user guides, Admin UI walkthroughs, and template recipes for TOTOGLU STUDIO ProcessWire 3 modules and Composer packages.',
      favicon: '/favicon.svg',
      logo: {
        light: './src/assets/totoglu-logo-light.svg',
        dark: './src/assets/totoglu-logo-dark.svg',
        alt: 'TOTOGLU STUDIO',
        replacesTitle: false,
      },
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/trk' },
        { icon: 'external', label: 'totoglu.com', href: 'https://totoglu.com' },
      ],
      head: [
        {
          tag: 'meta',
          attrs: { property: 'og:image', content: 'https://docs.totoglu.com/og-image.png' },
        },
        {
          tag: 'meta',
          attrs: { property: 'og:image:width', content: '1200' },
        },
        {
          tag: 'meta',
          attrs: { property: 'og:image:height', content: '630' },
        },
        {
          tag: 'meta',
          attrs: {
            property: 'og:image:alt',
            content: 'TOTOGLU STUDIO — ProcessWire 3 Modules & Packages Documentation',
          },
        },
        {
          tag: 'meta',
          attrs: { name: 'twitter:card', content: 'summary_large_image' },
        },
        {
          tag: 'meta',
          attrs: { name: 'twitter:image', content: 'https://docs.totoglu.com/og-image.png' },
        },
      ],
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
        Footer: './src/components/Footer.astro',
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
