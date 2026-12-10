'use client';
import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { customerApi } from '../../ui/customer-api';
import { localeHeaders } from '../../ui/locale-request';
import { dateBounds, instant } from '../../business-account/calendar-dates.cjs';
import { T, useLocale } from '../../ui/language-provider';
export default function AppointmentActions({booking,onUpdated}){
  const {t}=useLocale();const [mode,setMode]=useState(''),[date,setDate]=useState(''),[slots,setSlots]=useState(null),[slot,setSlot]=useState(''),[rating,setRating]=useState(''),[comment,setComment]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const lookup=useRef(0);const [slotsDate,setSlotsDate]=useState('');
  useEffect(()=>()=>{lookup.current++;},[booking.id]);
  const bounds=dateBounds(booking.timezone||'Europe/Dublin');
  const starts=instant(booking.starts_at).getTime();
  const canMove=booking.booking_status==='confirmed'&&booking.payment_status==='not_required'&&starts-Date.now()>Number(booking.cancellation_hours)*3600000;
  const canReview=booking.booking_status==='completed'&&!booking.review_rating;
  async function run(fn){setBusy(true);setError('');setNotice('');try{await fn()}catch(error){setError(error.message)}finally{setBusy(false)}}
  async function find(event){event.preventDefault();const identity=++lookup.current;const requestedDate=date;setBusy(true);setError('');setSlots(null);setSlot('');setSlotsDate('');try{const result=await customerApi(`me/bookings/${booking.id}/slots?date=${requestedDate}`);if(identity===lookup.current){setSlots(result.slots);setSlotsDate(requestedDate);}}catch(e){if(identity===lookup.current)setError(e.message)}finally{if(identity===lookup.current)setBusy(false)}}
  async function move(event){event.preventDefault();await run(async()=>{const chosen=slots?.find(item=>`${item.professional_id}|${item.starts_at}`===slot);if(!chosen||slotsDate!==date)return;lookup.current++;await customerApi(`me/bookings/${booking.id}/reschedule`,{professional_id:chosen.professional_id,starts_at:chosen.starts_at,local_date:date});setMode('');setNotice('Appointment rescheduled.');await onUpdated()})}
  async function review(event){event.preventDefault();await run(async()=>{await customerApi(`me/bookings/${booking.id}/review`,{rating:Number(rating),comment});setMode('');setNotice('Thank you. Your review has been published.');await onUpdated()})}
  async function calendar(){await run(async()=>{const response=await fetch(`/api/v1/me/bookings/${booking.id}/calendar`,{credentials:'same-origin',headers:localeHeaders()});if(!response.ok)throw new Error(t('The request could not be completed.'));const url=URL.createObjectURL(await response.blob());const link=document.createElement('a');link.href=url;link.download=`rinero-${booking.public_code}.ics`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)})}
  return <div className="appointment-tools"><div className="appointment-tool-buttons">
    {booking.booking_status==='confirmed'&&<button className="account-switch" onClick={calendar} disabled={busy}><T>Add to calendar</T></button>}
    {canMove&&<button className="account-switch" onClick={()=>{lookup.current++;setMode(mode==='move'?'':'move');setError('');setSlots(null);setSlot('');setSlotsDate('');setBusy(false)}} disabled={busy}><T>Change appointment</T></button>}
    <Link className="account-switch" href={`/shops/${booking.business_id}?service_id=${booking.service_id}&professional_id=${booking.professional_id}&location_id=${booking.location_id}&family_profile_id=${booking.family_profile_id || ''}&audience=${booking.recipient_gender==='female'?'women':'men'}&kids=${booking.recipient_age!=null && Number(booking.recipient_age)<18?'1':'0'}#book`}><T>Book again</T></Link>
    {canReview&&<button className="account-switch" onClick={()=>setMode(mode==='review'?'':'review')} disabled={busy}><T>Write a review</T></button>}
    {booking.review_rating&&<span><T>Your rating</T>: {'★'.repeat(booking.review_rating)}</span>}
  </div>
  {mode==='move'&&<div className="appointment-edit"><p><T>Choose a new time for the same service and location. Your existing appointment stays reserved until the change is confirmed.</T></p><form onSubmit={find}><label><T>New appointment date</T><input type="date" required min={bounds.today} max={bounds.last} value={date} onChange={event=>{lookup.current++;setDate(event.target.value);setSlots(null);setSlot('');setSlotsDate('');setBusy(false)}}/></label><button className="button button-outline" disabled={busy}><T text={busy?'Please wait…':'Show available times'}/></button></form>{slots&&<>{slots.length?<form onSubmit={move}><label><T>Available times</T><select required value={slot} onChange={event=>setSlot(event.target.value)}><option value="">{t('Choose a time')}</option>{slots.map(item=><option key={`${item.professional_id}|${item.starts_at}`} value={`${item.professional_id}|${item.starts_at}`}>{item.local_time} · {item.professional_name}</option>)}</select></label><button className="button button-orange" disabled={busy||!slot||slotsDate!==date}><T>Confirm new time</T></button></form>:<p><T>No available times on this date.</T></p>}</>}</div>}
  {mode==='review'&&<form className="appointment-edit" onSubmit={review}><label><T>Your rating</T><select required value={rating} onChange={event=>setRating(event.target.value)}><option value="">{t('Choose a rating')}</option>{[5,4,3,2,1].map(value=><option key={value} value={value}>{'★'.repeat(value)} ({value}/5)</option>)}</select></label><label><T>Your experience (optional)</T><textarea maxLength={1000} value={comment} onChange={event=>setComment(event.target.value)} /></label><p><T>Your review will be public. Please leave out personal or contact details.</T></p><button className="button button-orange" disabled={busy}><T>Publish review</T></button></form>}
  {error&&<p role="alert"><T text={error}/></p>}{notice&&<p role="status"><T text={notice}/></p>}
  </div>;
}
