import { readAudience } from '../../ui/audience-server';
import { audienceHref, serviceAudience } from '../../ui/audience';
import AudienceSwitch from '../../ui/audience-switch';
import { T } from "../../ui/language-provider";
import Link from 'next/link';
import ShopReviews from '../../ui/shop-reviews';
import { FavouriteButton } from '../../ui/favourites';
import BookingPanel from './booking-panel';
const API = process.env.STYLE_API_BASE_URL || 'http://127.0.0.1:3200';
async function getShop(id) {
  try {
    const response = await fetch(new URL(`/api/v1/shops/${encodeURIComponent(id)}/booking-options`, API), {
      cache: 'no-store'
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}
export async function generateMetadata({
  params
}) {
  const {
    id
  } = await params;
  const data = await getShop(id);
  return {
    title: data?.business?.name || 'Shop services',
    description: data?.business?.description || 'View services, prices and appointment times.',
    alternates: {
      canonical: `/shops/${id}`
    }
  };
}
export default async function ShopPage({
  params, searchParams
}) {
  const {
    id
  } = await params;
  const requested = await searchParams;
  const {audience,kids}=await readAudience(requested);
  const data = await getShop(id);
  if (!data) return <main id="main-content" className="results-page wrap"><Link className="back-link" href={audienceHref('/search',audience,kids)}><T>← Search shops</T></Link><div className="results-empty"><b><T>Shop details are unavailable.</T></b><p><T>It may be inactive or temporarily unreachable.</T></p></div></main>;
  const {
    business,
    locations,
    services: allServices,
    professionals
  } = data;
  const services=allServices.filter(service=>serviceAudience(service,audience,kids));
  return <main id="main-content" className={`results-page wrap audience-${audience}${kids?' audience-kids':''}`}><AudienceSwitch audience={audience} kids={kids}/><Link className="back-link" href={audienceHref('/search',audience,kids)}><T>← Search shops</T></Link>
    <header className="shop-profile-heading">{business.cover_photo_url && <img className="shop-cover" src={business.cover_photo_url} alt="" />}<div className="shop-profile-title">{business.logo_url && <img className="shop-logo" src={business.logo_url} alt="" />}<div><span className="eyebrow"><T text={business.category} /></span><h1>{business.name}</h1><FavouriteButton shop={{business_id:business.id,...business}} /><p><T text={business.description || 'Choose a service, see the team and book a time.'} /></p></div></div>
      {!!locations.length && <div className="shop-locations">{locations.map(location => <span key={location.id}>⌖ {location.name} · {location.address}, {location.city}{location.eircode ? ` · ${location.eircode.slice(0,3)} ${location.eircode.slice(3)}` : ''}</span>)}</div>}
    </header>
    <section className="shop-services"><div className="section-heading"><span className="eyebrow"><T>SERVICES & PRICES</T></span><h2><T>What would you like?</T></h2></div>{services.length ? <div className="service-list">{services.map(service => <article className="service-row" key={service.id}><div><b>{service.name}</b><small>{service.duration_minutes}<T> minutes · </T><T text={kids?'Kids':(service.audience === 'all' ? 'Everyone' : service.audience === 'men' ? 'Men' : 'Women')} /></small>{service.description && <p>{service.description}</p>}</div><strong>€{(service.price_cents / 100).toFixed(2)}</strong><a className="button button-outline" href={audienceHref(`/shops/${id}#book`,audience,kids,{service_id:service.id,location_id:requested?.location_id || ''})}><T>Choose time</T></a></article>)}</div> : <div className="results-empty"><b><T>No active services are listed yet.</T></b></div>}</section>
    {!!professionals.length && <section className="shop-team"><div className="section-heading"><span className="eyebrow"><T>THE TEAM</T></span><h2><T>Choose your person.</T></h2></div><div className="team-strip">{professionals.map(person => <article className="team-card" key={person.id}>{person.photo_url ? <img src={person.photo_url} alt="" /> : <span className="team-avatar">✦</span>}<div><b>{person.name}</b>{person.bio && <p>{person.bio}</p>}</div></article>)}</div></section>}
    <section id="contact-shop" className="shop-contact account-panel"><h2><T>Contact the shop</T></h2>{locations.map(location=><div key={location.id}><b>{location.name}</b><p>{location.address}, {location.city}</p>{location.phone&&String(location.phone).replace(/[^+0-9]/g,'').length>3?<a className="button button-outline" href={`tel:${String(location.phone).replace(/[^+0-9]/g,'')}`}>{location.phone}</a>:<p><T>No phone number is listed. Please contact the shop directly at this address.</T></p>}</div>)}</section>
    <BookingPanel key={`${id}-${audience}-${kids}-${requested?.service_id || ''}-${requested?.location_id || ''}`} shopId={id} audience={audience} kids={kids} /><ShopReviews shopId={id} />
  </main>;
}
