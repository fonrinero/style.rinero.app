# Combined v28 onboarding fixes — 8 December 2026

This source package includes v27 and its earlier releases. Upload only v28 if v27 has not been installed.

## Fixed

- Invited managers whose underlying account role is customer can reach the existing owner/manager child-policy membership check. Ordinary staff and non-members remain denied. Administrator permissions were not expanded.
- A successful owner sign-in/registration followed by a failed business fetch shows an explicit Retry action. It no longer falsely presents an empty business account or asks the owner to register again.
- New verification emails carry a customer/business return hint. Expired business links restart business registration; old links without a hint offer both account types instead of silently choosing customer.
- Verified business registration retains visible password/passkey choices, including fallback after an unsupported or cancelled passkey. Customer passkey choice is remembered across verification.
- Both flows have Check your email, a 60-second resend cooldown, change-email action, spam/latest-link/expiry guidance and fresh human-verification readiness before resending. Existing anti-enumeration responses and server limits remain enforced.
- Account completion checks the existing server-verified email grant before displaying the registration form. A forged or stale verified URL cannot display a successful completion state. Missing/expired grants restart the correct flow with the email prefilled; temporary status failures have Retry.
- Direct customer signup offers Find an appointment. Age/gender are labelled optional and phone entry explains the country code.
- Pending business setup forms offer Continue after saving profile, location, service or professional details. A warning links kids-enabled services to a disabled shop child policy.
- Unsaved account-completion details trigger a browser leave/reload warning. Passwords are not placed in draft storage.
- New user-facing strings have Greek and Spanish translations. Existing fast passkey sign-in support is preserved, including the native prototype; this release does not build or publish the native store apps.

## Checks

- 119 automated tests passed. New coverage checks the manager membership boundary, business-load retry without a second login, password/passkey fallback, real grant requirement, resend readiness and expired-link routing.
- Both website production builds passed. The fresh dependency audit reported zero vulnerabilities. No dependency versions changed from v27.
- Browser checks used the built website with an isolated synthetic API: customer/business email waiting, correct restart destination, expired-grant UI, password fallback and remembered customer passkey selection were verified. No actual email was sent and no password/passkey was created in these checks.
- Real MariaDB integration, SMTP delivery, physical-device passkeys, Turnstile challenges and cross-device flows still require configured staging/live checks. The local database integration suite was not run.

## Remaining decisions

A same-email personal/business account model, branch-by-branch readiness policy and an explicit Draft/Submitted/Resubmitted approval workflow remain unimplemented decisions. This package preserves the existing role and approval model. It is not a claim that every proposed item in the onboarding report is complete. See docs/ONBOARDING-REVIEW-2026-12-07.md for the findings and implemented scope.

## Installation

Upload **Style-by-Rinero-v28-upload.zip inside Files** in CloudPanel and extract into /home/rinstyle/style-platform. Preserve the existing environment files, uploaded images and PM2 configuration. Use the existing backup process before production changes.

Run separately from /home/rinstyle/style-platform, stopping on any failure:

```sh
npm ci
node --env-file=.env server/scripts/migrate-business-platform.cjs
node --env-file=.env server/scripts/check-business-schema.cjs
npm run build --workspace @style/customer-web
npm run build --workspace @style/business-portal
pm2 restart style-api style-customer-web style-business-portal --update-env
pm2 save
```

No new migration is needed specifically for v28; the existing rerunnable command repairs older deployments. Do not overwrite an existing database with schema.sql.

## Deployment checks

1. Register a customer from a saved booking and directly from Create account; verify waiting/resend/change-email and return to the intended next step.
2. Repeat as a business owner. Follow a valid email link, then check an expired link, a refreshed completion screen and an unsupported/cancelled passkey with password fallback.
3. Confirm existing accounts route to sign-in. Verification alone must not create a signed-in session or bypass the actual email grant.
4. Check a temporary business-list failure and Retry using staging; confirm the account is not created again.
5. Invite an ordinary staff member and a manager. Confirm only the manager can change child policy, and a user from another business cannot access it.
6. Save each setup step, use Continue, set service assignments and independent weekly hours, and review readiness using the existing administrator.
7. Complete the live integration checks in V27-README.md, including the actual database, images, booking and loyalty paths.

No production deployment or GitHub push was performed for v28.
