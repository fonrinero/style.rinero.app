# Review fixes and recheck — 10 December 2026

The manager authorised fixing all 15 findings from PREUPLOAD-REVIEW-2026-12-10.md, followed by checks before making a replacement upload package. All 15 have an implementation and verification outcome below. The v29 archive remains superseded; it was not silently altered.

## Findings closed in the replacement source

| Finding | Change | Verification |
| --- | --- | --- |
| R01 — phone appointment actions | Appointment cards, tool groups, long names and edit forms fit and wrap within the available width. | Populated account with confirmed, paid, completed and cancelled sample cards checked at 320, 390 and 1280 px. At 320 px the document width was 305 px, including normal scrollbar space; actions stayed within the card. |
| R02 — repeat-booking dead end | Book another resets the wizard to service details, clears old slots/errors and retains intentional service/location context. | Browser confirmation → Book another returned to Choose your service with an enabled Continue; automated regression added. |
| R03 — stale rescheduling slots | Lookup identities invalidate old results/errors when the date or edit state changes. A slot can only be submitted against its searched date. | Two delayed-response regressions passed, including an older failure arriving after newer slots. |
| R04 — calendar state reset | Response identity still rejects stale data, while changing dates no longer remounts the entire interactive calendar. | Selected professional and location survived Next week; Day view and professional selection survived Sunday → Monday. |
| R05 — incorrect short duration | Actual start/end duration controls event geometry and overlap lanes. Non-overlapping appointments reuse columns. Short cards have compact labels plus an accessible day agenda. | Sequential 15-minute and overlapping-service tests passed; browser showed 15-minute cards at 18 px and 30-minute cards at 36 px on the same scale. |
| R06 — narrow translated layout | Header text is constrained without losing the menu; management labels wrap; calendar filters stack at narrow widths. Long Activity text wraps too. | Greek and Spanish at 320 px stayed within a 305 px document width. Final Greek filters were 239 px wide and readable; menu remained reachable. All 15 owner sections were rechecked at 320 px. |
| R07 — skipped recipient/location | Direct service links keep the details confirmation step. The summary identifies the recipient and location and provides Change details. | Regression test preserves branch/service/family recipient; direct entry and summary checked in the browser. |
| R08 — timezone boundaries | Booking/rescheduling bounds use the shop-local date; stored instants use an explicit UTC/offset parser. Initial owner calendar date uses its location timezone. | Controlled Auckland/Los Angeles dates, Dublin DST and offset timestamp tests passed. |
| R09 — misleading fetch failures | Account, family and booking-options failures have explicit retry states, with selections retained. An account check failure blocks continuation instead of treating the user as a guest. Recovered checks refresh header session state. Successful writes are not reported as failed solely because refreshing their display failed. | Persistent synthetic 503 account, family and options failures were cleared and retried in the browser; account continuation recovered and the header recognised the user. Automated failure/retry tests passed. |
| R10 — paid-booking next action | Existing restriction guidance now has explicit cancellation/refund wording and an actionable Contact the shop destination. Public contact details show branch addresses and available phone links. Refund rules are unchanged. | Paid-card contact link and contact destination checked; heading landed below the sticky header at about 80 px. No payment/refund was executed. |
| R11 — branch context | Location filter added; grid timezone follows the selected branch, with a stated common timezone for all locations. Cards, accessible agenda and expanded details identify the branch. | Location/professional filtering and persistence checked; branch details displayed. Pure date helpers cover different timezones. |
| R12 — duplicate creation after save | Entity editors retain the created ID, switch to editing, and offer Add another. A correction uses PUT. Other editor types keep their own save behaviour. | Isolated API recorded POST then PUT for the same service ID with record count unchanged at 3. Editor and manual-booking regressions passed. |
| R13 — current-section navigation | Shortcut state uses route/hash and the selected business panel; calendar controls say day or week explicitly. | Bookings highlighted for appointments, Customers for manager customer view; phone/day and desktop/week controls checked. |
| R14 — membership-specific shortcuts | Shortcuts use the selected business membership, not just the global login role. Customer-based staff get Today/Calendar/Loyalty; owner/manager links retain their existing scope. | Customer-role staff had zero Customers links; a manager had the Customers link and matching active state. Server authorisation was not expanded. |
| R15 — targets, dates and titles | Each page has a main-content destination; calendar dates and added navigation/error labels use the selected language. Duplicate brand suffixes removed. Escape closes the phone menu and returns focus. | Eleven public/account/admin entry pages each had one main target and a single title suffix. Greek calendar weekdays/month, Spanish layout and keyboard menu behaviour checked. |

## Final checks before packaging

- 136 automated tests passed, including the new regressions and all existing checks.
- Customer website production build passed after the final source corrections.
- Business portal production build passed; its implementation and dependencies were unchanged by these fixes.
- Fresh npm dependency audit: zero vulnerabilities.
- All 15 owner sections loaded without the section error fallback at 320 px and without page overflow.
- Populated customer accounts fitted at 320/390 px and desktop width.
- Production-build browser checks used only an isolated local synthetic API. No real passwords, passkeys, emails, payments, refunds, customer accounts or appointments were created in these checks.
- The replacement archive is created after these checks, with an explicit file allow-list, integrity verification and per-file hashes. Temporary test API/role/failure controls are outside the repository and excluded from the package.

## Limits retained

This closes the 15 reported source/UI findings; it is not certification of every possible external integration or device. Real MariaDB transactions, SMTP delivery, Google lookup, Turnstile, payment-provider paths, actual NFC scans, and physical iOS/Android keyboards/passkeys still require configured integration/device checks. The earlier real customer appointment test remains pending.

No dependency versions, authentication rules, refund policy, administrator permissions or business publishing policy changed. Branch-by-branch readiness policy and larger-scale pagination remain separate decisions, as recorded in the review. The calendar now warns when the loaded booking count reaches its existing limit.

The site has not been uploaded, deployed or pushed to GitHub by this work.
