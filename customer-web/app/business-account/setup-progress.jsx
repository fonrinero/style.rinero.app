'use client';
import {T} from '../ui/language-provider';
const steps=[
 ['location','Location','Locations','Add an active location with its address and map pin.'],
 ['services','Services','Services','Add at least one active service with its duration and price.'],
 ['team','Team','Team','Add an active professional who can take appointments.'],
 ['assignments','Assigned services','Team','Choose which services each professional provides.'],
 ['schedule','Working hours','Hours','Save working hours for at least one working day.'],
 ['bookable','Ready for bookings','Hours','Check that a professional has an assigned service and working hours at an active location.']
];
export default function SetupProgress({checklist,onOpen,status,reason,decision}){
 const completed=steps.filter(([key])=>checklist[key]).length;
 const next=steps.find(([key])=>!checklist[key]);
 return <section className="setup-progress" aria-label="Business setup progress"><div className="setup-progress-heading"><div><h3><T text={next?'Finish your business setup':'Setup complete'}/></h3><p><T>Completed</T> {completed}/{steps.length} · <T text={status==='active'?'Your business is approved.':status==='suspended'?'Your business is suspended. Contact the administrator.':decision==='reject'?'Changes requested. Update your details using the administrator’s note.':next?'Complete these steps before administrator review.':'Awaiting administrator review. Your business stays private until approval.'}/></p></div>{next&&<button type="button" className="button button-orange" onClick={()=>onOpen(next[2])}><T>Continue setup</T></button>}</div>{reason&&<p className="account-alert error"><T>Changes requested:</T> {reason}</p>}<ol>{steps.map(([key,label,tab,help])=><li key={key} className={checklist[key]?'setup-done':''}><span aria-hidden="true">{checklist[key]?'✓':'○'}</span><div><b><T text={label}/></b>{!checklist[key]&&<p><T text={help}/></p>}</div><button type="button" className="button button-outline" onClick={()=>onOpen(tab)}><T text={checklist[key]?'Edit':'Set up'}/><span className="sr-only"> <T text={label}/></span></button></li>)}</ol></section>;
}
