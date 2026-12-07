'use client';
import { useEffect, useState } from 'react';
import { customerApi } from './customer-api';
import { T, useLocale } from './language-provider';
export default function ShopReviews({ shopId }) {
  const { language }=useLocale();const [data,setData]=useState(null),[error,setError]=useState('');
  useEffect(()=>{let active=true;customerApi(`shops/${shopId}/reviews`).then(data=>{if(active)setData(data)}).catch(error=>{if(active)setError(error.message)});return()=>{active=false}},[shopId]);
  return <section className="shop-reviews" id="reviews"><div className="section-heading"><span className="eyebrow"><T>VERIFIED VISITS</T></span><h2><T>What customers say</T></h2></div>{error?<p role="status"><T>Reviews are temporarily unavailable.</T></p>:!data?<p><T>Loading…</T></p>:Number(data.review_count)===0?<p><T>No reviews yet. Reviews appear after completed appointments.</T></p>:<><p className="review-summary">★ {data.rating} <span>({data.review_count} <T>reviews</T>)</span></p><div className="review-grid">{data.reviews.map(review=><article key={review.id}><div><b aria-label={`${review.rating}/5`}>{'★'.repeat(review.rating)}{'☆'.repeat(5-review.rating)}</b><span><T>Verified visit</T></span></div>{review.comment&&<p>{review.comment}</p>}<time dateTime={review.created_at}>{new Date(review.created_at).toLocaleDateString(language,{dateStyle:'medium'})}</time></article>)}</div></> }</section>;
}
