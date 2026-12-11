# v33 — customer journey and search results page, 11 December 2026

Use **Style-by-Rinero-v33-upload.zip**. It includes everything from v32 plus:

1. **Search results page**: the search bar is at the top, with Men / Women / Kids and service chips below it. Results are listed on the left and the map is on the right. On phones a **Show map / Show list** button switches between them. The page no longer repeats the front page banner.
2. **Clearer sign-up**: the page uses sign-up wording and lists what you get with an account. "Forgot your password?" only appears on sign-in. Password or passkey is chosen after the email is verified. Only the screens changed; the server sign-in steps are the same.
3. **Welcome step after sign-up**: book your first appointment, add a family member, choose a theme or add a passkey.
4. **Signed-out Bookings and Loyalty** explain what signing in shows.
5. **Booking**: Continue stays at the bottom on phones; guests at the review step get **Create account** as well as **Sign in**, and their choices are kept.
6. Greek and Spanish for all new text.

No database, login, permission, payment or dependency changes. The business portal is unchanged.

## Installation

Same as v32. Upload the ZIP inside Files in CloudPanel into `/home/rinstyle/style-platform` and run, stopping on failure:

```sh
unzip -o -q Style-by-Rinero-v33-upload.zip
npm run build --workspace @style/customer-web
pm2 restart style-api style-customer-web style-business-portal --update-env
pm2 save
```

## Checks done before packaging

- 136 automated tests passed; the customer website production build passed.
- Previewed on desktop and phone: search list, map view, filters, empty results, sign-up, signed-out Bookings and Loyalty, and guest booking through to the review step.

## Check after installation

1. `/search` on phone and computer: the real map shows pins next to the list.
2. Create a test customer account and confirm the welcome step appears.
3. Book as a guest: at the review step, **Create account** returns you to the booking after sign-up.
