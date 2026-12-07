'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Controls from './controls';
import { useFavourites } from './favourites';
import { useLocale } from './language-provider';
export default function SiteHeader(){
  const {t}=useLocale();const {status,user}=useFavourites();const businessUser=(['business_owner','staff'].includes(user?.role)||Boolean(user?.has_business_access));const admin=user?.role==='admin';const accountPath=admin?'/admin':businessUser?'/business-account':'/account';const home=usePathname()==='/';
  return <header className={`topbar discovery-topbar${home?' discovery-topbar-home':''}${status==='ready'?' session-active':''}`}><Link className="brand" href="/" aria-label={t('Style by Rinero home')}><img className="brand-icon" src="/rinero-mark.png" alt=""/><span className="brand-wordmark">STYLE<small>BY RINERO</small></span></Link><nav aria-label={t('Main navigation')}><Link href="/search">{t('Discover')}</Link><Link href="/business">{t('For businesses')}</Link><Link href="/opportunities">{t('Jobs & chairs')}</Link></nav><div className="top-actions"><Controls/>{user?.role==='customer'&&user?.has_business_access&&<Link href="/account">{t('My bookings')}</Link>}<Link className="header-signin" href={accountPath}>{t(status==='ready'?(admin?'Admin account':businessUser?'Business account':'My account'):'Sign in')}</Link><Link className="button button-orange small" href={status==='ready'?accountPath:'/account?mode=register'}>{t(status==='ready'?(admin?'Administration':businessUser?'Business workspace':'My bookings'):'Create account')}</Link></div></header>;
}
