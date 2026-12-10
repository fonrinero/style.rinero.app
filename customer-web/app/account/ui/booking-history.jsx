'use client';

import { userMessage } from "../../ui/translate.cjs";
import { localeHeaders } from '../../ui/locale-request';
import { T, useLocale } from "../../ui/language-provider";
import AppointmentActions from './appointment-actions';
import {instant} from '../../business-account/calendar-dates.cjs';
import { useCallback, useEffect, useState } from 'react';
async function api(path, payload, method = payload === undefined ? 'GET' : 'POST') {
  const response = await fetch(`/api/v1/${path}`, {
    method,
    credentials: 'same-origin',
    headers: {
      ...localeHeaders(),
      ...(payload === undefined ? {} : {
        'Content-Type': 'application/json'
      })
    },
    body: payload === undefined ? undefined : JSON.stringify(payload),
    cache: 'no-store'
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'The request could not be completed.');
  return data;
}
function appointmentDate(value, language, timeZone) {
  const date = instant(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString(language, {
    dateStyle: 'medium',
    timeStyle: 'short', timeZone
  });
}
function money(cents, language) {
  return new Intl.NumberFormat(language, {
    style: 'currency',
    currency: 'EUR'
  }).format(Number(cents || 0) / 100);
}
export default function BookingHistory() {
  const {
    t,
    language
  } = useLocale();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const refresh = useCallback(async () => {
    setError('');
    try {
      const result = await api('me/bookings');
      setBookings(result.bookings || []);
    } catch (err) {
      setError(userMessage(err, 'Could not load your appointments.'));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);
  async function cancel(booking) {
    if (!window.confirm(t("Cancel your {service} appointment at {business}?", {
      service: booking.service_name,
      business: booking.business_name
    }))) return;
    setBusyId(booking.id);
    setError('');
    setNotice('');
    try {
      const result = await api(`me/bookings/${booking.id}/cancel`, {}, 'POST');
      setNotice({
        text: result.late ? 'Appointment cancelled. This is inside the shop’s {hours}-hour cancellation window. No online payment was collected by this booking system.' : 'Appointment cancelled. The time is available to book again.',
        values: {
          hours: result.cancellation_hours
        }
      });
      await refresh();
    } catch (err) {
      setError(userMessage(err, 'Could not cancel this appointment.'));
    } finally {
      setBusyId('');
    }
  }
  const now = Date.now();
  return <section className="account-panel appointment-panel" aria-labelledby="appointment-title">
    <div className="family-heading"><div><span className="eyebrow"><T>YOUR BOOKINGS</T></span><h2 id="appointment-title"><T>Appointments</T></h2><p><T>Review your appointments here. Available changes depend on the shop’s policy and payment status.</T></p></div></div>
    {error && <div className="account-alert error" role="alert"><T text={error} /></div>}
    {notice && <div className="account-alert success" role="status"><T text={notice.text} values={notice.values} /></div>}
    {loading ? <p className="family-empty"><T>Loading appointments…</T></p> : bookings.length === 0 ? <p className="family-empty"><T>You have no appointments yet.</T></p> : <div className="appointment-list">
      {[...bookings].sort((a,b)=>{const time=x=>instant(x.starts_at).getTime();const upcoming=x=>x.booking_status==='confirmed'&&time(x)>now;return upcoming(a)!==upcoming(b)?(upcoming(a)?-1:1):upcoming(a)?time(a)-time(b):time(b)-time(a)}).map(booking => {
        const future = instant(booking.starts_at).getTime() > now;
        const canCancel = booking.booking_status === 'confirmed' && future && booking.payment_status === 'not_required';
        const status = booking.booking_status.replaceAll('_', ' ');
        return <article className="appointment-item" key={booking.id}>
          <div className="appointment-main"><div className="appointment-title-row"><b>{booking.service_name}</b><span className={`appointment-status ${booking.booking_status}`}><T text={status} /></span></div>
            <p>{booking.business_name} · {booking.location_name}{booking.city ? `, ${booking.city}` : ''}</p>
            <p>{appointmentDate(booking.starts_at, language, booking.timezone)}<T> · with </T>{booking.professional_name}</p>
            <p>{money(booking.price_cents, language)}<T> · Booking code </T><strong>{booking.public_code}</strong><T text={booking.family_profile_id ? ' · Family member' : ''} /></p>
          </div>
          <AppointmentActions booking={booking} onUpdated={refresh} />
          {canCancel && <button className="button button-outline appointment-cancel" disabled={busyId === booking.id} onClick={() => cancel(booking)}><T text={busyId === booking.id ? 'Cancelling…' : 'Cancel appointment'} /></button>}
          {booking.booking_status === 'confirmed' && future && booking.payment_status !== 'not_required' && <div className="booking-note"><p><T>This appointment has an online payment. Contact the shop for changes, cancellation or refund questions.</T></p><a className="button button-outline" href={`/shops/${booking.business_id}?location_id=${booking.location_id}#contact-shop`}><T>Contact the shop</T></a></div>}
        </article>;
      })}
    </div>}
  </section>;
}
