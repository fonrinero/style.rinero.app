import './portal.css';
import './design-system.css';
import { LanguageProvider } from './language-provider';

export const metadata = {
  title: 'Business portal | Style by Rinero',
  description: 'Manage your salon, team, services, appointments and payments.'
};

export default function RootLayout({ children }) {
  return <html lang="en" data-theme="dark"><body><LanguageProvider>{children}</LanguageProvider></body></html>;
}
