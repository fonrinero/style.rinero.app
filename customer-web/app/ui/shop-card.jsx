import Link from 'next/link';
import { audienceHref } from './audience';
import { T } from './language-provider';
import { FavouriteButton } from './favourites';
export default function ShopCard({ shop, audience='men', kids=false, row=false }) {
  const photo = shop.photo_url || shop.cover_photo_url;
  return <article className={`discovery-card${row?' result-row':''}`}>
    <div className="discovery-photo">{photo ? <img src={photo} alt="" loading="lazy" /> : <div className="shop-monogram" aria-hidden="true">{shop.name.slice(0,1)}</div>}<span className="shop-category"><T text={shop.category} /></span><FavouriteButton shop={shop} /></div>
    <div className="discovery-card-body">{kids&&<p className="child-policy-badge"><T text={shop.minimum_child_age!=null?'Children from age {age}':'Children welcome'} values={{age:shop.minimum_child_age}} /></p>}<div className="shop-name-row"><h3><Link href={audienceHref(`/shops/${shop.business_id}`,audience,kids,{location_id:shop.location_id || ''})}>{shop.name}</Link></h3>{Number(shop.review_count)>0 && <span className="shop-rating">★ {shop.rating} <small>({shop.review_count})</small></span>}</div>
      <p>{[shop.location_name,shop.city].filter(Boolean).join(' · ')}</p>
      <div className="shop-card-bottom"><span>{shop.from_price_cents!=null && <><T>From</T> €{(Number(shop.from_price_cents)/100).toFixed(2)}</>}</span><Link className="button button-outline" href={audienceHref(`/shops/${shop.business_id}#book`,audience,kids,{location_id:shop.location_id || ''})}><T>Book appointment</T></Link></div>
    </div>
  </article>;
}
