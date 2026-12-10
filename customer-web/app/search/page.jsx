import { T, Localized } from "../ui/language-provider";
import Link from 'next/link';
import ShopMap from './shop-map';
import ShopCard from '../ui/shop-card';
import AudienceSwitch from '../ui/audience-switch';
import { readAudience } from '../ui/audience-server';
import DiscoverySearch from '../ui/discovery-search';
const API = process.env.STYLE_API_BASE_URL || 'http://localhost:3200';
async function findShops(params) {
  const url = new URL('/api/v1/shops', API);
  for (const key of ['q', 'city', 'category', 'lat', 'lng', 'audience', 'kids', 'child_age']) if (params[key]) url.searchParams.set(key, String(params[key]).slice(0, 100));
  try {
    const response = await fetch(url, {
      cache: 'no-store'
    });
    if (!response.ok) return {
      shops: [],
      unavailable: true
    };
    return await response.json();
  } catch {
    return {
      shops: [],
      unavailable: true
    };
  }
}
export async function generateMetadata({
  searchParams
}) {
  const params = await searchParams;
  const area = params.city ? ` in ${params.city}` : ' nearby';
  return {
    title: `Find hair, beauty and wellness${area}`,
    description: `Browse local professionals, services and prices${area} with Style by Rinero.`
  };
}
export default async function SearchPage({
  searchParams
}) {
  const params = await searchParams;
  const {audience,kids}=await readAudience(params);
  const {
    shops = [],
    unavailable
  } = await findShops({...params,audience,kids:kids?'1':'0'});
  return <main id="main-content" className={`results-page wrap audience-${audience}${kids?' audience-kids':''}`}><Link className="back-link" href="/"><T>← Style by Rinero</T></Link><div className="results-heading"><span className="eyebrow"><T>YOUR NEXT APPOINTMENT</T></span><h1><T text={kids?"Find a child-friendly appointment.":audience==='women'?"Your next salon moment.":"Find your people."}/></h1><p><T>Compare local shops, services and starting prices.</T></p></div><AudienceSwitch audience={audience} kids={kids}/><DiscoverySearch key={`${audience}-${kids}-${params.city||''}-${params.q||''}`} audience={audience} kids={kids} category={String(params.category||'')} compact initialQuery={String(params.q||'')} initialCity={String(params.city||'')} /><ShopMap shops={shops} audience={audience} kids={kids} />{unavailable ? <div className="results-empty"><b><T>Shop listings are temporarily unavailable.</T></b><p><T>Please try again shortly.</T></p></div> : shops.length ? <div className="discovery-grid">{shops.map(shop=><ShopCard key={`${shop.business_id}-${shop.location_id}`} shop={shop} audience={audience} kids={kids} />)}</div> : <div className="results-empty"><b><T>No shops match those filters yet.</T></b><p><T>Try another service or town. New local businesses will appear here.</T></p></div>}</main>;
}
