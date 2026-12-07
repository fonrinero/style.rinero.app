# v26 — weekly hours and map workflow fixes

Combined source release, 2 December 2026. Includes the existing v25 code and dependency fixes. No new dependencies, framework upgrades, administrator permission changes, or database columns are introduced by v26.

## What changed

- Working hours is now one compact section with all seven named days visible. Each day has its own Working / Day off setting; Saturday and Sunday are fully supported.
- Staff and location are selected once. Saved settings are loaded for that selection. Switching selection with unsaved edits asks before discarding them.
- Optional regular breaks live inside the corresponding day. Date-specific time off, breaks and extra hours are collapsed inside the same section and use the shop's timezone.
- One Save changes operation saves the full week and date-specific changes in a transaction. The new endpoint validates all seven days and checks staff/location ownership before making changes.
- Copy Monday to all days is an explicit action; any day can then be excluded independently before saving. Copying a week to another active staff member does not copy date-specific changes.
- Eircode lookup fills the returned street address, town and coordinates instead of requiring the owner to type the address again. Address lookup without an Eircode is not forced into Ireland; the returned country is preserved. Returned fields remain editable.
- The customer shop map explicitly imports Google's marker library and uses AdvancedMarkerElement with a map ID. The previous map could load its background and then fail when constructing shop markers.

## Recheck results

- 101 automated tests passed. These include the prior account/security tests plus seven-day reload independence, weekend working, explicit copying, invalid weekly data, staff/location ownership, date-specific changes, shop-timezone conversion, address autofill, international address lookup and map marker creation/cleanup.
- Both production website builds passed.
- Fresh npm audit reported zero vulnerabilities. The lockfile and dependency versions are unchanged from the approved v25 security patches.
- Browser workflow check used a built production preview and the real weekly-hours API handler with an isolated in-memory query fixture. Tuesday and Thursday were marked off; Saturday remained working and Sunday was enabled. Saving and a full page reload preserved those four settings. Monday's 12:00–12:30 break also persisted after save/reload.
- Shop marker loading and Eircode/address responses were tested with synthetic Google API fixtures. This is not a live Google Maps provider test.
- Real MariaDB integration and concurrency tests were not run: no local database service is available. The database, Google Maps, SMTP, passkeys and Stripe still require checks on a deployment/staging environment using its real configuration. The browser image crop/upload/save flow remains outside these checks.

This is not a claim that the entire project has no remaining bugs. No production changes were made while preparing the package.

## Server deployment

Preserve the existing .env, customer-web/.env.local, uploaded images and PM2 configuration. Use the existing backup process before changing production. Extract the archive into /home/rinstyle/style-platform. From that directory, run each command separately and stop on any error:

```sh
npm ci
node --env-file=.env server/scripts/migrate-business-platform.cjs
node --env-file=.env server/scripts/check-business-schema.cjs
npm run build --workspace @style/customer-web
npm run build --workspace @style/business-portal
pm2 restart style-api style-customer-web style-business-portal --update-env
pm2 save
```

The existing migration command is rerunnable and includes the v25 recovery tables and location repairs for installations upgrading from an earlier version. Do not import schema.sql over an existing database.

No Google key change should be needed: Geocoding API authorization was corrected by the project manager. If a custom Maps map ID is available, NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID can be supplied before building; the existing supported DEMO_MAP_ID fallback is used otherwise.

## Live checks before calling the release validated

1. Open Working hours. Set two named days off, save, leave the page and reopen it. Verify only those days are off and verify the desired weekend settings.
2. Add a regular break. Save/reopen, then confirm public availability excludes it.
3. Add a date-specific absence from the collapsed controls. Confirm availability excludes that period without changing the regular week. Existing booked appointments are retained and must be managed separately.
4. Review the admin setup checklist after at least one active staff/service assignment has active working hours; verify approval using the existing administrator account.
5. Find the shop by Eircode and verify the address/town are filled correctly. Save/reopen and verify the pin. Test a full international address if relevant.
6. Open customer Search and verify the shop marker appears; click it and verify its shop link. Check that the error banner is absent.
7. Complete the remaining account recovery, email/invitation, device passkey and image-upload checks from V25-README.md before claiming those integrations are validated.
