import fs from 'node:fs';
import path from 'node:path';
import { parseFrontmatterScalars } from './frontmatter.ts';
import type {
  AnchorGeniusAstroOptions,
  AnchorGeniusUrlManifest,
  CollectionMapping,
  ManifestRouteEntry,
  TrailingSlashMode,
} from './types.ts';

const CONTENT_EXTENSIONS = new Set(['.md', '.mdx', '.markdown']);
const PAGE_EXTENSIONS = new Set(['.md', '.mdx', '.markdown', '.astro', '.html', '.htm']);

export interface BuildManifestInput {
  rootDir: string;
  options?: AnchorGeniusAstroOptions;
  /** Optional list of built route pathnames from Astro's `astro:build:done` hook. */
  builtPages?: Array<{ pathname: string }>;
}

/**
 * Normalizes a URL path applying Astro's `base` and `trailingSlash` settings.
 */
export function formatRoutePath(rawPath: string, base = '/', trailingSlash: TrailingSlashMode = 'ignore'): string {
  const cleanBase = normalizeBase(base);
  let p = rawPath.trim().replace(/\\/g, '/');
  p = p.replace(/\/{2,}/g, '/');

  if (!p.startsWith('/')) {
    p = `/${p}`;
  }

  // Prepend base if configured and not already prefixed.
  if (cleanBase !== '/') {
    if (p === '/') {
      p = cleanBase;
    } else if (p !== cleanBase && !p.startsWith(`${cleanBase}/`)) {
      p = `${cleanBase}${p}`;
    }
  }

  p = p.replace(/\/{2,}/g, '/');

  if (p === '/') {
    return '/';
  }

  if (trailingSlash === 'always') {
    return p.endsWith('/') ? p : `${p}/`;
  }

  if (trailingSlash === 'never') {
    const stripped = p.replace(/\/+$/, '');
    return stripped === '' ? '/' : stripped;
  }

  // For "ignore", canonicalize non-root paths without trailing slash for deterministic matching.
  const stripped = p.replace(/\/+$/, '');
  return stripped === '' ? '/' : stripped;
}

/**
 * Normalizes a path for collision and built-route comparison (strips trailing slash except root).
 */
export function canonicalComparisonKey(urlPath: string): string {
  const cleaned = urlPath.trim().replace(/\\/g, '/').replace(/\/{2,}/g, '/');
  const withLead = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
  const stripped = withLead.replace(/\/+$/, '');
  return stripped === '' ? '/' : stripped;
}

function normalizeBase(base: string): string {
  const trimmed = base.trim().replace(/\\/g, '/');

  if (trimmed === '' || trimmed === '/') {
    return '/';
  }

  const withLead = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return withLead.replace(/\/+$/, '') || '/';
}

function toPosixRelative(rootDir: string, absoluteFile: string): string {
  return path.relative(rootDir, absoluteFile).split(path.sep).join('/');
}

function walkFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) {
    return [];
  }

  const out: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    const full = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      // Astro ignores underscore-prefixed private folders inside src/pages and collections.
      if (entry.name.startsWith('_') || entry.name.startsWith('.')) {
        continue;
      }

      out.push(...walkFiles(full));
      continue;
    }

    if (entry.isFile()) {
      if (entry.name.startsWith('_') || entry.name.startsWith('.')) {
        continue;
      }

      out.push(full);
    }
  }

  return out;
}

function deriveSlugFromRelativeFile(relWithinDir: string): string {
  const posix = relWithinDir.split(path.sep).join('/');
  const noExt = posix.replace(/\.(md|mdx|markdown|astro|html|htm)$/i, '');
  const noIndex = noExt.replace(/(?:^|\/)index$/i, '');
  return noIndex.replace(/^\/+|\/+$/g, '');
}

function applyRoutePattern(pattern: string, slug: string): string {
  const cleanSlug = slug.replace(/^\/+|\/+$/g, '');

  if (pattern.includes('[...slug]')) {
    return pattern.replace('[...slug]', cleanSlug);
  }

  if (pattern.includes('[slug]')) {
    return pattern.replace('[slug]', cleanSlug);
  }

  const basePattern = pattern.replace(/\/+$/, '');
  return cleanSlug === '' ? basePattern || '/' : `${basePattern}/${cleanSlug}`;
}

function registerRoute(
  routesByKey: Map<string, { formattedPath: string; entry: ManifestRouteEntry }>,
  formattedPath: string,
  entry: ManifestRouteEntry,
  failOnCollision: boolean,
): void {
  const key = canonicalComparisonKey(formattedPath);
  const existing = routesByKey.get(key);

  if (existing) {
    // Prefer an explicit content-collection entry over a dynamic `[slug].astro` file,
    // but two concrete content files mapping to the same URL MUST fail the build!
    const existingLabel = existing.entry.file ?? `remote:${existing.entry.collection ?? 'unknown'}`;
    const nextLabel = entry.file ?? `remote:${entry.collection ?? 'unknown'}`;

    if (failOnCollision) {
      throw new Error(
        `AnchorGenius Astro URL collision on "${formattedPath}": both "${existingLabel}" and "${nextLabel}" resolve to the same URL.`,
      );
    }

    return;
  }

  routesByKey.set(key, { formattedPath, entry });
}

function scanCollection(
  rootDir: string,
  srcDir: string,
  collection: CollectionMapping,
  base: string,
  trailingSlash: TrailingSlashMode,
  failOnCollision: boolean,
  routesByKey: Map<string, { formattedPath: string; entry: ManifestRouteEntry }>,
): void {
  if (collection.sourceType === 'remote') {
    const remotePaths = collection.remotePaths ?? [];

    for (const rawRemotePath of remotePaths) {
      const formatted = formatRoutePath(rawRemotePath, base, trailingSlash);
      registerRoute(
        routesByKey,
        formatted,
        {
          file: null,
          collection: collection.name,
          source_type: 'remote',
        },
        failOnCollision,
      );
    }

    return;
  }

  const relDir = collection.dir ?? path.posix.join(srcDir, 'content', collection.name);
  const absDir = path.resolve(rootDir, relDir);
  const routePattern = collection.routePattern ?? `/${collection.name}/[slug]`;
  const draftField = collection.draftField ?? 'draft';
  const slugField = collection.slugField ?? 'slug';
  const permalinkField = collection.permalinkField ?? 'permalink';

  for (const absFile of walkFiles(absDir)) {
    const ext = path.extname(absFile).toLowerCase();

    if (!CONTENT_EXTENSIONS.has(ext)) {
      continue;
    }

    const content = fs.readFileSync(absFile, 'utf8');
    const fm = parseFrontmatterScalars(content);

    // Exclude draft entries cleanly.
    if (fm[draftField] === true) {
      continue;
    }

    const relWithinDir = path.relative(absDir, absFile);
    let rawRoute: string;

    if (typeof fm[permalinkField] === 'string' && fm[permalinkField].trim() !== '') {
      rawRoute = fm[permalinkField].trim();
    } else if (typeof fm[slugField] === 'string' && fm[slugField].trim() !== '') {
      rawRoute = applyRoutePattern(routePattern, fm[slugField].trim());
    } else {
      rawRoute = applyRoutePattern(routePattern, deriveSlugFromRelativeFile(relWithinDir));
    }

    const formatted = formatRoutePath(rawRoute, base, trailingSlash);
    registerRoute(
      routesByKey,
      formatted,
      {
        file: toPosixRelative(rootDir, absFile),
        collection: collection.name,
        source_type: 'file',
      },
      failOnCollision,
    );
  }
}

function scanPages(
  rootDir: string,
  srcDir: string,
  base: string,
  trailingSlash: TrailingSlashMode,
  failOnCollision: boolean,
  routesByKey: Map<string, { formattedPath: string; entry: ManifestRouteEntry }>,
): void {
  const pagesDir = path.resolve(rootDir, srcDir, 'pages');

  for (const absFile of walkFiles(pagesDir)) {
    const ext = path.extname(absFile).toLowerCase();

    if (!PAGE_EXTENSIONS.has(ext)) {
      continue;
    }

    const relWithinPages = path.relative(pagesDir, absFile).split(path.sep).join('/');

    // Skip dynamic route templates (for example [slug].astro, [...slug].astro) because concrete
    // collection entries map their rendered URLs.
    if (/\[[^\]]+\]/.test(relWithinPages)) {
      continue;
    }

    if (CONTENT_EXTENSIONS.has(ext)) {
      const content = fs.readFileSync(absFile, 'utf8');
      const fm = parseFrontmatterScalars(content);

      if (fm.draft === true) {
        continue;
      }
    }

    const slug = deriveSlugFromRelativeFile(relWithinPages);
    const rawRoute = slug === '' ? '/' : `/${slug}`;
    const formatted = formatRoutePath(rawRoute, base, trailingSlash);
    const sourceType = ext === '.astro' ? 'astro_component' : 'file';

    registerRoute(
      routesByKey,
      formatted,
      {
        file: toPosixRelative(rootDir, absFile),
        collection: null,
        source_type: sourceType,
      },
      failOnCollision,
    );
  }
}

/**
 * Generates a deterministic `.anchorgenius/url-map.json` manifest for an Astro project.
 */
export function buildUrlManifest(input: BuildManifestInput): AnchorGeniusUrlManifest {
  const options = input.options ?? {};
  const rootDir = path.resolve(input.rootDir);
  const srcDir = (options.srcDir ?? 'src').replace(/^\/+|\/+$/g, '') || 'src';
  const base = normalizeBase(options.base ?? '/');
  const trailingSlash: TrailingSlashMode = options.trailingSlash ?? 'ignore';
  const failOnCollision = options.failOnCollision ?? true;
  const includePages = options.includePages ?? true;

  const routesByKey = new Map<string, { formattedPath: string; entry: ManifestRouteEntry }>();

  for (const collection of options.collections ?? []) {
    scanCollection(rootDir, srcDir, collection, base, trailingSlash, failOnCollision, routesByKey);
  }

  if (includePages) {
    scanPages(rootDir, srcDir, base, trailingSlash, failOnCollision, routesByKey);
  }

  // When Astro's `astro:build:done` hook passes the actual built routes, keep only routes that were
  // genuinely built (preventing unbuilt drafts or filtered collection entries from appearing live).
  const builtKeys =
    input.builtPages && input.builtPages.length > 0
      ? new Set(input.builtPages.map((p) => canonicalComparisonKey(formatRoutePath(p.pathname, base, trailingSlash))))
      : null;

  const sortedEntries = [...routesByKey.entries()]
    .filter(([key]) => builtKeys === null || builtKeys.has(key))
    .sort((a, b) => a[1].formattedPath.localeCompare(b[1].formattedPath));

  const routes: Record<string, ManifestRouteEntry> = {};

  for (const [, value] of sortedEntries) {
    routes[value.formattedPath] = value.entry;
  }

  return {
    version: '2.0',
    framework: 'astro',
    base,
    trailing_slash: trailingSlash,
    routes,
  };
}

/**
 * Builds and writes the manifest deterministically to `.anchorgenius/url-map.json` (or custom outputPath).
 */
export function writeUrlManifest(input: BuildManifestInput): { outputPath: string; manifest: AnchorGeniusUrlManifest } {
  const manifest = buildUrlManifest(input);
  const relOutput = input.options?.outputPath ?? '.anchorgenius/url-map.json';
  const absOutput = path.resolve(input.rootDir, relOutput);

  fs.mkdirSync(path.dirname(absOutput), { recursive: true });
  fs.writeFileSync(absOutput, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  return { outputPath: absOutput, manifest };
}
