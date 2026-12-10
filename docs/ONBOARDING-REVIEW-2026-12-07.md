# Customer and business onboarding gaps

Reviewed 7 December 2026 against commit `6ab36b1` (combined v27).

## Method and limits

This is a focused source/state-flow review, building on the production-preview checks recorded for v27. It follows entry, email request, verification, registration, session loading, first-use setup and invitation paths. No new accounts, emails, credentials, approvals or production records were created. Live SMTP, database persistence, device passkeys and real cross-device verification were not exercised in this review.

One additional isolated behavior probe executed the real child-policy handler and the current `requireUser` guard with a synthetic invited manager retaining the customer role. Both GET and PUT returned 403 before a database query. This confirms a role-gate problem, not an assessment of an actual user's permissions.

## Highest-priority findings

| ID | Gap / trigger | Consequence | Recommended outcome |
| --- | --- | --- | --- |
| O1 | An existing customer chooses to open a business. BusinessAccess presents only customer-account/sign-out actions; registration uses an existing unique email and fixed role. | No supported same-email path from customer to business owner. Registering again cannot solve the account-model limitation. | Agree a personal/business account model before implementation; do not silently change roles or administrator permissions. This was already deferred from v27. |
| O2 | An invited manager has a customer-role account with business membership. The child-policy handler allows only business_owner/staff/admin roles before checking membership. | The manager can access the workspace but receives 403 on the child-policy screen. | Check the existing owner/manager business membership consistently for this feature, retaining the current access boundary. |
| O3 | Owner registration succeeds, then the `businesses/mine` request fails. `setUser` has already run, the catch stores an error, but the signed-in render does not display that error. | A real owner can see “No business is linked” after a transient request failure, with no retry or explanation. | Distinguish loading, failed fetch and genuinely empty membership; provide Retry without asking the owner to register again. |
| O4 | A business verification link is missing/expired and the user chooses Request a new verification email. The link always targets `/account?mode=register`. | Recovery changes the journey to customer registration and loses business intent. | Keep the original account type and return intent through resend/restart, using trusted server information where needed. |
| O5 | Owner selected passkey before email verification; after verification the method controls are hidden. The passkey is unsupported or cancelled/fails. | No clear password fallback on the completion form. There is an indirect mode-switch workaround, but users should not need it. | Show an explicit supported alternate method and preserve the entered non-secret details. |

Evidence: `customer-web/app/business-account/business-access.jsx` (session checks, registration submit and signed-in render), `customer-web/app/account/verify-email.jsx` (error recovery link), `server/server.js` (registration/roles) and `server/children-policy.cjs:5`.

## Customer onboarding improvements

| ID | Gap | Recommendation |
| --- | --- | --- |
| O6 | Customer passkey choice is only component state. Verification navigates to a new account page whose method defaults to password. | Keep the selected method or ask once after verification. Business registration currently preserves its method, so the two journeys are inconsistent. |
| O7 | Email request shows a message but leaves the same send action available. No visible resend cooldown, expiry time, change-email step or waiting-state guidance. Backend limits requests and replaces earlier unused links. | A clear Check your email step: address, change email, safe resend cooldown, use-latest-link guidance and link lifetime. Preserve generic responses that avoid account enumeration. |
| O8 | The green verified state is selected from `verified=1&email=...` in the URL; the server independently checks the real grant. A stale/bookmarked/edited URL can show verification success without a usable grant. | Check whether account completion is genuinely authorised before showing success; otherwise offer a clear restart. This is misleading UI, not an authentication bypass. |
| O9 | Verification expires 30 minutes from the original email request, not 30 minutes from opening the registration form. Completion screens do not explain expiry or offer a direct intent-preserving restart. | Explain expired verification and retain safe non-secret form details when requesting another link. Do not retain passwords in browser storage. |
| O10 | After direct customer signup without a saved booking intent, the result is a long account page without a dominant first-appointment action. Optional age/gender fields are not clearly marked or explained; self-profile correction is absent. | Put Find an appointment first, offer family setup when relevant, label optional fields and explain their use. Decide separately whether to add self-profile editing. Existing booking-intent returns in v27 should be retained. |

Evidence: `customer-web/app/account/page.jsx`, `account/ui/account-access.jsx`, `account/verify-email.jsx` and email-grant handlers in `server/server.js`.

## Business onboarding improvements

| ID | Gap | Recommendation |
| --- | --- | --- |
| O11 | The owner has a checklist and tabs, but setup forms still save independently without a clear Save and continue / next-required-step journey. A sole trader must separately create a professional and assign services. | Guided steps: Profile → Location → Services → Team/assignments → Hours → Review. Offer “I also take appointments” to prefill a professional profile, with explicit confirmation. |
| O12 | Turning on Kids for a service does not turn on the business child policy (default false). The separate Kids services tab is outside the main setup checklist. | Show a clear warning/deep link when a kids-enabled service is blocked by the shop policy; include the policy in readiness when relevant. Avoid silently enabling it. |
| O13 | Readiness establishes at least one pinned active location, active service, professional, assignment and bookable staff/location combination. It does not show coverage for every published branch or service. | Show what is actually bookable per branch/service, and distinguish intentionally unavailable offerings from incomplete setup. Decide whether partial launch is allowed rather than silently tightening approval. |
| O14 | Registration immediately creates a pending business. Completing setup changes the inferred label to awaiting review, but there is no explicit submission/receipt/resubmission milestone. Review decisions are stored as owner workspace notifications; an email/status timeline is not part of this flow. | Decide Draft → Submitted → Changes requested → Resubmitted → Approved, with owner acknowledgement and agreed notifications. This requires an approved workflow change. |
| O15 | Phone and business information are entered before account creation, but refreshing loses the completion form. Country-code guidance appears only after server validation. | Provide inline examples, explicit required/optional labels and an unsaved-form warning. Preserve safe drafts only with an agreed retention approach; never store the chosen password. |

Evidence: `customer-web/app/business-account/business-dashboard.jsx`, `business-access.jsx`, `business-children.jsx`, the `ready` function and review handler in `server/business-platform.cjs`, and child-policy defaults in `server/database/schema.sql`.

## Shared trust and clarity

- Make privacy, terms and support easy to reach from both registration flows; currently the signup forms do not provide this context. This is a trust/usability observation, not a legal compliance assessment.
- Password creation lacks a visible show/hide control or equivalent typo-check aid. Avoid adding unnecessary confirmation steps by default.
- Invitation recovery still depends on reopening the original email in some new-tab verification cases. “Use a different account” leads to the general account screen rather than directly completing a switch-and-return journey.
- Keep failure messages specific to the failed step. Do not describe a business-list loading error as an email/password failure.

## What v27 already improves

Do not treat these as missing: a customer loading state; booking-context return with time revalidation; verification/recovery reload survival; clearer readiness labels; service assignments and actual hours in administrator details; independent seven-day hours; the family return-to-booking action; owner invitation visibility; and simpler primary business navigation.

## Recommended order and decisions

1. Fix O2–O5 first: role-gate inconsistency, hidden loading failure, wrong resend destination and missing passkey fallback. These are concrete interruptions in existing journeys.
2. Add the email waiting/restart state (O6–O9) and the customer first-use action (O10).
3. Agree the guided business steps and review submission process (O11–O15).
4. Decide O1 explicitly before changing account roles. Do not bundle a new role model into a UI patch.

Recommended customer journey: email → verify → name/phone/password → return to booking or Find an appointment → optional family/passkey setup.

Recommended business journey: email → verify → owner/business account → location → services → team and service assignments → weekly hours → preview/readiness → submit → tracked review → daily workspace.

No product code, dependency, role or deployment change was made during this review. This report has not been pushed to GitHub.

## Implementation follow-up: v28

After manager approval, the concrete O2–O9 interruptions were addressed, along with a first-use appointment action (part of O10), next-step controls on setup forms (part of O11), child-policy warnings (O12) and phone/leave-page guidance (part of O15). Server-side grant checks now back account-completion UI. O1, branch-level readiness policy (O13) and an explicit submission/resubmission lifecycle (O14) remain decisions; broader self-profile editing, a complete wizard and cross-tab invitation handoff are not claimed complete. See deploy/V28-README.md for exact scope and test limits. No live deployment was performed.
