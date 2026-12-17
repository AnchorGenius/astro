import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeUrlManifest } from '../src/mapper.ts';

const exampleDir = path.dirname(fileURLToPath(import.meta.url));

const { outputPath, manifest } = writeUrlManifest({
  rootDir: exampleDir,
  options: {
    trailingSlash: 'never',
    collections: [
      {
        name: 'blog',
        dir: 'src/content/blog',
        routePattern: '/blog/[slug]',
      },
    ],
  },
});

assert.equal(manifest.version, '2.0');
assert.equal(manifest.framework, 'astro');
assert.deepEqual(manifest.routes['/blog/pour-over-basics'], {
  file: 'src/content/blog/pour-over-basics.md',
  collection: 'blog',
  source_type: 'file',
});
assert.deepEqual(manifest.routes['/blog/grinder-calibration'], {
  file: 'src/content/blog/custom-slug-post.mdx',
  collection: 'blog',
  source_type: 'file',
});
assert.deepEqual(manifest.routes['/about'], {
  file: 'src/pages/about.astro',
  collection: null,
  source_type: 'astro_component',
});
assert.equal(manifest.routes['/blog/draft-post'], undefined);

process.stdout.write(`[PASS] Astro 5 example manifest verified at ${outputPath}\n`);
