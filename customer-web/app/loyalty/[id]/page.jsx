import ScanVisit from './scan';
export const metadata = {
  title: 'Validate your visit | Style by Rinero'
};
export default async function LoyaltyScanPage({
  params,
  searchParams
}) {
  const {
    id
  } = await params;
  const query = await searchParams;
  return <main className="results-page wrap"><h1>Collect a validated stamp.</h1><p>Scanning starts your request. Staff confirm your eligible visit before a stamp is added.</p><ScanVisit businessId={id} source={query?.source === 'nfc' ? 'nfc' : 'qr'} /></main>;
}
