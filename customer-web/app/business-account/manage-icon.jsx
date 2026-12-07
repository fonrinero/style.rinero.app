const paths = {
  Overview: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  Profile: 'M4 21V5l8-3 8 3v16 M9 21v-6h6v6 M8 8h1 M15 8h1 M8 11h1 M15 11h1',
  Locations: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0z M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  Services: 'M4 4l16 16 M4 20l6-6 M14 10l6-6 M8 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M8 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  Team: 'M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M5 21v-3a7 7 0 0 1 14 0v3 M18 3a3 3 0 0 1 0 6 M20 13a5 5 0 0 1 3 5',
  Hours: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 6v6l4 2',
  Calendar: 'M3 5h18v16H3z M7 2v6 M17 2v6 M3 10h18 M7 14h3 M14 14h3',
  Customers: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M4 22v-3a8 8 0 0 1 16 0v3',
  Reports: 'M3 3v18h18 M7 17v-6 M12 17V7 M17 17V4',
  Payments: 'M2 5h20v14H2z M2 10h20 M6 15h4',
  Loyalty: 'M3 8h18v4H3z M5 12v9h14v-9 M12 8v13 M12 8H8a3 3 0 1 1 3-3l1 3 M12 8h4a3 3 0 1 0-3-3l-1 3',
  Workstations: 'M6 3h12v10H6z M3 10v7h18v-7 M6 17v5 M18 17v5',
  Listings: 'M5 3h14v18H5z M9 7h6 M9 11h6 M9 15h4',
  Children: 'M15 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M4 11l8 3 8-3 M12 14v4 M7 22l5-4 5 4',
  Activity: 'M2 12h5l3-9 4 18 3-9h5'
};
export default function ManageIcon({
  name
}) {
  return <svg className="manage-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name] || paths.Overview} /></svg>;
}
