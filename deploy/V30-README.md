# Combined v30 — checked review fixes, 10 December 2026

Use this source package instead of the held v29 archive. It includes all previous v28/v29 work and the fixes for all 15 pre-upload findings.

Read [the verification record](../docs/REVIEW-FIXES-2026-12-10.md) for the item-by-item changes, checks and integration limits. The replacement ZIP was prepared after the final local checks: 136 tests passed, both production builds passed and the dependency audit reported zero vulnerabilities. No dependency versions or authentication/approval/refund rules changed.

## Installation

Upload **Style-by-Rinero-v30-upload.zip inside Files** in CloudPanel and extract into `/home/rinstyle/style-platform`. Preserve the existing environment files, uploaded images and PM2 configuration. Follow the existing backup process before production changes.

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

No new migration is needed specifically for v30; the existing rerunnable command repairs older deployments. Do not replace an existing database with schema.sql.

After installation, verify the actual shop schedule/assignments and one authorised real customer booking in the owner calendar. Repeat the main phone actions. Physical-device and live email/database/provider checks remain necessary before launch; the local synthetic confirmation is not a real appointment test. Native store apps are not built or published by this package.
