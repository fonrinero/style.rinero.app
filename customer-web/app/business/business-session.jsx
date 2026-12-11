'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useFavourites } from '../ui/favourites';
import { T } from '../ui/language-provider';
export default function BusinessSession() {
  const {
      status,
      user
    } = useFavourites(),
    router = useRouter();
  const target = user?.role === 'admin' ? '/admin' : (['business_owner', 'staff'].includes(user?.role)||Boolean(user?.has_business_access)) ? '/business-account' : null;
  useEffect(() => {
    if (status === 'ready' && target) router.replace(target);
  }, [status, target, router]);
  if (status === 'loading') return <p role="status"><T>Checking your account…</T></p>;
  if (target) return <div className="business-cta"><Link className="button button-orange" href={target}><T>Open your workspace</T></Link></div>;
  return <div className="business-cta"><Link className="button button-orange" href="/business-account?mode=register"><T>List your business free</T></Link><Link className="button button-outline" href="/business-account"><T>Business sign in</T></Link></div>;
}
