// Packages the built dist/ into a Chrome Web Store upload zip under release/.
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const dist = resolve(root, 'dist');

if (!existsSync(resolve(dist, 'manifest.json'))) {
  console.error('dist/manifest.json not found — run `npm run build` first.');
  process.exit(1);
}

const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const releaseDir = resolve(root, 'release');
mkdirSync(releaseDir, { recursive: true });

const zipPath = resolve(releaseDir, `${pkg.name}-v${pkg.version}.zip`);
rmSync(zipPath, { force: true });

// Zip the *contents* of dist/ (manifest must be at the archive root for the store).
execFileSync('zip', ['-r', '-X', zipPath, '.', '-x', '*.DS_Store'], {
  cwd: dist,
  stdio: 'inherit',
});

console.log(`\n✓ Web Store package: release/${pkg.name}-v${pkg.version}.zip`);
