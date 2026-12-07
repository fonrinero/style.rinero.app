'use strict';
function utcDate(value) {
  return value instanceof Date ? value : new Date(`${String(value).replace(' ', 'T').replace(/Z$/, '')}Z`);
}
function canReschedule(booking, now = Date.now()) {
  return booking.booking_status === 'confirmed' && booking.payment_status === 'not_required' &&
    utcDate(booking.starts_at).getTime() - now > Number(booking.cancellation_hours) * 3600000;
}
function canReview(booking, now = Date.now()) {
  return booking.booking_status === 'completed' && utcDate(booking.ends_at).getTime() <= now;
}
function calendarFile(booking, language, t) {
  const escape = value => String(value ?? '').replaceAll('\\', '\\\\').replace(/\r\n|\r|\n/g, '\\n').replaceAll(';', '\\;').replaceAll(',', '\\,');
  const stamp = value => utcDate(value).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Style by Rinero//Bookings//EN', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT', `UID:${booking.id}@style.rinero.app`, `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(booking.starts_at)}`, `DTEND:${stamp(booking.ends_at)}`,
    `SUMMARY:${escape(booking.service_name)} — ${escape(booking.business_name)}`,
    `LOCATION:${escape([booking.location_name, booking.address, booking.city].filter(Boolean).join(', '))}`,
    `DESCRIPTION:${escape(t(language, 'Booking code'))}: ${escape(booking.public_code)}`,
    `STATUS:${booking.booking_status === 'cancelled' ? 'CANCELLED' : 'CONFIRMED'}`,
    'BEGIN:VALARM', 'TRIGGER:-PT1H', 'ACTION:DISPLAY', `DESCRIPTION:${escape(t(language, 'Your appointment'))}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'];
  // Fold by UTF-8 octet count (RFC 5545), preserving multibyte characters.
  return lines.map(line => {
    const parts = []; let current = '';
    for (const char of line) {
      if (Buffer.byteLength(current + char) > 73) { parts.push(current); current = ' '; }
      current += char;
    }
    parts.push(current); return parts.join('\r\n');
  }).join('\r\n') + '\r\n';
}
module.exports = { utcDate, canReschedule, canReview, calendarFile };
