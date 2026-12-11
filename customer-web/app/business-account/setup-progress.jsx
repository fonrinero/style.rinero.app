'use client';
import {T} from '../ui/language-provider';
// Numbered setup wizard: each step opens the existing workspace tab; the last step submits for review.
const steps=[
 ['Location','Locations',c=>c.location,'Add your address and map pin.'],
 ['Services','Services',c=>c.services,'Add the services you offer, with duration and price.'],
 ['Team','Team',c=>c.team&&c.assignments,'Add who takes appointments and the services they do.'],
 ['Working hours','Hours',c=>c.schedule&&c.bookable,'Set the days and hours each person works.']
];
export default function SetupProgress({checklist,onOpen,status,review,reviewRequest,onSubmit,busy,tab}){
 const done=steps.map(([, ,check])=>Boolean(check(checklist)));
 const ready=done.every(Boolean);
 const submittedAt=reviewRequest?.submitted_at;
 const changes=review?.decision==='reject'&&(!submittedAt||review.at>submittedAt);
 const submitted=Boolean(submittedAt)&&!changes;
 const current=done.indexOf(false)===-1?steps.length:done.indexOf(false);
 const count=done.filter(Boolean).length+(submitted?1:0);
 if(status==='suspended')return <section className="setup-progress"><p className="account-alert error"><T>Your business is suspended. Contact the administrator.</T>{review?.reason?` ${review.reason}`:''}</p></section>;
 return <section className="setup-progress setup-wizard" aria-label="Business setup">
  <div className="setup-progress-heading"><div><span className="eyebrow"><T text={submitted?'WAITING FOR APPROVAL':'SET UP YOUR SHOP'}/></span><h3><T text={submitted?'Submitted for review':changes?'Changes requested':ready?'Ready to submit':'Step {n} of {total}'} values={{n:current+1,total:steps.length+1}}/></h3></div><span className="setup-count">{count}/{steps.length+1}</span></div>
  <div className="setup-bar" aria-hidden="true"><span className={`setup-bar-fill setup-bar-${count}`}/></div>
  {changes&&<p className="account-alert error"><T>Changes requested:</T> {review.reason} <T>Update your details, then submit again.</T></p>}
  {submitted&&<p className="account-alert"><T>We are checking your shop. We will email you as soon as it is approved. You can still edit your details meanwhile.</T></p>}
  <ol className="setup-steps">{steps.map(([label,target,,help],index)=><li key={label} className={`${done[index]?'setup-done':''}${tab===target?' setup-current':''}`}><button type="button" onClick={()=>onOpen(target)}><span className="setup-step-number" aria-hidden="true">{done[index]?'✓':index+1}</span><span><b><T text={label}/></b>{!done[index]&&<small><T text={help}/></small>}</span></button></li>)}
   <li className={submitted?'setup-done':''}><div className="setup-submit"><span className="setup-step-number" aria-hidden="true">{submitted?'✓':steps.length+1}</span><span><b><T>Submit for review</T></b><small><T text={submitted?'Submitted. Your shop stays private until it is approved.':ready?'Everything is ready. Send your shop to us for approval.':'Available when the steps above are done.'}/></small></span>{!submitted&&<button type="button" className="button button-orange" disabled={!ready||busy} onClick={onSubmit}><T text={busy?'Please wait…':changes?'Submit again':'Submit for review'}/></button>}</div></li>
  </ol>
  {!ready&&<button type="button" className="button button-orange setup-continue" onClick={()=>onOpen(steps[current][1])}><T text="Continue: {step}" values={{step:steps[current][0]}}/></button>}
 </section>;
}
