'use client';
import {useEffect,useState} from 'react';
import {customerApi} from './customer-api';
import {T} from './language-provider';
export default function VerificationStatus({email,target,children}){
 const[state,setState]=useState('checking'),[attempt,setAttempt]=useState(0);
 useEffect(()=>{let active=true;setState('checking');customerApi('auth/email/status',{email}).then(result=>{if(active)setState(result.can_register?'valid':'expired')}).catch(()=>{if(active)setState('error')});return()=>{active=false}},[email,attempt]);
 if(state==='valid')return children;
 return <section className="account-panel account-form">{state==='checking'?<p role="status"><T>Checking email verification…</T></p>:state==='error'?<><p role="alert"><T>We could not check your verification. Try again.</T></p><button className="button button-orange" onClick={()=>setAttempt(a=>a+1)}><T>Retry</T></button></>:<><h1><T>Verify your email to continue</T></h1><p><T>Your verification is missing or has expired. Request a new email to finish creating your account.</T></p><a className="button button-orange" href={`${target}?${new URLSearchParams({mode:'register',email})}`}><T>Request a new verification email</T></a></>}</section>;
}
