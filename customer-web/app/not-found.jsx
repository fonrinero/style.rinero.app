import { T } from './ui/language-provider';

export default function NotFound() {
  return <main className="results-page wrap portal-shell"><h1><T>Page not found</T></h1><p><T>We couldn’t find this page. Please return to the home page.</T></p><a className="button portal-button" href="/"><T>Back to home</T></a></main>;
}
