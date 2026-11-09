# Chrome Web Store listing

Copy each section into the matching field in the developer dashboard.

## Name

ApplyTrail

## Short description (manifest `description`, 132 characters or fewer)

Save a job posting in one click and track its status from saved to offer. Your list stays on your device.

## Detailed description

ApplyTrail helps you keep track of job applications.

Open a job posting and click the ApplyTrail button. The extension saves the page title, the link, the company, the job title, and today's date. You can fix the company and title if it guesses wrong.

Then track each job as Saved, Applied, Interviewing, Offer, or Rejected. When you mark a job Applied, the applied date is filled in for you. Add notes to any job. Search your list, filter it by status, and see how many jobs are in each status.

If you save the same posting twice, ApplyTrail updates the existing entry. It ignores tracking parameters (utm_*) and the #hash when it compares links.

You can export your list as a CSV file for a spreadsheet, or back it up and restore it as a JSON file. The CSV export protects against spreadsheet formula injection: cells that start with =, +, -, @, a tab, or a carriage return get a leading apostrophe.

Privacy: your list is stored on your computer in Chrome's local extension storage. ApplyTrail makes no network requests. It has no accounts, no analytics, no ads, and no remote code.

How it reads a page: ApplyTrail does nothing on a page until you click "Save this page". Then it reads the page title, a few meta tags, and any job posting data the page publishes. It cannot read pages Chrome blocks, such as chrome:// pages and the Chrome Web Store.

Limits: the company and title detection is a best guess. Your list does not sync between computers. Use the JSON backup to move it.

## Single purpose statement

ApplyTrail has one purpose: to let a job seeker save a job posting from the current page and track the status of their application to it.

## Permission justifications

Paste these into the "Privacy practices" tab.

- **storage**: Stores the user's saved jobs, statuses, and notes in `chrome.storage.local` on their device. This is the only place data is kept.
- **activeTab**: Gives temporary access to the tab the user is on, only after the user opens the extension. The extension uses it to read that tab's URL and title and to run the read-only reader below. It gives no access to other tabs.
- **scripting**: Calls `chrome.scripting.executeScript` once, on the active tab, when the user clicks "Save this page". The injected function only reads the page title, the `og:site_name` and `og:title` meta tags, and JSON-LD job posting data. It changes nothing on the page and sends nothing anywhere.

Host permissions: none requested. Content scripts: none.

Remote code: no. All JavaScript is in the package.

## Data use disclosures (Privacy practices tab)

- The extension does not collect or transmit user data. The saved URL, page title, status, and notes stay in `chrome.storage.local` on the user's device. They are never sent to the developer or to any third party.
- Certify all three Limited Use statements: no selling of user data, no use or transfer unrelated to the single purpose, no use for creditworthiness or lending.
- "Does this item use remote code?": No.
- Privacy policy URL: the public URL where you host `store/PRIVACY.md` (see RELEASING.md).

Note: the dashboard asks which data types the extension "collects". The extension only stores data locally. See the note in RELEASING.md about how to answer.

## Category

Productivity (suggested). "Workflow & Planning" is the closest sub-category if the dashboard offers one.

## Language

English

## Images

- Icon: 128x128, in the package (`icons/icon-128.png`)
- Screenshots (1280x800), in `store/screenshots/`:
  1. `01-saved-jobs.png`
  2. `02-filter-by-status.png`
  3. `03-notes.png`
  4. `04-dark-mode.png`
  5. `05-export.png`
- Small promo tile (440x280): `store/screenshots/promo-small-440x280.png`
- Marquee promo tile (1400x560): not made. It is optional.
