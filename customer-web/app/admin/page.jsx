import AdminReview from './review';
export const metadata = {
  title: 'Business approvals | Style by Rinero'
};
export default function AdminPage() {
  return <main className="results-page wrap admin-page"><h1>Business applications</h1><p>Review business profiles before they appear publicly.</p><AdminReview /></main>;
}
