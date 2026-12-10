# v32 — colour themes and clearer contrast, 10 December 2026

Use **Style-by-Rinero-v32-upload.zip**. It includes everything from v31 plus:

1. **Three colour themes**, chosen from the swatch button in the header (also on phones) and saved on each device only: **Night gold** (default), **Day cream** (light) and **Deep sea** (blue). This replaces the old light/dark toggle, which v31 had stopped from working. No account or database change.
2. **Clearer contrast**: page, panel and inner card are now distinct layers; tabs sit in their own bar with a hover wash and a filled active tab; buttons are raised with hover and pressed states.
3. **Meaningful colours**: blue for updates and info, green for success and "Approved", amber for pending, red for errors.
4. **Fixes**: the calendar "Professional" label stays on one line; the business status shows once, as a badge; "Business setup and more tools" is a proper button.
5. The map and calendar follow the chosen theme (light map in Day cream).

No database, login, permission, booking, payment or dependency changes.

## Installation

Same as v31. Upload the ZIP inside Files in CloudPanel into `/home/rinstyle/style-platform` and run, stopping on failure:

```sh
unzip -o -q Style-by-Rinero-v32-upload.zip
npm run build --workspace @style/customer-web
npm run build --workspace @style/business-portal
pm2 restart style-api style-customer-web style-business-portal --update-env
pm2 save
```

## Checks done before packaging

- 136 automated tests passed; both production builds passed.
- All three themes previewed on desktop and phone: home, search, shop page, sign-in, and a business workspace mock-up with the calendar.

## Check after installation

1. Switch between the three themes from the header on phone and computer.
2. The business workspace with real data in each theme.
