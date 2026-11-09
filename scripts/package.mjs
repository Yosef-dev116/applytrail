// Zips dist/ into release/<slug>-<version>.zip with manifest.json at the zip root.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const brand = JSON.parse(readFileSync(join(root, 'brand.json'), 'utf8'));
const { version } = JSON.parse(readFileSync(join(dist, 'manifest.json'), 'utf8'));
const zip = join(root, 'release', `${brand.slug}-${version}.zip`);

if (!existsSync(join(dist, 'manifest.json'))) throw new Error('dist/manifest.json missing. Run: npm run build');
mkdirSync(dirname(zip), { recursive: true });
rmSync(zip, { force: true });
// -X drops extra file attributes. -D drops directory entries. -r recurses. Running inside dist/ keeps manifest.json at the root.
execFileSync('zip', ['-r', '-X', '-D', '-q', zip, '.'], { cwd: dist });

const listing = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).split('\n').filter(Boolean);
if (!listing.includes('manifest.json')) throw new Error('manifest.json is not at the zip root');
console.log(`Created ${zip}\n${listing.map((f) => `  ${f}`).join('\n')}`);
