# v25 combined release — 1 December 2026

This package combines the existing v24 work and dependency patches with the project-review fixes. It contains deployment source, not a preconfigured production installation. Both production builds were checked locally; build again on the server to use its existing environment and Google Maps browser key. No framework or dependency versions were changed from the approved dependency-fix lockfile.

## Included fixes

1. Unrelated failed password/passkey logins no longer exhaust a shared timed login quota. Per-email limits remain, and queued password hashing is bounded. Keep Cloudflare edge protection enabled; this does not replace network-level abuse controls.
2. Numeric database checkbox values preserve inactive locations, services, staff and loyalty programmes when edited.
3. Creating an inactive location, service or professional honours its Active setting.
4. Availability offers only professionals explicitly assigned to the service. Owners must assign services under Team.
5. Manual bookings and rescheduling check the selected customer/family profile's service eligibility and shop bans.
6. Paid confirmed appointments can be completed or marked no-show. Paid cancellations require the Payments refund flow. Onsite payment recording is hidden for paid bookings.
7. Published listings remain published when another field is edited.
8. Team invitations use an emailed, hashed, expiring token; membership is granted only after acceptance by the matching verified account. Staff can create a regular verified account without creating a shop; their customer role is preserved and business access is membership-based.
9. Staff can validate visits and redeem rewards. Owners/managers retain programme settings; only owners can adjust balances or manage invitations/permissions.
10. The public services endpoint excludes unapproved and suspended businesses.
11. Account recovery uses a single-use 15-minute email link. Resetting the password revokes sessions and outstanding credential authorizations. Signed-in users can add/remove passkeys after fresh password/passkey confirmation; grants and challenges are bound to their session and cannot be replayed. A last passkey cannot be removed without another sign-in method.
12. Native registration can open browser-based human verification when Turnstile is enabled, then return to the app to enter the emailed code. This uses the existing app URL scheme and introduces no dependency.
13. Locations accept and validate Eircodes and include them in Irish geocoding lookup. Denied geocoding shows a useful manual-pin fallback.
14. Europe/Dublin remains the default timezone, with its control and explanation under Advanced settings.
15. Duplicate loyalty scan messages/sign-in controls were removed.
16. Unused uploaded images older than 24 hours are cleaned up. Referenced images are retained. Uploads are limited to 200 stored images or 100 MiB per business, with business-level locking around cleanup and attaching images.

The shared chair/room overlap check now uses a locking read. Real database concurrency testing remains necessary. The API proxy also has a bounded upstream timeout.

## Deployment — existing server installation

Keep the current protected .env, customer-web build environment, uploaded images and PM2 configuration. Take a database/application backup before migrating; existing accounts and businesses are real data.

Upload this archive alongside style-platform under /home/rinstyle. Extract into /home/rinstyle/style-platform. Then run each command separately from that directory and stop on any failure:

```sh
npm ci
node --env-file=.env server/scripts/migrate-business-platform.cjs
node --env-file=.env server/scripts/check-business-schema.cjs
npm run build --workspace @style/customer-web
npm run build --workspace @style/business-portal
pm2 restart style-api style-customer-web style-business-portal --update-env
pm2 save
```

The migration is additive and rerunnable. It adds locations.eircode if missing and creates the account recovery, credential grant and credential challenge tables (migration 009). It also includes the previous schema repairs and migrations 007/008. Do not import schema.sql over the live database.

Preserve var/business-images (or STYLE_UPLOAD_DIR) during all later releases. No new secrets are required for password recovery or invitations; they use the existing configured email sender.

## Google Maps authorization — still required externally

The reported REQUEST_DENIED is a provider authorization failure, not repaired by uploading source. In the Google Cloud project that owns the existing website key:

- Ensure billing is enabled and Maps JavaScript API and Geocoding API are enabled.
- Allow both APIs in that key's API restrictions.
- Keep website restrictions and allow https://style.rinero.app/*.
- Keep the existing NEXT_PUBLIC_GOOGLE_MAPS_API_KEY in the customer-web build environment; rebuild if the key changes.
- Test an address/Eircode and pin placement after configuration propagates. Do not remove key restrictions to work around an error.

Turnstile remains controlled by the existing environment settings. This release does not enable it or Stripe, change Cloudflare settings, or deploy native apps to stores.

## Verification

- 89 automated tests passed, including recovery expiry/replay, credential ownership/session binding, invitation acceptance, staff restrictions, booking eligibility, numeric checkbox saving, publication, Eircode lookup/fallback and image cleanup/quota cases.
- Both production website builds passed.
- Fresh npm audit: zero vulnerabilities.
- Local browser smoke check: recovery request form, reset-link form, signed-out security state, missing invitation, invitation sign-in/register state, native human-verification page. Synthetic API data only; no real emails or credentials were submitted.
- Database integration tests were not run: the Docker daemon is unavailable and no local database server is installed. A schema-name check does not validate transaction/concurrency behavior.
- Live recovery/invitation delivery, passkeys on physical devices, the browser crop/upload/save flow and Google/Stripe provider integration are not certified by these local checks. Verify those on the deployed environment before treating them as fully validated.
- No production files or administrator permissions were changed by preparing this release. Git commit/push is separate from this archive.

After deployment, verify owner profile/image saving; inactive record edits; listing edits; Team service assignment; booking/paid completion; staff invitation/acceptance and restricted actions; recovery/session revocation; adding/removing a passkey; Eircode/pin saving; and loyalty QR/NFC validation/redemption. Use Stripe test mode for payment-provider tests.
