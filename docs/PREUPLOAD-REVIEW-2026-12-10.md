# Pre-upload customer and business review — 10 December 2026

## Recommendation

**Hold the current v29 upload.** The feature implementation is present, but this deeper review found functional and usability regressions that the existing passing tests did not detect. Fix R01–R06 and recheck the affected flows before replacing the upload package. The remaining items should also be addressed or explicitly accepted with their limitations understood.

This review did not change application code, authentication, permissions, dependencies or production. The existing ZIP was not rebuilt to imply these findings were fixed.

## What was checked

- The production-built website on an isolated local synthetic API, not a real customer database.
- Public screens: homepage, search, business introduction, customer sign-in, recovery, business sign-in, opportunities and team invitation.
- Customer account with actual sample appointment cards, loyalty section, account security and QR visit-request entry.
- All 15 owner workspace sections: Overview, Profile, Locations, Services, Team, Hours, Calendar, Customers, Reports, Payments, Loyalty, Workstations, Listings, Children and Activity.
- Administrator review details and approval readiness display, without approving a business.
- Phone layouts at 390 px, narrow translated navigation at 320 px, plus desktop calendar behaviour.
- Source review of role gates, empty/error states, booking/rescheduling logic, weekly hours, calendar positioning, setup progress and localisation.
- A separate isolated component reproduction of the rescheduling response race.
- Existing automated suite: 125 tests passed. ZIP integrity and all included file hashes passed. These checks establish build/package consistency, not a defect-free user experience.

## Customer findings

### R01 — High: appointment actions are off-screen on phones

**Browser confirmed.** At a 390 px viewport, the signed-in account page with sample appointments had a document width of **608 px**. Add to calendar, Change appointment, Book again and review controls extended beyond the right edge. The loyalty anchor inherited the same page overflow because appointment cards remain on the page.

The appointment action wrapper remained beside the main card instead of fitting within the phone layout. This is a functional access problem, not just extra whitespace.

**Corrective action:** make each appointment card and its tool group stack/wrap within the available width; test confirmed, completed, cancelled and paid cards with long names. Verify every action remains reachable without horizontal scrolling at 320/390 px.

Source: `customer-web/app/account/ui/booking-history.jsx`, `customer-web/app/account/ui/appointment-actions.jsx`, `.appointment-item`/`.appointment-tools` rules in `globals.css` and `experience.css`.

### R02 — High: Book another appointment returns to an empty review step

**Browser confirmed.** After a synthetic confirmation, clicking Book another appointment left the wizard on **Step 4/4: Review your appointment**, with no selected time and only a Back button. The user must work backwards to recover.

The action clears `booking` but leaves `step` at 3 after the earlier confirmation cleared the selected slot.

**Corrective action:** reset to a defined starting step, clear stale availability/errors and retain only intentional reusable choices. Add a confirmation → another booking regression check.

Source: `customer-web/app/shops/[id]/booking-panel.jsx:214`.

### R03 — High: rescheduling can show times from the wrong date

**Isolated component reproduction confirmed.** Start a lookup for 2 January, change the input to 3 January while it is pending, then resolve the earlier lookup. The component displays a slot for **2 January while the selected date is 3 January**.

The new-booking panel rejects stale responses, but AppointmentActions does not apply the same request identity/cancellation protection. Server validation may reject the later submission; this review does not claim an incorrect booking was written to the database.

**Corrective action:** invalidate pending slot lookups when the date, booking or edit mode changes; associate the chosen slot with its searched date. Recheck delayed responses and closing/reopening the editor.

Source: `customer-web/app/account/ui/appointment-actions.jsx`, `find()` and the date input handler. Reproduction output: `selected_date=2027-01-03`, `stale_slot=sample|2027-01-02T10:00:00Z`.

### R07 — Medium: a direct service link skips the recipient/location step

**Source confirmed.** A URL containing `service_id` moves an adult booking directly to the professional step. The appointment recipient selector exists only in the preceding service step. A signed-in person booking for a family member can miss that choice and default to themselves; changing branch also requires discovering Back.

**Corrective action:** keep a clearly visible Edit/Change action for recipient, service and location in the selection summary, or require confirmation of those choices before advancing. Preserve the existing return/rebooking context.

Source: `booking-panel.jsx`, initial `setStep(1)` and the step-0 fieldset.

### R08 — Medium: device and shop timezones are mixed

**Source confirmed.** New-booking minimum dates use the device-local `todayLocal()`, while maximum dates use UTC. Rescheduling uses UTC minimum/maximum dates. Neither follows the selected shop’s timezone consistently. A customer in another country near midnight can see the wrong permitted date boundary.

Business calendar action visibility also uses `new Date(b.ends_at)` directly, while other code explicitly treats database timestamps as UTC. If a database value has no timezone suffix, completion/no-show controls can appear too early or late on a device outside the server timezone.

**Corrective action:** use the selected location timezone for calendar dates and a single explicit UTC parser for stored instants. Test midnight, summer time and a device in a different timezone.

Sources: `booking-panel.jsx:26`, its date input, `appointment-actions.jsx`, `business-dashboard.jsx:346`.

### R09 — Medium: transient failures can look like missing data or signed-out state

**Source confirmed.** Booking account lookup failures are converted to `null`; family-profile lookup failures are converted to an empty list. A network/service problem can therefore look like a logged-out user or a customer with no family profiles. Initial booking-options failure shows error text without an in-panel Retry.

**Corrective action:** distinguish unauthenticated, empty and failed states; provide Retry while preserving the user’s selection. Avoid suggesting that users recreate profiles/accounts when the fetch failed.

Source: `booking-panel.jsx`, initial Promise.all and family-profile catch handlers.

### R10 — Medium: paid-booking restrictions lack a clear next action

**Source confirmed.** Paid bookings do not receive the usual customer cancellation/rescheduling controls, but the account heading broadly says customers can manage/cancel appointments there. The card does not explain that restriction or provide the shop contact/refund route.

**Corrective action:** explain the applicable policy and provide a clear contact/support action. This does **not** authorise changing refund or cancellation rules.

Sources: `booking-history.jsx` (`canCancel`) and `appointment-actions.jsx` (`canMove`).

## Business findings

### R04 — High: calendar navigation resets the selected professional and view

**Browser confirmed.** Selected Nikos in the professional filter, clicked Next period: the filter returned to All professionals. Selected Day view on Sunday 20 December, clicked Next period: Monday 21 December appeared in Week view.

The date-range request key remounts the whole panel, resetting AppointmentCalendar’s local state.

**Corrective action:** retain calendar view, staff filter and selected-date intent across fetches/week boundaries; keep stale-response isolation without remounting all interactive state. Check both day and week navigation.

Sources: `business-dashboard.jsx:285` and local state in `appointment-calendar.jsx`.

### R05 — High: short services occupy the wrong calendar duration

**Source confirmed.** Event layout uses `Math.max(30, actualDurationMinutes)`. A 15-minute appointment is therefore drawn and overlap-grouped as if it lasted 30 minutes. Sequential short services can look overlapping; labels can also disappear inside short scrollable cards.

**Corrective action:** derive time geometry and collisions from actual start/end times. Handle minimum touch targets/compact labels separately from the represented appointment duration.

Source: `appointment-calendar.jsx:50` and event height/cluster calculations.

### R06 — High: Greek navigation overflows on narrow phones

**Browser confirmed.** At 320 px with Greek selected, the owner page width became **349 px**. The long business-account label pushed the menu towards/outside the screen, and translated management labels overflowed their small tiles. English administrator view at the same width stayed within the page.

**Corrective action:** constrain/wrap or shorten account labels, retain a reachable menu, and allow management tiles to accommodate translated labels. Check English, Greek and Spanish at narrow widths, not just English at 390 px.

Sources: `site-header.jsx`, mobile topbar and manage-tabs rules.

### R11 — Medium: multi-location calendar lacks branch context

**Source confirmed.** The calendar has a professional filter but no location filter. Appointment cards and the expanded existing detail block do not show `location_name`. All grid positions use the first location’s timezone. An owner with several locations cannot reliably tell which branch an appointment belongs to from this view.

**Corrective action:** add branch context to cards/details, and a location selection or clearly stated common display timezone. Keep queries and dates consistent with the chosen view.

Sources: `business-dashboard.jsx:346` and `appointment-calendar.jsx`.

### R12 — Medium: new-item forms can keep creating rather than editing

**Source confirmed.** After an Add service/location/professional save, the form retains its values and shows Saved. It does not adopt the created record ID or reset to an explicitly new form. `saveEntity()` selects POST versus PUT using `editing?.id`, so changing a just-saved form and pressing Save changes again still follows the creation path.

**Corrective action:** either switch the saved form to editing the new record, or clear it and label an explicit Add another action. Recheck duplicate-save and correction-after-save journeys against a real test database.

Sources: `business-dashboard.jsx`, `Editor`, `saveEntity()` and the Add service/location/team forms; creation routes in `server/business-platform.cjs`.

## Shared navigation and polish

### R13 — Medium: bottom navigation does not represent the current section reliably

**Browser/source confirmed.** On account appointments, Account remains highlighted while Bookings is not. Query/hash links are excluded by the `aria-current` condition; business shortcuts similarly do not mark the active management section. On phones, previous/next calendar controls also lack an explicit visible day/week label while the responsive presentation can show a single day.

**Corrective action:** derive active state from the actual route plus query/hash/current section. Label calendar navigation so a user knows whether the next action changes a day or a week.

Source: `site-header.jsx` bottom-link `aria-current` and `appointment-calendar.jsx` period controls.

### R14 — Medium: customer-based staff accounts can see inappropriate shortcuts

**Source confirmed.** Header shortcuts hide Customers only when the global account role is exactly `staff`. Invited ordinary staff can have a customer account with business membership; their shortcut list can then include Customers although the workspace/backend denies it.

**Corrective action:** build business shortcuts from the selected business membership, matching existing server permissions. This is a navigation fix; no permission expansion is recommended.

Sources: `site-header.jsx` and the staff section allow-list in `server/business-platform.cjs`.

### R15 — Lower: accessibility/localisation/metadata are incomplete

**Browser/source confirmed.** The new Skip to content link has no `main-content` destination on team invitation, security and loyalty entry pages. Calendar weekday/month labels are hard-coded to `en-IE`; some shortcut labels remained English in the Greek view. Several account-related browser titles repeat “Style by Rinero” twice.

**Corrective action:** supply one valid main target per page, localise dates/labels consistently and remove duplicated metadata suffixes. Include keyboard-only testing and visible focus checks.

## Decisions and integration gaps — not silently changed

- Readiness is evaluated for the business as a whole; one bookable staff/location combination does not establish that every branch is ready. A branch-by-branch publishing policy is still a manager decision.
- Calendar/API lists have fixed limits (including 1,000 bookings) without a clear truncated-results indication. This is a scaling gap to address before high-volume/multi-branch use.
- No real SMTP delivery, MariaDB write/rollback, Stripe payment/refund, live Google lookup, Turnstile challenge, physical-device passkey or NFC scan was certified in this review. Synthetic UI success must not be presented as live integration success.
- The previously requested real test customer appointment remains uncompleted. No actual user account or real appointment was created here.

## Recommended order

1. Fix the six high-priority findings without changing authentication or approval policy.
2. Fix the medium navigation/recovery/location-context issues, and clarify the new-item save behaviour.
3. Add meaningful regression coverage for repeated booking, date-change races, calendar state persistence, short durations, populated account cards and translated phone widths.
4. Rebuild and repackage; repeat customer and owner journeys using the final production build. Then complete the authorised live integration and physical-device checks before launch.

The current v29 ZIP passes integrity checks but contains these defects. Its checksum is `7797f08012d10a2780d68b72890708f0ff2ed6ae92c019b73289d1c9c6682b9b`. Do not treat the earlier green build/audit as upload approval.

## Follow-up

All 15 findings above were subsequently fixed and rechecked for the v30 replacement. This document retains the original findings as the audit baseline. See [the item-by-item closure record](REVIEW-FIXES-2026-12-10.md). The hold applies to the unchanged v29 archive; it is not a statement that v30 contains the same unresolved findings.
