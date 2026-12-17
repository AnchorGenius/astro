import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import anchorgeniusAstro from '@anchorgenius/astro';

export default defineConfig({
  site: 'https://brew.example',
  trailingSlash: 'never',
  integrations: [
    mdx(),
    anchorgeniusAstro({
      collections: [
        {
          name: 'blog',
          dir: 'src/content/blog',
          routePattern: '/blog/[slug]',
        },
      ],
    }),
  ],
});
