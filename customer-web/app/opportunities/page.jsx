import { T, Localized } from "../ui/language-provider";
import Link from 'next/link';
const API = process.env.STYLE_API_BASE_URL || 'http://localhost:3200';
async function getListings(searchParams) {
  const params = await searchParams;
  const url = new URL('/api/v1/listings', API);
  for (const key of ['type', 'city']) if (params[key]) url.searchParams.set(key, String(params[key]).slice(0, 100));
  try {
    const response = await fetch(url, {
      cache: 'no-store'
    });
    if (!response.ok) return {
      unavailable: true,
      listings: []
    };
    return await response.json();
  } catch {
    return {
      unavailable: true,
      listings: []
    };
  }
}
export const metadata = {
  title: 'Salon jobs and chair rentals',
  description: 'Browse free public job and chair-rental listings posted by salons and studios.'
};
export default async function OpportunitiesPage({
  searchParams
}) {
  const params = await searchParams;
  const {
    listings = [],
    unavailable
  } = await getListings(searchParams);
  return <main id="main-content" className="results-page wrap"><Link className="back-link" href="/"><T>← Style by Rinero</T></Link><div className="results-heading"><span className="eyebrow"><T>FOR PROFESSIONALS</T></span><h1><T>Find your next opportunity.</T></h1><p><T>Browse job openings and chairs available to rent. No account is needed to view or contact a listing.</T></p></div><form className="searchbar results-search" action="/opportunities"><label><span>⌖</span><Localized as="input" name="city" defaultValue={params.city || ''} aria-label="Town or area" placeholder="Town or area" /></label><Localized as="select" aria-label="Listing type" name="type" defaultValue={params.type || ''}><option value=""><T>All listings</T></option><option value="job"><T>Jobs</T></option><option value="chair_rental"><T>Chair rentals</T></option></Localized><button className="button button-orange"><T>Search </T><b>↗</b></button></form>{unavailable ? <div className="results-empty"><b><T>Listings are temporarily unavailable.</T></b><p><T>Please try again shortly.</T></p></div> : listings.length ? <div className="results-grid">{listings.map(item => <article className="result-card" key={item.id}><div className="result-info"><small><T text={item.listing_type === 'job' ? 'JOB OPENING' : 'CHAIR RENTAL'} /> · {item.city}</small><h2>{item.title}</h2><p>{item.business_name}</p><p>{item.description}</p><a href={`mailto:${encodeURIComponent(item.contact_email)}?subject=${encodeURIComponent(item.title)}`}><T>Contact the business ↗</T></a>{item.contact_phone && <a href={`tel:${String(item.contact_phone).replace(/[^+0-9]/g,'')}`}><T>Call the business</T></a>}{/^https?:\/\//i.test(item.contact_url || '') && <a href={item.contact_url} target="_blank" rel="noopener noreferrer"><T>Business website ↗</T></a>}</div></article>)}</div> : <div className="results-empty"><b><T>No public listings match those filters.</T></b><p><T>Try another area or check back later.</T></p></div>}</main>;
}
