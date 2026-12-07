'use client';
import { useEffect, useState } from 'react';
import { customerApi } from './customer-api';
import { T, useLocale } from './language-provider';
export default function ReminderPreferences() {
  const { language } = useLocale();
  const [enabled,setEnabled]=useState(false),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState(false);
  useEffect(()=>{let active=true;customerApi('me/preferences').then(data=>{if(active)setEnabled(data.email_reminders)}).catch(error=>{if(active)setError(error.message)}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[]);
  async function save(event){event.preventDefault();setBusy(true);setError('');setSaved(false);try{await customerApi('me/preferences',{email_reminders:enabled,language},'PUT');setSaved(true)}catch(error){setError(error.message)}finally{setBusy(false)}}
  return <section className="account-panel"><span className="eyebrow"><T>STAY IN THE LOOP</T></span><h2><T>Appointment reminders</T></h2><form onSubmit={save} className="reminder-form"><label><input type="checkbox" checked={enabled} disabled={loading||busy} onChange={event=>{setEnabled(event.target.checked);setSaved(false)}} /><span><T>Email me before appointments</T></span></label><p><T>A reminder is scheduled for 24 hours before your visit. You can turn it off here at any time.</T></p><button className="button button-outline" disabled={loading||busy}><T text={busy?'Saving…':'Save preferences'} /></button>{saved&&<p role="status"><T>Preferences saved.</T></p>}{error&&<p role="alert"><T text={error} /></p>}</form></section>;
}
