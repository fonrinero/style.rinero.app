'use client';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {useEffect,useState,useRef} from 'react';
import Controls from './controls';
import {useFavourites} from './favourites';
import {useLocale} from './language-provider';
function NavIcon({name}){const shapes={search:<><circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/></>,calendar:<><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18"/></>,loyalty:<><path d="m12 3 3 6 6 1-4 5 1 6-6-3-6 3 1-6-4-5 6-1z"/></>,account:<><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/></>,more:<><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></>,home:<><path d="m3 11 9-8 9 8v10H3zM9 21v-7h6v7"/></>};return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">{shapes[name]||shapes.more}</svg>}
export default function SiteHeader(){
 const {t}=useLocale(),{status,user}=useFavourites(),path=usePathname();
 const menuButton=useRef(null);
 const[workspace,setWorkspace]=useState(null),[navLocation,setNavLocation]=useState({hash:'',tab:'',view:'',date:'',today:''});
 const[menu,setMenu]=useState(false);useEffect(()=>setMenu(false),[path]);
 useEffect(()=>{
  const sync=()=>{const params=new URLSearchParams(window.location.search);setNavLocation(v=>({...v,hash:window.location.hash,tab:params.get('tab')||'',view:params.get('view')||''}));};
  const workspaceChange=e=>setWorkspace(e.detail&&['owner','manager','staff'].includes(e.detail.role)?e.detail:null);
  const calendarChange=e=>setNavLocation(v=>({...v,view:e.detail.view,date:e.detail.date,today:e.detail.today}));
  const escape=e=>{if(e.key==='Escape'){setMenu(false);menuButton.current?.focus();}};
  sync();window.addEventListener('hashchange',sync);window.addEventListener('popstate',sync);window.addEventListener('rinero-workspace',workspaceChange);window.addEventListener('rinero-calendar-view',calendarChange);window.addEventListener('keydown',escape);
  return()=>{window.removeEventListener('hashchange',sync);window.removeEventListener('popstate',sync);window.removeEventListener('rinero-workspace',workspaceChange);window.removeEventListener('rinero-calendar-view',calendarChange);window.removeEventListener('keydown',escape);};
 },[path]);
 useEffect(()=>{
  let observer;
  const jump=()=>{
   let id;try{id=decodeURIComponent(window.location.hash.slice(1));}catch{return}
   if(!id)return;
   const target=document.getElementById(id);if(!target)return false;
   let parent=target;while(parent){if(parent.tagName==='DETAILS')parent.open=true;parent=parent.parentElement;}
   target.scrollIntoView({block:'start'});target.tabIndex=-1;target.focus({preventScroll:true});observer?.disconnect();return true;
  };
  const watch=()=>{observer?.disconnect();if(!jump()&&window.location.hash){observer=new MutationObserver(jump);observer.observe(document.body,{childList:true,subtree:true});}};
  watch();window.addEventListener('hashchange',watch);
  return()=>{observer?.disconnect();window.removeEventListener('hashchange',watch);};
 },[path]);
 const businessUser=['business_owner','staff'].includes(user?.role)||Boolean(user?.has_business_access),admin=user?.role==='admin';
 const accountPath=admin?'/admin':businessUser?'/business-account':'/account';
 const businessView=path==='/business-account'&&businessUser;
 const workspaceQuery=workspace?.businessId?`&business_id=${encodeURIComponent(workspace.businessId)}`:'';
 const canManage=['owner','manager'].includes(workspace?.role);
 const links=businessView?[
  [`/business-account?tab=calendar&view=day${workspaceQuery}`,'Today','home'],[`/business-account?tab=calendar${workspaceQuery}`,'Calendar','calendar'],...(canManage?[[`/business-account?tab=customers${workspaceQuery}`,'Customers','account']]:[]),[canManage?`/business-account?tab=overview${workspaceQuery}#business-more`:`/business-account?tab=loyalty${workspaceQuery}`,canManage?'More':'Loyalty',canManage?'more':'loyalty']
 ]:[['/search','Search','search'],['/account#appointments','Bookings','calendar'],['/account#loyalty','Loyalty','loyalty'],[accountPath,admin?'Admin':businessUser?'Business':'Account','account']];
 const activeTab=(workspace?.tab||navLocation.tab||'Calendar').toLowerCase();
 const activeLabel=businessView?(activeTab==='calendar'?(navLocation.view==='day'&&(!navLocation.date||navLocation.date===navLocation.today)?'Today':'Calendar'):activeTab==='customers'?'Customers':!canManage&&activeTab==='loyalty'?'Loyalty':'More'):path==='/account'?(navLocation.hash==='#appointments'?'Bookings':navLocation.hash==='#loyalty'?'Loyalty':'Account'):path==='/search'||path.startsWith('/shops/')?'Search':path===accountPath?(admin?'Admin':businessUser?'Business':'Account'):'';
 return <><a href="#main-content" className="skip-link">{t('Skip to content')}</a><header className={`topbar discovery-topbar${path==='/'?' discovery-topbar-home':''}${status==='ready'?' session-active':''}`}>
  <Link className="brand" href="/" aria-label={t('Style by Rinero home')}><img className="brand-icon" src="/rinero-mark.png" alt=""/><span className="brand-wordmark">STYLE<small>BY RINERO</small></span></Link>
  <nav aria-label={t('Main navigation')}><Link href="/search">{t('Discover')}</Link><Link href="/business">{t('For businesses')}</Link><Link href="/opportunities">{t('Jobs & chairs')}</Link></nav>
  <div className="top-actions"><Controls/>{status==='error'?<button type="button" className="header-signin account-switch" onClick={()=>window.dispatchEvent(new Event('rinero-session'))}>{t('Retry account')}</button>:<Link className="header-signin" title={t(status==='ready'?(admin?'Admin account':businessUser?'Business account':'My account'):'Sign in')} href={accountPath}>{t(status==='ready'?(admin?'Admin account':businessUser?'Business account':'My account'):'Sign in')}</Link>}<Link className="button button-orange small header-primary" href={status==='ready'?accountPath:'/account?mode=register'}>{t(status==='ready'?(admin?'Administration':businessUser?'Business workspace':'My bookings'):'Create account')}</Link><button type="button" ref={menuButton} className="mobile-menu-toggle" aria-label={t(menu?'Close menu':'Open menu')} aria-expanded={menu} aria-controls="mobile-site-menu" onClick={()=>setMenu(!menu)}>{menu?'×':'☰'}</button></div>
  {menu&&<nav id="mobile-site-menu" className="mobile-site-menu" aria-label={t('Menu')}>{[['/search','Find an appointment'],['/business','For businesses'],['/opportunities','Jobs & chairs'],[accountPath,status==='ready'?'My account':'Sign in'],['/account?mode=register','Create account']].filter(([,label])=>!(status==='ready'&&label==='Create account')).map(([href,label])=><Link key={href} href={href} onClick={()=>setMenu(false)}>{t(label)}</Link>)}</nav>}
 </header><nav className="mobile-task-nav" aria-label={t(businessView?'Business shortcuts':'Customer shortcuts')}>{links.map(([href,label,icon])=><a key={href} href={href} aria-current={label===activeLabel?'page':undefined}><NavIcon name={icon}/><span>{t(label)}</span></a>)}</nav></>;
}
