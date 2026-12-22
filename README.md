# @anchorgenius/astro

Build-time Astro integration that emits a deterministic `.anchorgenius/url-map.json` manifest mapping your live site URLs to their exact Markdown or MDX content files in Git.

## Why build-time manifest + GitHub PRs?

- **Zero write credentials on your production Astro server**: Your edge or static host never holds a GitHub write token or exposes a write endpoint.
- **Exact URL-to-file resolution**: Handles custom `slug` or `permalink` frontmatter, custom content directories, Astro `base`, and `trailingSlash` settings.
- **Fail-closed safety**: Excludes drafts, fails the build on duplicate URL collisions, marks `.astro` components as `astro_component`, and marks external CMS loaders as `remote` so AnchorGenius never tries to rewrite code templates.

## Install and Configure

```bash
npm install -D @anchorgenius/astro
```

```js
// astro.config.mjs
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import anchorgeniusAstro from '@anchorgenius/astro';

export default defineConfig({
  site: 'https://brew.example',
  integrations: [
    mdx(),
    anchorgeniusAstro({
      collections: [
        { name: 'blog', dir: 'src/content/blog', routePattern: '/blog/[slug]' },
      ],
    }),
  ],
});
```

Run `astro build` (or `npx anchorgenius-astro map`) and commit `.anchorgenius/url-map.json`. You can verify the committed manifest in CI with `npx anchorgenius-astro verify`.

Then connect your GitHub repository in AnchorGenius with `driver: "github"` and `config.framework: "astro"`.

See [`example/README.md`](./example/README.md) for a complete runnable Astro 5 site and end-to-end verification script.

## Build and Tests

Consuming the compiled package requires Node 20 or newer. Running the TypeScript test suite directly from source requires Node 22.18 or newer:

```bash
npm test
npm run verify:example
npm run build
```
