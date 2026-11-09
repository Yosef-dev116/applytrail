# ApplyTrail

A small Chrome extension for job seekers. Open a job posting, click once, and the posting is saved to a list. You then track each application from Saved to Offer.

I built it after sending more than 280 applications and losing track of which ones I had finished.

## What it does

- **Save this page.** One click saves the page title, URL, host name, company, job title, and today's date.
- **Company and job title detection.** It reads, in this order: the page's JSON-LD `JobPosting` data, the `og:site_name` and `og:title` tags, patterns in the page title ("Role at Company", "Role - Company", "Role | Company"), and last the host name. You can edit anything it gets wrong.
- **Status.** Each job is Saved, Applied, Interviewing, Offer, or Rejected. Moving a job to Applied sets the applied date.
- **Notes, edit, delete.** Each entry has editable company, title, and notes.
- **Search and filters.** Search box, filter chips with a count per status, and an empty state.
- **No duplicates.** Saving the same posting again updates the existing entry. The link is compared without `utm_*` parameters, a few other tracking parameters, the `#hash`, and a trailing slash.
- **Export.** CSV for spreadsheets. JSON to back up and restore the whole list.

## Privacy

Everything is stored in `chrome.storage.local` on your computer. The extension makes no network requests. It has no analytics, no accounts, and no remote code. The full policy is in [store/PRIVACY.md](store/PRIVACY.md).

CSV export protects against spreadsheet formula injection. A cell that starts with `=`, `+`, `-`, `@`, a tab, or a carriage return gets a leading apostrophe. Cells with commas, quotes, or line breaks are quoted.

## Install from source

You need Node.js 22 or newer. CI uses Node 22.

```sh
npm ci
npm run build
```

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked** and choose the `dist/` folder.
4. Pin the extension, open a job posting, and click the toolbar icon.

## Development

| Command | What it does |
| --- | --- |
| `npm run build` | Bundles the popup with esbuild and writes `dist/` |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Builds, then runs one end-to-end test in the installed Google Chrome (Playwright) |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript, no emit |
| `npm run check` | Lint, typecheck, unit tests, and build |
| `npm run package` | Builds and writes `release/applytrail-1.0.0.zip` for the Chrome Web Store |
| `npm run icons` | Redraws the PNG icons from the SVG mark in `scripts/mark.mjs` |
| `npm run screenshots` | Rebuilds, then regenerates the store screenshots and promo tile in `store/screenshots/` |

Where things are:

- `src/detect.ts`: company and title detection. Pure functions.
- `src/csv.ts`: CSV export and injection guard.
- `src/url.ts`: URL normalizing.
- `src/store.ts`: list logic (save, update, filter, backup) and the `chrome.storage.local` calls.
- `src/collect.ts`: the one function injected into the page. It only reads.
- `src/popup.*`: the popup.

To rename the product, change `brand.json` and run `npm run build`. The name, manifest, zip file name, and screenshots all come from it. The icons and the promo tile text are drawn from `scripts/mark.mjs` and `brand.json`. Rerun `npm run icons` and `npm run screenshots` after a visual change.

### About the end-to-end test

Recent branded Chrome builds ignore the `--load-extension` flag. The test loads the extension through the DevTools protocol (`Extensions.loadUnpacked`) instead. A test cannot click the toolbar button, so it cannot receive the `activeTab` grant. The test therefore loads a second copy of `dist/` with one extra host permission for its local fixture server. The test also opens the unmodified `dist/` popup to check that the shipped build loads. See the comment at the top of `e2e/popup.spec.ts`.

## Permissions

| Permission | Why |
| --- | --- |
| `storage` | Keeps your saved jobs in `chrome.storage.local`. |
| `activeTab` | Lets the extension read the URL and title of the tab you are on, only after you open the popup. It gives no access to other tabs. |
| `scripting` | Runs one small read-only function in the active tab when you click "Save this page". It reads the page title, two meta tags, and any JSON-LD data. |

The extension requests no host permissions and has no content scripts. It does not run on a page until you click "Save this page".

## Limits

- It cannot read pages Chrome blocks, such as `chrome://` pages and the Chrome Web Store. For those it says so and saves nothing.
- Detection is a best guess. Pages with unusual titles can give a wrong company or title. Edit the entry.
- The list lives in this browser profile. It does not sync between computers. Use the JSON backup to move it.

## License

MIT
