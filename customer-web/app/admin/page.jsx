import AdminReview from './review';
export const metadata = {
  title: 'Business approvals'
};
export default function AdminPage() {
  return <main id="main-content" className="results-page wrap admin-page"><h1>Business applications</h1><p>Review business profiles before they appear publicly.</p><AdminReview /></main>;
}
