#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { buildUrlManifest, writeUrlManifest } from './mapper.ts';
import type { AnchorGeniusAstroOptions } from './types.ts';

function usage(): void {
  process.stderr.write(
    'Usage:\n  anchorgenius-astro map [--root <dir>] [--config <json-file>] [--output <.anchorgenius/url-map.json>]\n  anchorgenius-astro verify [--root <dir>] [--config <json-file>] [--output <.anchorgenius/url-map.json>]\n',
  );
}

function parseArgs(argv: string[]): { command: string; root: string; configPath?: string; output?: string } {
  const command = argv[0] ?? 'map';
  let root = process.cwd();
  let configPath: string | undefined;
  let output: string | undefined;

  for (let i = 1; i < argv.length; i++) {
    const flag = argv[i];
    const next = argv[i + 1];

    if (flag === '--root' && next) {
      root = path.resolve(next);
      i++;
    } else if (flag === '--config' && next) {
      configPath = path.resolve(next);
      i++;
    } else if (flag === '--output' && next) {
      output = next;
      i++;
    }
  }

  return { command, root, configPath, output };
}

function loadOptions(configPath?: string, output?: string): AnchorGeniusAstroOptions {
  let parsed: AnchorGeniusAstroOptions = {};

  if (configPath) {
    parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as AnchorGeniusAstroOptions;
  }

  if (output) {
    parsed.outputPath = output;
  }

  return parsed;
}

const args = parseArgs(process.argv.slice(2));

if (args.command !== 'map' && args.command !== 'verify') {
  usage();
  process.exit(1);
}

const options = loadOptions(args.configPath, args.output);

if (args.command === 'map') {
  const { outputPath, manifest } = writeUrlManifest({ rootDir: args.root, options });
  process.stdout.write(`Wrote ${Object.keys(manifest.routes).length} routes to ${outputPath}\n`);
  process.exit(0);
}

const expected = `${JSON.stringify(buildUrlManifest({ rootDir: args.root, options }), null, 2)}\n`;
const target = path.resolve(args.root, options.outputPath ?? '.anchorgenius/url-map.json');

if (!fs.existsSync(target)) {
  process.stderr.write(`Manifest not found at ${target}. Run "anchorgenius-astro map" first.\n`);
  process.exit(1);
}

const actual = fs.readFileSync(target, 'utf8');

if (actual !== expected) {
  process.stderr.write(`Manifest drift detected at ${target}. Run "anchorgenius-astro map" and commit the updated file.\n`);
  process.exit(1);
}

process.stdout.write(`Manifest verified cleanly (${target}).\n`);
