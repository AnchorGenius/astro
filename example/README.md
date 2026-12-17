# Astro 5 + AnchorGenius Example

This example shows how to wire `@anchorgenius/astro` into an Astro 5 Content Layer project and connect it to AnchorGenius via the `github` driver (`config.framework = "astro"`).

## 1. Generate and commit `.anchorgenius/url-map.json`

When you run `npm run build` (or `node verify-example.ts`), `@anchorgenius/astro` emits `.anchorgenius/url-map.json` mapping every built URL to its source file:

- `/blog/pour-over-basics` -> `src/content/blog/pour-over-basics.md` (`source_type: "file"`)
- `/blog/grinder-calibration` -> `src/content/blog/custom-slug-post.mdx` (`source_type: "file"`, respecting custom frontmatter `slug`)
- `/about` -> `src/pages/about.astro` (`source_type: "astro_component"`, refused for body edits)
- `src/content/blog/draft-post.md` is excluded (`draft: true`)

Commit `.anchorgenius/url-map.json` to your default branch (or keep it updated in CI).

## 2. Connect the repository in AnchorGenius

Create a fine-grained GitHub Personal Access Token scoped only to this repository with **Contents: Read and write** and **Pull requests: Read and write**.

```bash
cat <<'EOF' > /tmp/gh-creds.json
{"token":"github_pat_replace_me"}
EOF

php artisan integrations:create "$ANCHORGENIUS_WEBSITE_ID" \
  --driver=github \
  --label="Astro Marketing Site" \
  --config='{"repo":"your-org/your-astro-site","branch":"main","framework":"astro","content_root":"src/content"}' \
  --credentials-file=/tmp/gh-creds.json \
  --webhook-secret-file=/tmp/gh-webhook-secret.txt

rm -f /tmp/gh-creds.json /tmp/gh-webhook-secret.txt
```

Add a GitHub repository webhook for **Pull requests** pointing to:

```text
https://anchorgenius.com/api/v1/webhooks/github/<integration_id>
```

## 3. Probe, inspect, dry-run, open PR, and verify

```bash
php artisan integrations:probe "$ANCHORGENIUS_WEBSITE_ID" "$INTEGRATION_ID"
php artisan pages:cms-document "$ANCHORGENIUS_WEBSITE_ID" "$PAGE_ID"
php artisan patches:propose "$ANCHORGENIUS_WEBSITE_ID" \
  --kind=internal_link \
  --source-page="$PAGE_ID" \
  --target-page="$TARGET_PAGE_ID" \
  --before="read our coffee grinder guide before brewing your morning cup." \
  --anchor="coffee grinder guide" \
  --dry-run
```

Remove `--dry-run`, run `patches:open`, review and merge the Pull Request in GitHub, and let the signed webhook queue verification once your site deploys.

## 4. Run the offline verification script

```bash
node verify-example.ts
```
