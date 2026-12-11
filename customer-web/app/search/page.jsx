import { T } from "../ui/language-provider";
import Link from 'next/link';
import ShopMap from './shop-map';
import ShopCard from '../ui/shop-card';
import AudienceSwitch from '../ui/audience-switch';
import { readAudience } from '../ui/audience-server';
import { audienceHref } from '../ui/audience';
import DiscoverySearch from '../ui/discovery-search';
const API = process.env.STYLE_API_BASE_URL || 'http://localhost:3200';
const CATEGORIES = [['', 'All'], ['barber', 'Barbers'], ['hair', 'Hair salons'], ['nails', 'Nails'], ['beauty', 'Beauty & wellness']];
async function findShops(params) {
  const url = new URL('/api/v1/shops', API);
  for (const key of ['q', 'city', 'category', 'lat', 'lng', 'audience', 'kids', 'child_age']) if (params[key]) url.searchParams.set(key, String(params[key]).slice(0, 100));
  try {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) return { shops: [], unavailable: true };
    return await response.json();
  } catch {
    return { shops: [], unavailable: true };
  }
}
export async function generateMetadata({ searchParams }) {
  const params = await searchParams;
  const area = params.city ? ` in ${params.city}` : ' nearby';
  return {
    title: `Find hair, beauty and wellness${area}`,
    description: `Browse local professionals, services and prices${area} with Style by Rinero.`
  };
}
// Keeps the current search (town, text, location) when a filter or view changes.
function searchHref(params, audience, kids, changes) {
  const extra = {};
  for (const key of ['q', 'city', 'category', 'lat', 'lng', 'view']) if (params[key]) extra[key] = String(params[key]);
  for (const [key, value] of Object.entries(changes)) { if (value) extra[key] = value; else delete extra[key]; }
  return audienceHref('/search', audience, kids, extra);
}
export default async function SearchPage({ searchParams }) {
  const params = await searchParams;
  const { audience, kids } = await readAudience(params);
  const { shops = [], unavailable } = await findShops({ ...params, audience, kids: kids ? '1' : '0' });
  const category = String(params.category || '');
  const city = String(params.city || '');
  const view = params.view === 'map' ? 'map' : 'list';
  const near = params.lat && params.lng;
  const count = shops.length;
  const heading = count === 1
    ? city ? '1 place in {city}' : near ? '1 place near you' : '1 place'
    : city ? '{count} places in {city}' : near ? '{count} places near you' : '{count} places';
  return <main id="main-content" className={`results-page search-results audience-${audience}${kids ? ' audience-kids' : ''}`}>
    <div className="search-toolbar">
      <div className="wrap">
        <DiscoverySearch key={`${audience}-${kids}-${city}-${params.q || ''}`} audience={audience} kids={kids} category={category} compact initialQuery={String(params.q || '')} initialCity={city} />
        <div className="search-filters">
          <AudienceSwitch audience={audience} kids={kids} />
          <nav className="search-categories" aria-label="Service type">{CATEGORIES.map(([key, label]) => <Link key={key || 'all'} href={searchHref(params, audience, kids, { category: key })} aria-current={category === key ? 'page' : undefined}><T text={label} /></Link>)}</nav>
        </div>
      </div>
    </div>
    <div className={`search-split wrap search-view-${view}`}>
      <section className="search-list" aria-labelledby="search-results-title">
        <div className="search-list-heading">
          <h1 id="search-results-title"><T text={unavailable ? 'Shop search' : heading} values={{ count, city }} /></h1>
          {!unavailable && count > 0 && <p><T>Compare services, prices and reviews, then book a time.</T></p>}
        </div>
        {unavailable ? <div className="results-empty"><b><T>Shop listings are temporarily unavailable.</T></b><p><T>Please try again shortly.</T></p></div>
          : count ? <div className="search-results-list">{shops.map(shop => <ShopCard key={`${shop.business_id}-${shop.location_id}`} shop={shop} audience={audience} kids={kids} row />)}</div>
          : <div className="results-empty"><b><T>No shops match those filters yet.</T></b><p><T>Try another service or town. New local businesses will appear here.</T></p>{(category || params.q || city) && <Link className="button button-outline" href={audienceHref('/search', audience, kids)}><T>Clear filters</T></Link>}</div>}
      </section>
      <aside className="search-map" aria-label="Map"><ShopMap shops={shops} audience={audience} kids={kids} compact /></aside>
    </div>
    {count > 0 && <Link className="search-view-toggle button button-orange" href={searchHref(params, audience, kids, { view: view === 'map' ? '' : 'map' })} scroll={false}><span aria-hidden="true">{view === 'map' ? '☰' : '⌖'}</span><T text={view === 'map' ? 'Show list' : 'Show map'} /></Link>}
  </main>;
}
