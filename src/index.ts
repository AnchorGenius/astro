import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildUrlManifest, writeUrlManifest } from './mapper.ts';
import type { AnchorGeniusAstroOptions, AstroIntegrationLike, TrailingSlashMode } from './types.ts';

export { buildUrlManifest, writeUrlManifest, formatRoutePath, canonicalComparisonKey } from './mapper.ts';
export { parseFrontmatterScalars } from './frontmatter.ts';
export type {
  AnchorGeniusAstroOptions,
  AnchorGeniusUrlManifest,
  AstroIntegrationLike,
  CollectionMapping,
  ManifestRouteEntry,
  RouteSourceType,
  TrailingSlashMode,
} from './types.ts';

/**
 * Build-time Astro integration that emits `.anchorgenius/url-map.json` during `astro build`.
 *
 * Keeps zero write credentials on your production Astro host: AnchorGenius reads the committed
 * manifest from GitHub and opens surgical Pull Requests against Markdown/MDX content files.
 */
export default function anchorgeniusAstro(options: AnchorGeniusAstroOptions = {}): AstroIntegrationLike {
  let rootDir = process.cwd();
  let srcDir = options.srcDir ?? 'src';
  let base = options.base ?? '/';
  let trailingSlash: TrailingSlashMode = options.trailingSlash ?? 'ignore';

  return {
    name: '@anchorgenius/astro',
    hooks: {
      'astro:config:setup': ({ config }) => {
        if (config.root) {
          rootDir = fileURLToPath(config.root);
        }

        if (config.srcDir && !options.srcDir) {
          const absSrc = fileURLToPath(config.srcDir);
          srcDir = path.relative(rootDir, absSrc).split(path.sep).join('/') || 'src';
        }

        if (typeof config.base === 'string' && !options.base) {
          base = config.base;
        }

        if (config.trailingSlash && !options.trailingSlash) {
          trailingSlash = config.trailingSlash;
        }
      },
      'astro:build:done': ({ pages, logger }) => {
        const { outputPath, manifest } = writeUrlManifest({
          rootDir,
          builtPages: pages,
          options: {
            ...options,
            srcDir,
            base,
            trailingSlash,
          },
        });

        const count = Object.keys(manifest.routes).length;
        logger?.info(`Wrote ${count} route mappings to ${path.relative(rootDir, outputPath)}`);
      },
    },
  };
}
