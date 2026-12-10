# Mobile experience review — 9 December 2026

## Scope and evidence

Read-only inspection of the deployed v28 customer homepage, shop and booking flow at a 390 × 844 browser viewport, compared with ebarber’s public booking flow. This is a responsive browser check, not certification on a physical iPhone or Android device. The authenticated business dashboard was not inspected live in this pass; its recommendations also draw on the existing project reviews and the owner’s supplied screenshots. No redesign was implemented or deployed during this review.

## Customer findings

| Priority | Finding | Evidence and consequence | Proposed correction |
| --- | --- | --- | --- |
| P1 | Choose time does not bring the booking form into view | After clicking the service link, scroll position remained 0 while the booking panel began about 1,219 px below the viewport top. Users can think the button did nothing. | Move focus and scroll to the booking step after it becomes available, preserving the selected service and location. Verify navigation and browser Back. |
| P1 | Booking is too long and its progress is unclear | The booking panel alone measured about 1,043 px high. Service, location, professional, date, availability and authentication compete within a long page. | Use compact stages: service → professional → time → review. Keep a selected-service, duration and price summary with a clear next action. |
| P2 | Mobile header is crowded and some links are small | Two header rows occupy about 104 px; primary navigation links measured about 20 px high. | Simplify the header, enlarge touch areas and provide obvious access to search, bookings, loyalty and account. |
| P2 | Search starts too far down the homepage | Main search begins about 542 px down at the tested viewport. Introductory content and competing calls to action consume the first screen. | Bring location/service search forward and shorten introductory content on phones. |
| P2 | Empty availability leaves users at a dead end | No times were returned for the test business on 8 and 10 December. This does not establish that the booking backend is broken. | Offer the next available date or another professional. Separately verify the business schedule, service assignments and availability rules. |
| P2 | Account information needs clearer task priority | The existing account view stacks appointments, loyalty, favourites, reminders and family profiles. | Lead with the next appointment and its actions; group secondary tools into clearly labelled sections. |
| P2 | Completion and next steps need one consistent presentation | Verification, account creation, business setup, approval and booking are different milestones. Existing improvements do not yet provide one coherent journey. | Show the current milestone, what succeeded, what remains and one primary next action. Preserve entered values on recoverable errors. |

No horizontal overflow was established on the inspected pages. The problem is primarily hierarchy, touch targets, scrolling and task clarity; it should not be described as a proven site-wide overflow defect.

## Business experience recommendations

1. Make the landing view show today’s appointments, pending actions and setup progress before secondary management tools.
2. Provide compact navigation for Today, Calendar, Customers and More. Keep services, staff, hours and chairs/rooms easy to find within management.
3. Keep all seven working days visible in one weekly editor, with independent working/closed states, start/end times and optional breaks. Put date-specific leave or extra hours within the same schedule section with clear labels.
4. Present setup as a checklist with direct actions and precise reasons approval is blocked. Distinguish profile approval from whether a shop has bookable availability.
5. Use short forms, sensible field heights and explicit Saved/Unsaved/Error states. Address lookup should fill supported address fields for review, rather than make owners enter the same information twice.

These are proposed experience changes. They are not claims that all corresponding defects were reproduced in a live authenticated business session during this review.

## What to learn from ebarber

The inspected [public booking flow](https://www.ebarber.gr/en/barbershops/koureioandreas/appointments/step1) uses a focused step header, compact selectable service rows, category filters and a sticky bottom summary showing the selected service count, duration and price with a prominent action. These patterns make the next task more visible on a phone.

Retain Rinero’s branding and approved email/password plus optional passkeys. Do not copy the competitor wholesale: mixed-language labels and reuse of “Book appointment” for intermediate steps can also confuse users. Its private business dashboard was not reviewed. No competitor booking or account was created.

## Options requiring manager approval

- **A — limited repair:** fix the booking jump, improve touch targets and reduce spacing. Smaller scope, but the long page-based journey remains.
- **B — recommended:** redesign the customer booking journey and mobile customer/business navigation together, with compact forms and consistent progress states. More implementation and regression testing, but addresses the repeated usability complaints coherently. Preserve authentication, roles and existing dependencies; any change to those requires separate approval.

## Acceptance checks for the approved implementation

- Test narrow phone, wider phone, tablet and desktop layouts; confirm no clipped controls or horizontal page scrolling.
- Verify service selection, professional selection, date/slot selection, authentication return, review and confirmation as one continuous flow.
- Verify unavailable dates, closed days, validation errors, retries and browser Back without losing context.
- Verify customer bookings/loyalty/account and owner setup/calendar/customer navigation with the correct signed-in roles.
- Check physical-device keyboard behaviour, safe areas, date/time pickers and passkeys before calling phone testing complete.
- Run relevant automated checks and production builds, then manually recheck the finished flows before packaging.

## Outstanding appointment test

The verification email request for the authorised test customer was accepted by the website. The assistant has not confirmed account completion or created/validated an appointment. That end-to-end test remains pending; it must not be reported as passed.

## Approved implementation follow-up — v29

The manager approved all proposed experience improvements. v29 implements the six priority fixes plus the weekly calendar, account grouping, status/next-step presentation and next-available guidance. See deploy/V29-README.md for the full implementation and validation record. Selection summaries persist across booking steps in normal flow so they cannot obscure fields or actions. The original observation section above remains the pre-change baseline.

The local synthetic booking confirmation passed. The separate real customer/business appointment test and physical-device/provider checks remain pending. No production deployment or GitHub push was performed for v29.
