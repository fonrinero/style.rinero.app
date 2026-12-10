import AccountAccess from './ui/account-access';

export const metadata = { title: 'Customer account' };

export default async function AccountPage({ searchParams }) {
  const params = await searchParams;
  const verifiedEmail = params?.verified === '1' && typeof params.email === 'string' ? params.email : '';
  return <main id="main-content" className="results-page wrap"><AccountAccess key={`${verifiedEmail}:${params?.existing || ''}:${params?.mode || ''}`} verifiedEmail={verifiedEmail} initialEmail={typeof params?.email==='string'?params.email:''} existingAccount={params?.existing === '1'} initialMode={params?.mode === 'register' ? 'register' : 'signin'} /></main>;
}
