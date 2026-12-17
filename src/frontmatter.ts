/**
 * Minimal, zero-dependency YAML frontmatter scalar reader for Astro Markdown/MDX files.
 *
 * Extracts top-level scalar fields (`draft`, `slug`, `permalink`, `title`, `description`)
 * without altering the file. Only inspects a leading `---` block at offset 0.
 */
export interface FrontmatterScalars {
  [key: string]: string | boolean | number | null;
}

export function parseFrontmatterScalars(content: string): FrontmatterScalars {
  const normalized = content.replace(/^\uFEFF/, '');
  const match = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(normalized);

  if (!match) {
    return {};
  }

  const yamlBlock = match[1];
  const result: FrontmatterScalars = {};

  for (const rawLine of yamlBlock.split(/\r?\n/)) {
    // Skip indented lines, list items, comments, and blank lines.
    if (/^\s/.test(rawLine) || rawLine.trim() === '' || rawLine.trim().startsWith('#')) {
      continue;
    }

    const kv = /^([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.*)$/.exec(rawLine);

    if (!kv) {
      continue;
    }

    const key = kv[1];
    let rawVal = kv[2].trim();

    if (rawVal === '' || rawVal === '~' || rawVal === 'null') {
      result[key] = null;
      continue;
    }

    // Strip unquoted trailing inline comment.
    if (!rawVal.startsWith('"') && !rawVal.startsWith("'")) {
      const commentIdx = rawVal.indexOf(' #');
      if (commentIdx !== -1) {
        rawVal = rawVal.slice(0, commentIdx).trim();
      }
    }

    if (rawVal === 'true' || rawVal === 'TRUE' || rawVal === 'True') {
      result[key] = true;
      continue;
    }

    if (rawVal === 'false' || rawVal === 'FALSE' || rawVal === 'False') {
      result[key] = false;
      continue;
    }

    if (
      (rawVal.startsWith('"') && rawVal.endsWith('"') && rawVal.length >= 2) ||
      (rawVal.startsWith("'") && rawVal.endsWith("'") && rawVal.length >= 2)
    ) {
      const quote = rawVal[0];
      const inner = rawVal.slice(1, -1);
      result[key] = quote === '"' ? inner.replace(/\\"/g, '"').replace(/\\\\/g, '\\') : inner.replace(/''/g, "'");
      continue;
    }

    if (/^-?\d+(?:\.\d+)?$/.test(rawVal)) {
      result[key] = Number(rawVal);
      continue;
    }

    result[key] = rawVal;
  }

  return result;
}
