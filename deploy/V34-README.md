# v34 — business onboarding and review, 11 December 2026

Use **Style-by-Rinero-v34-upload.zip**. It includes everything from v33 plus:

1. **New public business page** (`/business`): benefits, how it works, pricing ("Free to list your business. €0.50 per online payment. Pay-at-shop bookings are free."), and common questions. The internal payment text is gone.
2. **Clearer business sign-up**: plain wording, and the password or passkey choice comes after the email is verified.
3. **5-step setup wizard**: Location → Services → Team → Working hours → Submit for review, with "Step N of 5" and a progress bar.
4. **Quick add services** for each business type, with name and duration filled in. The owner types the price.
5. **"I work alone"**: adds the owner as the professional, with all services assigned.
6. **Submit for review**: the owner sends a finished setup for approval and sees Submitted / Changes requested. The admin list shows "Submitted for review · date".
7. **Approval email** to the owner when the admin approves. If email fails, the approval is still saved.

No database migration: the submit date is stored in the existing business settings. No dependency changes. The business portal is unchanged.

## Installation

Upload the ZIP inside Files in CloudPanel into `/home/rinstyle/style-platform` and run, stopping on failure:

```sh
unzip -o -q Style-by-Rinero-v34-upload.zip
npm run build --workspace @style/customer-web
pm2 restart style-api style-customer-web style-business-portal --update-env
pm2 save
```

`style-api` must restart to load the new review and email code.

## Checks done before packaging

- 138 automated tests passed, including 2 new tests: only an owner with a finished setup can submit, and approval sends the email without failing when email is down.
- The customer website production build passed.
- Previewed: business page, business sign-up, and the wizard in its in-progress, ready, submitted and changes-requested states.

## Check after installation

1. Open `/business` on phone and computer.
2. With a test business: finish setup, press **Submit for review**, then approve it in the admin page and confirm the owner email arrives.
