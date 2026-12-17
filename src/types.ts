export type TrailingSlashMode = 'always' | 'never' | 'ignore';

export type RouteSourceType = 'file' | 'astro_component' | 'remote';

export interface CollectionMapping {
  /** Astro Content Collection name (for example "blog" or "guides"). */
  name: string;
  /** Repository-relative directory holding Markdown/MDX files (for example "src/content/blog"). */
  dir?: string;
  /**
   * URL route pattern containing `[slug]` or `[...slug]` (for example "/blog/[slug]").
   * Defaults to `/${name}/[slug]`.
   */
  routePattern?: string;
  /**
   * Set to "remote" for Astro 5 Content Layer collections backed by an external CMS/API loader
   * with no repository Markdown/MDX file.
   */
  sourceType?: 'file' | 'remote';
  /**
   * Explicit URL paths rendered by a remote-loader collection (used when sourceType === "remote").
   */
  remotePaths?: string[];
  /** Frontmatter boolean key marking unpublished drafts to exclude (defaults to "draft"). */
  draftField?: string;
  /** Frontmatter string key overriding the file slug (defaults to "slug"). */
  slugField?: string;
  /** Frontmatter string key overriding the full route path (defaults to "permalink"). */
  permalinkField?: string;
}

export interface AnchorGeniusAstroOptions {
  /** Output path relative to project root (defaults to ".anchorgenius/url-map.json"). */
  outputPath?: string;
  /** Astro `srcDir` relative to project root (defaults to "src"). */
  srcDir?: string;
  /** Astro `base` path (defaults to "/"). */
  base?: string;
  /** Astro `trailingSlash` setting (defaults to "ignore"). */
  trailingSlash?: TrailingSlashMode;
  /** Content collection mappings to scan. */
  collections?: CollectionMapping[];
  /** Include `src/pages/**` static Markdown/MDX/`.astro` routes (defaults to true). */
  includePages?: boolean;
  /** Throw an Error if two files resolve to the same URL path (defaults to true). */
  failOnCollision?: boolean;
}

export interface ManifestRouteEntry {
  file: string | null;
  collection: string | null;
  source_type: RouteSourceType;
}

export interface AnchorGeniusUrlManifest {
  version: '2.0';
  framework: 'astro';
  base: string;
  trailing_slash: TrailingSlashMode;
  routes: Record<string, ManifestRouteEntry>;
}

/** Minimal structural subset of Astro's integration API so zero runtime astro dependency is needed. */
export interface AstroIntegrationLike {
  name: string;
  hooks: {
    'astro:config:setup'?: (args: {
      config: {
        root?: URL;
        srcDir?: URL;
        base?: string;
        trailingSlash?: TrailingSlashMode;
      };
      logger?: { info(msg: string): void; warn(msg: string): void; error(msg: string): void };
    }) => void | Promise<void>;
    'astro:build:done'?: (args: {
      pages?: Array<{ pathname: string }>;
      logger?: { info(msg: string): void; warn(msg: string): void; error(msg: string): void };
    }) => void | Promise<void>;
  };
}
