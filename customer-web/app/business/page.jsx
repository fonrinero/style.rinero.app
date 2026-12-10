import { T } from "../ui/language-provider";
import Link from 'next/link';
import BusinessSession from './business-session';
export const metadata = {
  title: 'Business tools for salons and barbers',
  description: 'Manage locations, professionals, services, availability, bookings, payments and loyalty with Style by Rinero.'
};
export default function BusinessPage() {
  return <main id="main-content" className="results-page wrap"><Link className="back-link" href="/"><T>← Style by Rinero</T></Link><div className="results-heading"><span className="eyebrow"><T>BUSINESS SPACE</T></span><h1><T>Your team and appointments, in sync.</T></h1><p><T>Set up your locations, team, services, prices, schedules and breaks. Keep bookings, customer loyalty and payment reporting together.</T></p><BusinessSession/></div><div className="steps-grid"><article><div>01</div><h3><T>Build your profile</T></h3><p><T>Add shop photos, branches, professionals, service menus and age policies.</T></p></article><article><div>02</div><h3><T>Set availability</T></h3><p><T>Set individual schedules, breaks, leave and the professionals customers can choose.</T></p></article><article><div>03</div><h3><T>Choose payment rules</T></h3><p><T>Offer full payment, a deposit, or payment at the shop. Show cancellation terms before booking.</T></p></article></div><div className="results-empty"><b><T>Stripe Connect is the planned payment route.</T></b><p><T>Live payment collection stays off until a connected account and payment credentials are configured. The agreed platform fee is €0.50 per payment, including deposits.</T></p></div></main>;
}
