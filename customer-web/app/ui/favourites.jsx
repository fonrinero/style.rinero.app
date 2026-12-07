'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import { customerApi } from './customer-api';
import { T, useLocale } from './language-provider';

const Favourites = createContext({ shops: [], status: 'loading', toggle: async () => {}, error: '', pending: '' });
export function FavouritesProvider({ children }) {
  const [user, setUser] = useState(null);
  const [shops, setShops] = useState([]), [status, setStatus] = useState('loading'), [error, setError] = useState(''), [pending, setPending] = useState('');
  useEffect(() => {
    let active = true, generation = 0;
    const load = () => {
      const current=++generation; setStatus('loading'); setShops([]);
      return customerApi('auth/me').then(async session => {
        if (active && current===generation) {setUser(session.user);setStatus('ready');}
        try { const data=await customerApi('me/favourites'); if(active && current===generation)setShops(data.shops || []); }
        catch (e) { if(active && current===generation && session.user.role==='customer')setError('Saved shops are temporarily unavailable.'); }
      }).catch(error => { if (active && current===generation) {setUser(null);setStatus(error.status === 401 ? 'guest' : 'error');} });
    };
    load(); window.addEventListener('rinero-session', load);
    return () => { active = false; window.removeEventListener('rinero-session', load); };
  }, []);
  async function toggle(shop) {
    if (pending) return;
    setPending(shop.business_id); setError('');
    const saved = shops.some(item => item.business_id === shop.business_id);
    try {
      await customerApi(`me/favourites/${shop.business_id}`, {}, saved ? 'DELETE' : 'PUT');
      setShops(items => saved ? items.filter(item => item.business_id !== shop.business_id) : [...items, shop]);
    } catch (error) { setError(error.message); if (error.status === 401) setStatus('guest'); }
    finally { setPending(''); }
  }
  return <Favourites.Provider value={{ shops, status, toggle, error, pending, user }}>{children}</Favourites.Provider>;
}
export function useFavourites() { return useContext(Favourites); }
export function FavouriteButton({ shop }) {
  const { shops, status, toggle, pending } = useContext(Favourites), { t } = useLocale();
  const saved = shops.some(item => item.business_id === shop.business_id);
  if (status === 'guest') return <Link className="favourite-button" href={`/account?next=${encodeURIComponent(`/shops/${shop.business_id}?location_id=${shop.location_id || ''}`)}`} aria-label={t('Sign in to save this shop')}>♡</Link>;
  return <button className={`favourite-button${saved ? ' saved' : ''}`} type="button" aria-label={t(saved ? 'Remove from favourites' : 'Save to favourites')} aria-pressed={saved} disabled={status === 'loading' || Boolean(pending)} onClick={() => toggle(shop)}>{saved ? '♥' : '♡'}</button>;
}
export function SavedShops() {
  const { shops, status, error } = useContext(Favourites);
  return <section className="account-panel"><span className="eyebrow"><T>YOUR FAVOURITES</T></span><h2><T>Saved shops</T></h2>
    {error && <p role="alert"><T text={error} /></p>}
    {status === 'loading' ? <p><T>Loading…</T></p> : status === 'error' ? <p><T>Saved shops are temporarily unavailable.</T></p> : shops.length ? <div className="saved-shop-list">{shops.map(shop => <article key={shop.business_id}><Link href={`/shops/${shop.business_id}`}><b>{shop.name}</b><span><T text={shop.category} /></span></Link><FavouriteButton shop={shop} /></article>)}</div> : <p><T>Save shops with the heart button to find them here.</T></p>}
  </section>;
}
export function FavouriteNotice() {
  const { error } = useContext(Favourites);
  return error ? <p className="feature-toast" role="alert"><T text={error} /></p> : null;
}
