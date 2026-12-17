import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import anchorgeniusAstro, { buildUrlManifest, writeUrlManifest } from '../src/index.ts';

function makeTempProject(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-astro-test-'));

  for (const [relPath, content] of Object.entries(files)) {
    const abs = path.join(dir, relPath);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content, 'utf8');
  }

  return dir;
}

describe('@anchorgenius/astro URL manifest generator', () => {
  it('maps custom frontmatter slugs, custom content folders, and excludes draft entries', () => {
    const root = makeTempProject({
      'content/articles/first-post.md': '---\ntitle: First\nslug: custom-grinder-guide\n---\n\nBody text.\n',
      'content/articles/nested/second.mdx': '---\ntitle: Second\n---\n\nMDX body.\n',
      'content/articles/unpublished.md': '---\ntitle: Draft\ndraft: true\n---\n\nHidden draft.\n',
      'content/articles/_helper.md': '---\ntitle: Helper\n---\n\nIgnored underscore file.\n',
      'src/pages/about.astro': '---\nconst title = "About";\n---\n<h1>{title}</h1>\n',
      'src/pages/guides/[slug].astro': '---\n// dynamic route template\n---\n',
    });

    try {
      const manifest = buildUrlManifest({
        rootDir: root,
        options: {
          collections: [{ name: 'articles', dir: 'content/articles', routePattern: '/guides/[...slug]' }],
        },
      });

      assert.equal(manifest.version, '2.0');
      assert.equal(manifest.framework, 'astro');
      assert.deepEqual(manifest.routes['/guides/custom-grinder-guide'], {
        file: 'content/articles/first-post.md',
        collection: 'articles',
        source_type: 'file',
      });
      assert.deepEqual(manifest.routes['/guides/nested/second'], {
        file: 'content/articles/nested/second.mdx',
        collection: 'articles',
        source_type: 'file',
      });
      assert.equal(manifest.routes['/guides/unpublished'], undefined);
      assert.equal(manifest.routes['/guides/_helper'], undefined);
      assert.deepEqual(manifest.routes['/about'], {
        file: 'src/pages/about.astro',
        collection: null,
        source_type: 'astro_component',
      });
      assert.equal(manifest.routes['/guides/[slug]'], undefined);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('applies Astro base and trailingSlash=always consistently', () => {
    const root = makeTempProject({
      'src/content/blog/pour-over.md': '---\ntitle: Pour Over\n---\n\nBrew guide.\n',
      'src/pages/index.md': '---\ntitle: Home\n---\n\nHome page.\n',
    });

    try {
      const manifest = buildUrlManifest({
        rootDir: root,
        options: {
          base: '/docs',
          trailingSlash: 'always',
          collections: [{ name: 'blog', routePattern: '/blog/[slug]' }],
        },
      });

      assert.equal(manifest.base, '/docs');
      assert.equal(manifest.trailing_slash, 'always');
      assert.deepEqual(manifest.routes['/docs/blog/pour-over/'], {
        file: 'src/content/blog/pour-over.md',
        collection: 'blog',
        source_type: 'file',
      });
      assert.deepEqual(manifest.routes['/docs/'], {
        file: 'src/pages/index.md',
        collection: null,
        source_type: 'file',
      });
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('marks remote Content Layer collections as source_type=remote with file=null', () => {
    const root = makeTempProject({});

    try {
      const manifest = buildUrlManifest({
        rootDir: root,
        options: {
          includePages: false,
          collections: [
            {
              name: 'headlessPosts',
              sourceType: 'remote',
              remotePaths: ['/news/launch', '/news/roadmap'],
            },
          ],
        },
      });

      assert.deepEqual(manifest.routes['/news/launch'], {
        file: null,
        collection: 'headlessPosts',
        source_type: 'remote',
      });
      assert.deepEqual(manifest.routes['/news/roadmap'], {
        file: null,
        collection: 'headlessPosts',
        source_type: 'remote',
      });
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('fails the build on duplicate URL to file collisions', () => {
    const root = makeTempProject({
      'src/content/blog/a.md': '---\ntitle: A\nslug: shared-url\n---\n\nA\n',
      'src/content/blog/b.md': '---\ntitle: B\nslug: shared-url\n---\n\nB\n',
    });

    try {
      assert.throws(
        () =>
          buildUrlManifest({
            rootDir: root,
            options: {
              collections: [{ name: 'blog', routePattern: '/blog/[slug]' }],
            },
          }),
        /URL collision on "\/blog\/shared-url"/,
      );
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('hooks into Astro astro:config:setup and astro:build:done and filters unbuilt routes', async () => {
    const root = makeTempProject({
      'src/content/blog/live.md': '---\ntitle: Live\n---\n\nLive content.\n',
      'src/content/blog/filtered-out.md': '---\ntitle: Filtered\n---\n\nNot built by getStaticPaths.\n',
    });

    try {
      const integration = anchorgeniusAstro({
        collections: [{ name: 'blog', routePattern: '/blog/[slug]' }],
      });

      const logs: string[] = [];
      const logger = {
        info: (msg: string) => logs.push(msg),
        warn: () => {},
        error: () => {},
      };

      await integration.hooks['astro:config:setup']?.({
        config: {
          root: pathToFileURL(root),
          srcDir: pathToFileURL(path.join(root, 'src')),
          base: '/',
          trailingSlash: 'never',
        },
        logger,
      });

      await integration.hooks['astro:build:done']?.({
        pages: [{ pathname: '/blog/live' }],
        logger,
      });

      const writtenPath = path.join(root, '.anchorgenius/url-map.json');
      assert.equal(fs.existsSync(writtenPath), true);

      const parsed = JSON.parse(fs.readFileSync(writtenPath, 'utf8'));
      assert.deepEqual(Object.keys(parsed.routes), ['/blog/live']);
      assert.equal(parsed.routes['/blog/filtered-out'], undefined);
      assert.ok(logs.some((l) => l.includes('Wrote 1 route mappings')));

      // Verify deterministic output on repeated writes.
      const firstBytes = fs.readFileSync(writtenPath, 'utf8');
      writeUrlManifest({
        rootDir: root,
        builtPages: [{ pathname: '/blog/live' }],
        options: {
          trailingSlash: 'never',
          collections: [{ name: 'blog', routePattern: '/blog/[slug]' }],
        },
      });
      assert.equal(fs.readFileSync(writtenPath, 'utf8'), firstBytes);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
