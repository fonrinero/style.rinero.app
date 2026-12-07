# Combined v27 release — 7 December 2026

This package includes the unuploaded v26 work and the approved essential customer/business journey fixes. It replaces the need to upload v26 separately. It is a source release: production builds must run on the server with its existing environment settings.

## Included fixes

- Service buttons select the clicked service. Search cards and map links preserve the chosen branch.
- Sign-in returns to the selected service, branch, date and recipient. A previously selected time is checked again against live availability before selection is restored. A time taken during sign-in cannot be silently confirmed.
- Late availability responses cannot replace newer choices. Empty results explain what to change. Professionals are filtered to assigned services.
- Rebooking carries branch and recipient context, including age/gender audience context. Booking confirmation uses the shop timezone.
- Account loading has an explicit state; family profiles reload after sign-in. Family-profile setup has a return-to-booking action without immediately sending the user away from the editor.
- Verification/recovery can survive a reload while removing link tokens from the visible URL. The server still enforces expiry and single use. Recovery success has a clear next step.
- Setup checks distinguish locations, services, staff, hours, assignments and a bookable combination. Existing approval requirements remain enforced; merely having unrelated hours and assignments cannot enable approval.
- Approved businesses see a daily-work overview and shortcuts. Main navigation prioritises daily tasks; setup and other tools are expandable. Pending businesses prioritise setup.
- The compact seven-day editor includes weekends, independent days off, regular breaks and date-specific changes. Unsaved hours, including a draft date-specific change, warn before leaving. Other workspace forms warn before discarding edits or closing the page.
- Staff role descriptions include approved validation/redemption duties. Owners see pending invitations and can send a replacement through the existing invitation flow. An invitation does not grant access before acceptance.
- Kids eligibility is edited in Services; the separate child-policy form controls acceptance/minimum age without repeating service checkboxes.
- Loyalty validation and redemption come before collapsed programme/QR/NFC settings. The active queue and customer cards refresh periodically while visible. Reward codes have a countdown and disappear on expiry.
- Administrators see a clearer approval prerequisite, an inline message field for changes/suspension, and read-only staff service assignments and working hours in review details.
- Public listings display supported phone/website contacts. Failed favourite requests no longer silently appear as an empty list. Customer bookings prioritise the next confirmed appointment.
- Greek/Spanish coverage was expanded across workspace forms, hours, account security/recovery, administration, invitations and loyalty. Customer-created names and descriptions remain unchanged.
- Eircode lookup fills the address/town and pin; international address lookup preserves country information. The public shop map loads its marker library explicitly. These include the prepared v26 fixes.
- Security patches: cross-spawn 7.1.1 and the Expo fingerprint minimatch override 11.0.10. Only these two installed package versions changed from v26. No major dependency upgrades were made.

## Verification

- 110 automated tests passed, including booking context restoration, stale availability, time revalidation, verification/recovery reloads, readiness/approval guards, staff permissions and the existing weekly-hours/security tests.
- Both production website builds passed.
- Final npm audit: zero vulnerabilities.
- Production-preview browser review with synthetic data covered every business section, service/branch selection, unsaved-hours warnings, customer account return, recovery/security, administrator details, staff boundaries, Greek hours labels and the phone layout.
- The earlier v26 handler/browser check also saved and reloaded independent days off, weekend work and a lunch break using an isolated query fixture.

These are local results. The MariaDB integration suite was not executed: no local database service is available. Synthetic API responses establish browser behavior, not live database persistence or payment/email delivery. Live Google, SMTP, device passkeys, Turnstile, image upload and Stripe still require the checks below. This release is not a claim that the project has no remaining bugs.

## Agreed scope and remaining work

The full review remains in docs/EXPERIENCE-REVIEW-2026-12-05.md. This release addresses its approved essential journeys; it does not implement every proposed product expansion. A unified personal/business role model, guest walk-in customer records, a visual staff-lane diary, enforced public chair capacity and expanded analytics/notification behavior remain separate decisions. Native iOS/Android store applications remain deferred. An invitation opened in another tab after registration may still require reopening the original invitation email link; the missing-link screen explains this recovery path.

## Upload and server commands

Upload **Style-by-Rinero-v27-upload.zip inside Files** in CloudPanel, as with previous releases. Extract its contents into /home/rinstyle/style-platform. Keep the existing .env, customer-web/.env.local, uploaded images and PM2 configuration. Use the existing backup process before changing production.

From /home/rinstyle/style-platform, run these separately and stop on any error:

```sh
npm ci
node --env-file=.env server/scripts/migrate-business-platform.cjs
node --env-file=.env server/scripts/check-business-schema.cjs
npm run build --workspace @style/customer-web
npm run build --workspace @style/business-portal
pm2 restart style-api style-customer-web style-business-portal --update-env
pm2 save
```

The migration is rerunnable and includes previous schema repairs. Do not import schema.sql over an existing database. No new schema migration is required specifically for the v27 UI/read-query changes.

## Live checks before calling deployment validated

1. Search for a business branch, choose a non-first service, sign in and confirm branch/service/recipient/time remain correct. Complete one test appointment and verify it appears in the customer account and owner calendar.
2. Repeat a child/family rebooking and a time that is no longer available. Check recovery and verification in a fresh tab and after a reload; check invitation acceptance with its intended email and a wrong account.
3. Set two weekdays off and the desired Saturday/Sunday hours. Save/reopen. Confirm a regular break and a date-specific absence affect public availability correctly. Existing appointments remain booked and need separate handling.
4. Review the real setup checklist and actual staff-service hours using the existing administrator. Confirm incomplete setup cannot be approved. Test changes-requested messaging and owner corrections.
5. Lookup the Irish shop by Eircode, check filled address/town, save/reopen, then verify the public map marker and branch link. Check a full foreign address if relevant.
6. Request a QR/NFC visit as a customer. Validate once as authorised staff; verify the customer card updates. Redeem an earned reward and verify duplicate/expired codes are rejected. A scan alone must never award a stamp.
7. Check logo, cover and staff image crop/upload/save, email delivery, physical-device passkeys and Turnstile with production configuration. If payments are in scope, test Stripe sandbox success, abandonment, failure and refund before enabling live checkout.
8. Check phone layout and the selected languages. Confirm customer, owner, staff and administrator access limits with real accounts.

No production upload, deployment or GitHub push was performed while preparing this package.
