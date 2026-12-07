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
  if (status === 'loading') return <p role="status">Checking your account…</p>;
  return <Link className="button button-orange" href={target || '/business-account'}><T text={target ? 'Open your workspace' : 'Business sign in / register ↗'} /></Link>;
}
