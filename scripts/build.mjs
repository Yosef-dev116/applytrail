// One command: npm run build. Produces dist/, ready for "Load unpacked".
import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const brand = JSON.parse(readFileSync(join(root, 'brand.json'), 'utf8'));
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

if (brand.description.length > 132) throw new Error('brand.description must be 132 characters or fewer');
if (!existsSync(join(root, 'assets/icons/icon-128.png'))) throw new Error('Icons missing. Run: npm run icons');

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

await build({
  entryPoints: [join(root, 'src/popup.ts')],
  outfile: join(dist, 'popup.js'),
  bundle: true,
  format: 'iife',
  target: 'chrome120',
  // No minify: easier for store reviewers to read, and the injected function stays intact.
  minify: false,
  legalComments: 'none',
  logLevel: 'warning',
});

writeFileSync(
  join(dist, 'popup.html'),
  readFileSync(join(root, 'src/popup.html'), 'utf8').replaceAll('__BRAND_NAME__', brand.name),
);
cpSync(join(root, 'src/popup.css'), join(dist, 'popup.css'));
cpSync(join(root, 'assets/icons'), join(dist, 'icons'), { recursive: true });

const manifest = {
  manifest_version: 3,
  name: brand.name,
  version: pkg.version,
  description: brand.description,
  minimum_chrome_version: '110',
  action: {
    default_title: `Save this page to ${brand.name}`,
    default_popup: 'popup.html',
    default_icon: { 16: 'icons/icon-16.png', 48: 'icons/icon-48.png', 128: 'icons/icon-128.png' },
  },
  icons: { 16: 'icons/icon-16.png', 48: 'icons/icon-48.png', 128: 'icons/icon-128.png' },
  permissions: ['storage', 'activeTab', 'scripting'],
};
writeFileSync(join(dist, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`Built ${brand.name} ${pkg.version} -> dist/`);
