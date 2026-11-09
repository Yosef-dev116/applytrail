# Releasing ApplyTrail

The extension is built and packaged, but nothing is submitted. These are the steps for you.

## Before you start

1. Run `npm ci && npm run check && npm run test:e2e`. All of it should pass.
2. Run `npm run package`. This writes `release/applytrail-1.0.0.zip`.
3. Load `dist/` once by hand: `chrome://extensions`, Developer mode, Load unpacked. Open a real job posting, click "Save this page", and check the result. The automated test cannot click the toolbar button, so this is the one check it does not cover.
4. Look at the screenshots in `store/screenshots/`. They use made-up sample jobs. Rerun `npm run screenshots` if you change the design.

## Host the privacy policy

The store needs a public URL for the policy.

1. Publish `store/PRIVACY.md` as-is. Options: GitHub Pages on a public repo, a page on your portfolio site, or a public gist.
2. Open the URL in a private window and make sure it loads without a login. This repo is private, so a link to it will not work.

## Register as a developer

1. Go to the Chrome Web Store Developer Dashboard: https://chrome.google.com/webstore/devconsole
2. Sign in with the Google account you want to own the extension.
3. Accept the developer agreement and pay the one-time registration fee of $5.
4. Set a support email in the account settings. The store shows it publicly.

## Upload and fill in the listing

1. In the dashboard, click **New item**.
2. Upload `release/applytrail-1.0.0.zip`. The dashboard reads `manifest.json` from the zip root.
3. On the **Store listing** tab, fill the fields from `store/listing.md`: description, category, language.
4. Upload the icon, 3 to 5 screenshots from `store/screenshots/`, and the small promo tile.
5. On the **Privacy practices** tab, paste the single purpose statement and each permission justification from `store/listing.md`.
6. Enter the privacy policy URL from the section above.
7. Answer the data questions as described below.
8. On the **Distribution** tab, choose visibility (Public, or Unlisted if you want to test first) and regions.

## Data questions

The extension stores your saved URLs and page titles, but only on the user's device, and sends nothing out. The dashboard lists data types such as "Web history" and "Website content". I could not check the dashboard's current wording from here. Read each question and its help text. My understanding is that data which never leaves the device does not count as collected, so you would leave the boxes unchecked. If the help text says otherwise, check the types that match and keep the "not transmitted, not sold" statements. Certify the Limited Use statements.

## Submit

1. Click **Submit for review**. The review usually takes a few days. It can take longer.
2. Fix anything the reviewer asks for. Common reasons for a rejection are a missing privacy policy URL, a permission without a justification, and screenshots that do not match the product.

## Later releases

1. Change `version` in `package.json`. The manifest and zip name follow it.
2. Run `npm run package`.
3. Upload the new zip as a new package version on the item's **Package** tab.
