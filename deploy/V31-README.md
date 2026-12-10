# v31 — design refresh, 10 December 2026

Use **Style-by-Rinero-v31-upload.zip**. It includes everything from v30 plus a design-only refresh of the customer website and the business workspace. No database, login, permission, booking, payment or dependency changes.

## What changed

1. **Shared design system** (`customer-web/app/design-system.css`, `business-portal/app/design-system.css`): one colour palette (gold for highlights only), set text sizes (minimum 12px), spacing, flat buttons, consistent fields, slim tab bar. Loaded last, so it overrides older styles without changing page code.
2. **Shop map** (`customer-web/app/search/shop-map.jsx`): dark street map by default with a Map/Satellite switch, gold pins showing shop name and starting price, an on-brand shop card with View shop and Book, fewer Google controls.
3. **Customer pages**: tidier shop page and section headings; small text raised to 12px; extra-bold weights softened.
4. **Business calendar** (`customer-web/app/business-account/appointment-calendar.*`): 60px per hour, slim toolbar, aligned day strip, one colour per professional with a legend, red current-time line, compact cards, phone layout fixes.
5. **Business workspace**: compact metric cards, lists, editors and form fields.

## Installation

Same as v30. Upload the ZIP inside Files in CloudPanel and extract into `/home/rinstyle/style-platform`, overwriting files. `.env`, `var/` and `node_modules` are not in the ZIP and stay as they are.

From `/home/rinstyle/style-platform`, run separately and stop on failure:

```sh
npm ci
npm run build --workspace @style/customer-web
npm run build --workspace @style/business-portal
pm2 restart style-api style-customer-web style-business-portal --update-env
pm2 save
```

No migration is needed for v31 (the v30 rerunnable migration and schema check remain safe to run).

## Checks done before packaging

- 136 automated tests passed; both production builds passed.
- Customer search, shop page, booking steps and sign-in pages previewed on desktop and phone against live shop data (read-only).
- Calendar previewed with synthetic appointments on desktop and phone.

## Check after installation

1. The map on the search page (the Google key only works on the real domain).
2. The business workspace with real data: calendar, overview, customers, reports, setup.
3. Optional: in Google Cloud Console, give your Map ID a dark style with points of interest turned off, so only your shops appear on the map.
