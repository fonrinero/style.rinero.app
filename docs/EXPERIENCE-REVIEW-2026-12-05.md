# Style by Rinero: customer and business experience review

Date: 5 December 2026. Decision document; no product changes made during this review.

## Release recommendation

Hold the next upload while the essential journey fixes below are agreed and implemented together. The prepared v26 contains useful weekly-hours, address and map changes, but does not resolve the wider journey problems identified here. A successful build establishes that code compiles; it does not establish that people can complete every journey correctly.

## Evidence and limits

- Browser review used the built local website and synthetic API responses, covering guest, customer, owner, staff and administrator views. No real accounts, approvals, messages or payments were changed.
- Source inspection covered the website routes, all 15 business areas, portal entry routes, relevant API handlers and the three native prototype screens.
- Phone viewport checks at 390 × 844 covered search, shop booking, administration and weekly hours. These pages did not produce document-wide horizontal overflow. The business tab strip scrolls horizontally; this is intentional overflow within a control, not a page-width defect.
- The administrator approval button became enabled after opening complete synthetic setup details. It is not universally broken: its prerequisite is poorly communicated before review.
- The daily calendar query uses start-of-day through end-of-day. The suspected invalid equal-date range was ruled out. Its UTC boundaries still need a separate shop-timezone regression test.
- Browser observations below establish rendering and selection behavior against fixtures. They do not certify live database writes, Google geocoding, SMTP delivery, Stripe checkout/refunds, Turnstile or physical-device passkeys. Those require controlled integration checks.
- Previous test/build results remain historical results; this review did not rerun or certify the entire security suite. No claim of zero remaining vulnerabilities or exhaustive bug discovery is made.

## Priority 1: fix incorrect or blocked customer journeys

| ID | Finding and evidence | Required outcome |
| --- | --- | --- |
| C1 | **Wrong service selection.** Browser: selecting the second service's “Choose time” left the booking form on Haircut. Source: every service links only to `#book`. | Select the clicked service, preserve it through sign-in and show it in the final review. |
| C2 | **Wrong branch selection.** Browser: selecting the Dublin branch's booking link opened Celbridge in the form. Source: location defaults to the first returned location. | Carry the selected location through search, map, shop, sign-in, booking and rebooking. |
| C3 | **Late availability responses can overwrite new choices.** Source: requests have no cancellation or identity check; changing inputs clears slots but an older response can restore them. Server revalidation limits booking integrity risk, but the displayed choices can be misleading. | Show results only for the current service, branch, staff, customer and date. |
| C4 | **No-times result looks like an unperformed search.** Source: zero results repeat “Choose a date and tap Show available times”. | Explain that no appointments are available and offer another date or any staff member. |
| C5 | **Authentication loses booking context.** Source: sign-in return link keeps the shop but drops the selected branch, service, date and time. Family-profile management also leaves the booking. | Return to the same draft, refresh availability, and clearly identify a time that has since been taken. |
| C6 | **Confirmation timezone differs from the stated rule.** Source: booking confirmation formats using device timezone, while the form promises shop-local time. | Show shop-local date/time and timezone consistently, including confirmation and payment return. |
| C7 | **Account instructions lead to unavailable editing.** Source: service eligibility tells people to check their gender in their account, but self-profile editing is absent. Existing family profiles are loaded on initial account check, not consistently after in-page sign-in. | Provide a working correction path and reload dependent account information after authentication. |
| C8 | **Role dead ends.** Source: business owners, staff and administrators can reach booking controls, but booking creation requires the customer role. Customer accounts with business access also lose the main My bookings navigation in favour of Business workspace. | Agree a personal/business account model and provide clear access to both permitted contexts. Do not silently broaden permissions. |

Primary evidence: `customer-web/app/shops/[id]/page.jsx`, `booking-panel.jsx`, `customer-web/app/account/ui/account-access.jsx`, `booking-history.jsx`, `customer-web/app/ui/shop-card.jsx`, `site-header.jsx`, and `server/server.js`.

## Priority 2: make the business usable every day

| ID | Finding and evidence | Required outcome |
| --- | --- | --- |
| B1 | **Setup and daily operations are mixed.** Browser: even an approved, complete synthetic business sees “Finish your business setup”. Fifteen tabs are presented together. | Before approval, show a short checklist. After approval, open Today with appointments, actions and a compact summary. |
| B2 | **Pending is ambiguous.** Source/UI: draft setup and review status are not expressed as a clear owner journey. | Distinguish incomplete setup, ready for review, awaiting review, changes requested and approved. An explicit submission step is a product decision requiring approval. |
| B3 | **Readiness hides service assignment.** Source: the working-hours readiness query also requires staff-to-service assignment. An owner can enter hours and still see “Working hours” missing. | Show separate checks for location, service, staff, assigned services and hours, with a direct route to each missing item. |
| B4 | **Calendar is a list rather than a working diary.** Browser: Day/Week controls lead to appointment lists, without a time grid or staff lanes. | A compact day/week diary with Today, previous/next, staff filters and obvious appointment actions. |
| B5 | **Walk-in booking requires a registered customer.** Source: manual booking needs a verified customer email; there is no simple guest contact record or child-profile choice. | Agree whether owners can record walk-ins without account registration. This affects data handling and requires approval before implementation. |
| B6 | **Staff profile and staff access are separate, confusing steps.** Browser/source: adding a professional and inviting a login are distinct forms; “Staff — view calendar” omits approved stamp validation and redemption permissions. | Explain profile versus access, use accurate role descriptions and show invitation pending/accepted/expired states with recovery actions. |
| B7 | **Schedule edits can be lost when changing workspace tabs.** Source: the weekly editor guards staff/location changes, but not every navigation away from the editor. | Preserve drafts or warn before losing unsaved changes; keep the approved seven-day editor and one Save action. |
| B8 | **Chairs and rooms promise more than booking enforces.** Source: resources can be added, but public availability does not reserve/check their capacity. Editing or retiring resources is incomplete in the owner UI. | Decide whether these are informational or enforced booking resources, then make the wording and booking behavior agree. |
| B9 | **Customer management lacks practical tools.** Browser: a basic list without a clear search/detail journey combining appointment history, next appointment and loyalty. | Searchable customer list, useful detail view and quick rebooking within agreed permissions. |
| B10 | **Children's policy is spread across forms.** Browser: service audience flags and Kids services repeat related settings. | Set Men/Women/Kids per service in one place; keep the business minimum-age policy clearly separate and explained. |
| B11 | **Reports show numbers without enough context.** Browser/source: recorded onsite receipts and completed booking value are separate, which is useful, but there is little trend, comparison or explanation. | Clear date range, definitions, comparisons and actionable metrics. Keep validated visits distinct from scans, and booking value distinct from money received. |
| B12 | **Payments expose platform implementation details.** Browser: owners see Stripe keys/webhook explanations and a disabled setup action without a clear owner next step. | Plain payment readiness and a clear setup/support action; test pending, failed, paid, cancellation and refund states before enabling payments. |
| B13 | **Loyalty operations are buried in configuration.** Browser: programme settings, raw QR/NFC links, validation, redemption and corrections share a long area. Customer cards fetch once, so staff validation is not reflected automatically. | Put Validate visit and Redeem reward first for authorised staff; separate owner settings; refresh customer status and show reward expiry clearly. |
| B14 | **Activity is technical.** Browser/source: raw action names and JSON are displayed. | Readable who/what/when entries with meaningful changes and filters. |

Primary evidence: `customer-web/app/business-account/business-dashboard.jsx`, `weekly-hours.jsx`, `business-children.jsx`, `server/business-platform.cjs`, `server/week-schedule.cjs`, and `customer-web/app/ui/loyalty-cards.jsx`.

## Other page and journey improvements

| Area | Finding / improvement |
| --- | --- |
| Discovery search | The field promises professional-name search, while the query searches business, category, city and service names. Either implement the promise or correct the label. Clearly distinguish town search from address/Eircode lookup and near-me sorting. |
| Multi-branch map | Deduplicating businesses can choose a different location from the first location used by booking. Preserve branch identity in markers and cards. Live marker/geocoder checks remain required. |
| Shop page | Add useful opening hours, clear directions/contact actions and an obvious selected branch. Staff/service cards should lead to the relevant booking choice. |
| Customer account | Put the next appointment and its actions first; separate upcoming and past appointments. Rebook should preserve branch and recipient, then revalidate current services and availability. |
| Favourites | Preserve the shop and intended favourite action through sign-in. Do not show a failed request as an empty saved list. |
| Verification/recovery | Give expired or missing links an obvious request-new-link path. Refreshing after fragment tokens are removed can lose the current flow. Keep recovery success text and next action consistent. |
| Security page | Name passkeys meaningfully and explain credential-removal restrictions. Consider active-session management as a separately approved feature. Physical-device checks remain necessary. |
| Team invitation | Preserve the invitation across registration/email verification, including when email opens another tab. Offer a clear switch-account action for the wrong signed-in email. |
| Business profile | Use consistent business categories, field-level errors and a public preview. Image selection, crop acceptance and final profile save should make the saved state unmistakable. Test photos originating on iPhone and Android; do not assume every phone format is supported. |
| Locations | Eircode/address lookup should populate editable address fields, city and pin, then require only confirmation/correction. Keep exact entrance adjustment optional. Use location timezone automatically and explain any advanced override. |
| Listings/opportunities | Owner forms collect contact phone and URL but public listings offer email contact only. Display supported contact methods, clarify publish/pause and expiry, and label filters accessibly. |
| Administration | Show missing requirements before a disabled approval action. Review should include actual hours and staff-service assignments, not just names. Give clear changes-requested and resubmission paths. Avoid duplicate Approvals/Admin account/Administration links to the same page. |
| Languages | Browser: switching to Greek translates the shell but leaves weekly hours and much business management in English. Audit complete strings, dates, validation and emails for each supported language. |
| Shared forms | Use action-specific buttons, optional markers, inline validation, preserved inputs, consistent success/retry states and unsaved-change handling. Avoid native prompt dialogs for important business operations. |
| Trust/support | Make help, contact, privacy and terms easy to find throughout the site. This is a usability/trust observation, not a legal compliance assessment. |
| Notifications | Immediate booking/customer confirmation and business new-booking notification are not wired into the inspected creation handler. Define and test booking, cancellation, changes-requested and approval communication; keep reminder opt-in separate. |
| Performance | There are repeated account/favourite/booking-option fetches across page and client components. Measure real slow-network journeys before optimisation; do not infer timing gains from inspection alone. |

## Page coverage

| Page / surface | Review coverage |
| --- | --- |
| `/` | Guest browser and source; discovery entry, information hierarchy, map/card handoff. |
| `/search` | Guest browser, phone width and source; filters, branch cards, map and booking links. |
| `/shops/[id]` | Guest browser, phone width and source; services, team, booking options and context. Wrong-service and wrong-branch selections reproduced. |
| `/opportunities` | Guest browser and source; filters, listing contact options and accessible labels. |
| `/account` | Guest sign-in/registration and signed-in customer browser; family, appointments, loyalty, preferences and favourites. |
| `/account/verify` | Missing-link browser state and source; recovery route and verification handoff. |
| `/account/recover` | Guest browser and source; reset flow, refresh and success states. No real password reset submitted. |
| `/account/security` | Guest and signed-in browser plus source; credential controls. No real credential changed. |
| `/account/native-verification` | Browser and source; browser-to-native verification handoff. No physical native app round trip. |
| `/business` | Guest/browser and source; signed-in workspace routing. |
| `/business-account` | Guest registration/sign-in; owner browser across Overview, Profile, Locations, Services, Team, Working hours, Calendar, Customers, Reports, Payments, Loyalty, Chairs & rooms, Listings, Kids services and Activity. Staff surface inspected separately. |
| `/admin` | Guest and administrator browser, phone width, review details and approval prerequisite. No business approved. |
| `/team-invite` | Guest browser and source; token/registration/account handoff. No invitation sent or accepted. |
| `/loyalty/[id]` | Guest and customer browser plus source; scan/request validation journey. No real visit or reward issued. |
| Not-found page | Browser and source; recovery/navigation. |
| `bstyle` portal `/`, `/register`, `/sign-in`, `/admin` | Entry routing reviewed in source. Root and admin redirect to the shared website; this is an entry portal, not an independent full dashboard. Live domain behavior still requires deployment verification. |
| API proxy / association files | Technical surfaces inspected within the project; not customer-facing pages. Integration/device validation is separate. |
| Native prototype Home/Search/Account | Source review only. Full iOS/Android appointment, loyalty and family journeys remain future work, as agreed. Native readiness is not part of this website review. |

## Proposed target journeys

1. **Customer:** search → choose branch/service → choose staff/date/time → sign in if needed without losing choices → review who/where/when/price → confirm/pay → confirmation → manage appointment.
2. **Business setup:** verified owner → profile/photo → address lookup and confirmation → services → team and assignments → seven-day hours → clear readiness → submit/review → approved workspace.
3. **Business day:** Today → appointment or walk-in → service complete/payment recorded → validated visit → reward if earned. Keep revenue, payment and loyalty definitions distinct.
4. **Administrator:** application → visible missing requirements/details → approve or explain changes → notify owner → resubmission tracked.
5. **Customer loyalty:** scan QR/NFC → request validation → staff validates once → customer sees updated stamp/reward → authorised redemption → visible receipt/status.

## Decisions for the manager

Recommended next scope: one combined essential-journey release addressing C1–C7 and B1–B3/B6–B7/B10/B13, plus clearer approval requirements, complete user-facing language/error states and the already-approved v26 changes. This is more work than a narrow patch but reduces repeated uploads and fixes the linked journeys together.

Alternative: ship only confirmed booking bugs and the prepared v26 fixes. This is smaller, but the confusing setup, roles, daily workspace and loyalty experience remain.

Before implementation of expanded features, agree separately: personal/business role model (C8), guest walk-ins (B5), enforced chair capacity (B8), visual diary scope (B4), and expanded analytics/notification behavior. Do not change authentication, administrator permissions, dependencies or versions by implication.

## Recheck required before the next release

- Regression tests for selected service/branch, returning from sign-in, rebooking a child, stale availability, empty results and shop-timezone confirmation.
- Database-backed tests for setup readiness, staff assignments, independent weekly days, exceptions and appointment conflicts. Fixtures alone are insufficient.
- Customer, owner, staff and administrator end-to-end checks for allowed and denied actions; preserve the approved staff validation/redemption boundary.
- Real integration checks for Eircode/address autofill and marker placement, verification/recovery/invitation emails, Turnstile where enabled and device passkeys. Test Stripe sandbox only if online payments are in scope.
- Desktop and phone checks in supported languages, keyboard/error handling, unsaved edits and slow/failed request states.
- Fresh dependency audit, relevant test suite, both production builds, migration/schema check and archive-content review. Record failures and exclusions explicitly.
- User uploads the agreed archive inside **Files**. No live upload, deployment or GitHub push was performed during this review.
