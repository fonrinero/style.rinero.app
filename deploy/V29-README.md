# Combined v29 experience fixes — 10 December 2026

This package includes v28 and the complete approved mobile experience changes. It is a website/server source package; it does not create or publish native iOS/Android apps.

## Included

1. Choose time and Book appointment reliably reveal and focus the loaded booking panel.
2. Booking has Service → Professional → Time → Review steps, Back controls, a selection summary throughout, explicit payment/cancellation context, sign-in return with live slot revalidation, and a confirmation destination.
3. Phone navigation has a compact header/menu, larger touch targets, customer Search/Bookings/Loyalty/Account shortcuts, and role-appropriate business shortcuts. Hash destinations open the relevant account section after it loads.
4. Homepage search appears near the top on phones; the service query field remains available. The tested search position moved from about 542 px to 225 px at 390 × 844.
5. Business setup shows completed requirements, precise missing actions, direct setup links and separate approval/change-request states. Active businesses open their calendar, with account-update notices linking to Overview. Pending businesses do not show misleading operational statistics.
6. All seven working days appear in one compact editor, with independent Working/Closed settings and daily breaks. Copy Monday’s times preserves excluded days. Dated holidays/extra hours stay in the same section. The phone rows were checked at 44 px high.
7. The weekly appointment calendar includes Monday–Sunday, previous/next/Today, staff filtering, selectable details and existing authorised actions. Phones show one day with a full-week selector. Overlaps remain selectable, and business-local time is labelled.
8. Empty availability offers a bounded live search over the following seven days and an alternative professional. Late responses remain invalidated when booking choices change.
9. Customer accounts lead with appointments; loyalty, saved shops, reminders, family and settings are grouped. Verification/account creation show separate stages. New interface strings include Greek and Spanish translations.

Authentication, administrator permissions, membership rules, dependencies and versions are unchanged by these experience fixes. v28 changes remain included. The existing server authorisation and approval checks remain authoritative.

## Verification

- 125 automated tests passed, including slot restoration, stale-response rejection, staged review, next available date search, independent closed days, DST/calendar boundaries and cross-section response isolation.
- Both website production builds passed.
- Fresh npm audit: zero vulnerabilities.
- Local browser checks used an isolated synthetic API, not production data: 320 px and 390 px phone widths plus 1280 px desktop; homepage/menu, booking jump, steps, sign-in return, synthetic confirmation, next available date, account anchors, working days/breaks, approval messaging, staff calendar and weekly navigation. No real account/password/passkey/payment was created by these checks.
- No horizontal page overflow was observed at the inspected widths. Real phone keyboards, OS date pickers, safe areas and device passkeys still need physical-device checks. MariaDB/SMTP/Turnstile/provider integration was not certified by this synthetic test.
- The previously requested real test appointment remains pending; synthetic confirmation is not a live appointment.

## Installation

Upload **Style-by-Rinero-v29-upload.zip inside Files** in CloudPanel and extract into `/home/rinstyle/style-platform`. Preserve existing environment files, uploaded images and PM2 configuration. Follow the existing backup process before production changes.

From `/home/rinstyle/style-platform`, run separately and stop on failure:

```sh
npm ci
node --env-file=.env server/scripts/migrate-business-platform.cjs
node --env-file=.env server/scripts/check-business-schema.cjs
npm run build --workspace @style/customer-web
npm run build --workspace @style/business-portal
pm2 restart style-api style-customer-web style-business-portal --update-env
pm2 save
```

No new migration is required specifically for v29; the rerunnable migration repairs older installs. Do not replace an existing database with schema.sql. The package excludes environment secrets, node_modules, build caches and uploaded media.

After installation, check the actual shop schedule/assignments, submit one authorised test booking, verify it in the owner calendar, and repeat the key phone navigation checks. Real-device/provider checks remain necessary before launch.
