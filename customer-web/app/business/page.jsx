import { T } from "../ui/language-provider";
import Link from 'next/link';
import BusinessSession from './business-session';
export const metadata = {
  title: 'Online booking for salons and barbers',
  description: 'Free online booking, calendar, team schedules and customer loyalty for salons, barbers and beauty studios. €0.50 per online payment.'
};
const BENEFITS = [
  ['▦', 'Bookings day and night', 'Customers book real free times from your page, even when you are with a client.'],
  ['◷', 'One calendar for the team', 'See every appointment by day or week, with a colour for each professional.'],
  ['★', 'Loyalty that brings people back', 'Customers collect stamps on their visits and earn a reward.'],
  ['⌖', 'Found by local customers', 'Your shop appears in search and on the map with your services and prices.']
];
const STEPS = [
  ['Create your account', 'Verify your email and add your business name.'],
  ['Set up your shop', 'Add your location, services, team and opening hours.'],
  ['Start taking bookings', 'Once we have checked your details, your page goes live and customers can book.']
];
const FAQ = [
  ['Do I pay anything to start?', 'No. Listing your business and taking bookings is free.'],
  ['When is the €0.50 fee charged?', 'Only when a customer pays online, including deposits. Bookings paid at the shop have no fee.'],
  ['Can customers pay online?', 'Online payments are being prepared. Until they are switched on, customers pay at the shop.'],
  ['Why do you check new businesses?', 'We check each new business before it appears in search, to keep listings real. You can finish your setup while you wait.'],
  ['Can my team use it?', 'Yes. Invite your staff and managers. Each person gets their own sign-in.'],
  ['I work alone. Is it for me?', 'Yes. Add yourself as the only professional and customers book straight into your calendar.']
];
export default function BusinessPage() {
  return <main id="main-content" className="business-landing">
    <section className="business-landing-hero wrap">
      <span className="eyebrow"><T>FOR SALONS, BARBERS AND STUDIOS</T></span>
      <h1><T>Your bookings, team and regulars in one place.</T></h1>
      <p><T>Let customers book online, keep one calendar for your team and reward people who come back.</T></p>
      <BusinessSession />
      <p className="business-landing-note"><T>Free to list your business. €0.50 per online payment. Pay-at-shop bookings are free.</T></p>
    </section>
    <section className="business-landing-section wrap" aria-labelledby="benefits-title">
      <h2 id="benefits-title"><T>What you get</T></h2>
      <div className="business-benefits">{BENEFITS.map(([icon, title, text]) => <article key={title}><span aria-hidden="true">{icon}</span><h3><T text={title} /></h3><p><T text={text} /></p></article>)}</div>
    </section>
    <section className="business-landing-section wrap" aria-labelledby="how-title">
      <h2 id="how-title"><T>How it works</T></h2>
      <ol className="business-steps">{STEPS.map(([title, text], index) => <li key={title}><span aria-hidden="true">{index + 1}</span><div><h3><T text={title} /></h3><p><T text={text} /></p></div></li>)}</ol>
    </section>
    <section className="business-landing-section wrap" aria-labelledby="pricing-title">
      <div className="business-pricing">
        <div><h2 id="pricing-title"><T>Simple pricing</T></h2><p><T>No monthly fee.</T></p></div>
        <dl><div><dt><T>Listing and bookings</T></dt><dd><T>Free</T></dd></div><div><dt><T>Pay-at-shop bookings</T></dt><dd><T>Free</T></dd></div><div><dt><T>Online payment or deposit</T></dt><dd>€0.50</dd></div></dl>
      </div>
    </section>
    <section className="business-landing-section wrap" aria-labelledby="faq-title">
      <h2 id="faq-title"><T>Questions</T></h2>
      <div className="business-faq">{FAQ.map(([question, answer]) => <details key={question}><summary><T text={question} /></summary><p><T text={answer} /></p></details>)}</div>
    </section>
    <section className="business-landing-final wrap"><h2><T>Ready when you are.</T></h2><BusinessSession /></section>
  </main>;
}
