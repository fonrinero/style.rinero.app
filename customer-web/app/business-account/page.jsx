import { T } from "../ui/language-provider";
import Link from 'next/link';
import BusinessAccess from './business-access';
export const metadata = {
  title: 'Business account | Style by Rinero'
};
export default async function BusinessAccountPage({
  searchParams
}) {
  const params = await searchParams;
  const verifiedEmail = params?.verified === '1' && typeof params.email === 'string' ? params.email : '';
  return <main className="results-page wrap"><Link className="back-link" href="/business"><T>← Business space</T></Link><BusinessAccess key={`${verifiedEmail}:${params?.existing || ''}:${params?.mode || ''}`} verifiedEmail={verifiedEmail} existingAccount={params?.existing === '1'} initialMode={params?.mode === 'register' ? 'register' : 'signin'} /></main>;
}
