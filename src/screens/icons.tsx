/** Line icons, drawn here so nothing is fetched. */
import type {ReactNode} from 'react';
const I: Record<string, ReactNode> = {
  home: <path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z" />, search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></>, saved: <path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z" />,
  pipe: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="5" /></>, calc: <><rect x="5" y="3" width="14" height="18" rx="1.5" /><path d="M8 7h8M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16.5h.01M12 16.5h.01M15.5 16.5h.01" /></>,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M10.3 5.6L10.4 2.7L13.6 2.7L13.7 5.6L15.3 6.3L17.5 4.3L19.7 6.5L17.7 8.7L18.4 10.3L21.3 10.4L21.3 13.6L18.4 13.7L17.7 15.3L19.7 17.5L17.5 19.7L15.3 17.7L13.7 18.4L13.6 21.3L10.4 21.3L10.3 18.4L8.7 17.7L6.5 19.7L4.3 17.5L6.3 15.3L5.6 13.7L2.7 13.6L2.7 10.4L5.6 10.3L6.3 8.7L4.3 6.5L6.5 4.3L8.7 6.3z" /></>,
  gauge: <><path d="M4.5 17.5a9 9 0 1 1 15 0" /><path d="m12 13 4-4.5" /><circle cx="12" cy="13" r="1.3" /><path d="M8 20.5h8" /></>, cut: <><path d="M3 9.5h18v5H3z" /><path d="M3 19.5h18M3 17.5v4M21 17.5v4M12 4v3" /></>, offset: <path d="M3 18h5l8-12h5" />,
  systems: <><rect x="3" y="14" width="7" height="6" /><circle cx="17.5" cy="17" r="3.2" /><path d="M6.5 14V5h11v8.8M10 17h4.3M11 3.5v3M13.5 3.5v3" /></>, mechanical: <><path d="M3 6h7a5 5 0 0 1 5 5v10M3 12h5.5a.5.5 0 0 1 .5.5V21" /><path d="M3 4v10M7.5 21h9" /></>,
  equipment: <><rect x="3" y="7" width="12" height="10" rx="2" /><path d="M15 10h3v4h-3M18 12h3M6 17v3M12 17v3M6 7V4M12 7V4" /></>, troubleshooting: <><path d="M12 3.5 21.5 20h-19z" /><path d="M12 10v4.5M12 17.3h.01" /></>,
  electrical: <path d="M13 3 5.5 13.5H11L10 21l7.5-10.5H12z" />, makers: <><path d="M4 4.5h6.5a1.5 1.5 0 0 1 1.5 1.5v14a2 2 0 0 0-2-1.5H4zM20 4.5h-6.5A1.5 1.5 0 0 0 12 6v14a2 2 0 0 1 2-1.5h6z" /></>, drawings: <><path d="M4 20V5l15 15z" /><path d="M7.5 16.5v-4l4 4z" /></>,
  knowledge: <><path d="M9 18h6M10 21h4" /><path d="M8.5 15.2A6.5 6.5 0 1 1 15.5 15.200c-.4.300-.5.700-.5 1.300H9c0-.600-.1-1-.5-1.300z" /></>, assistant: <><path d="M4 5h16v11H11l-4.500 4v-4H4z" /><path d="M8.500 10.500h.01M12 10.500h.01M15.500 10.500h.01" /></>,
};
export const Icon = ({n}: {n: string}) => <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">{I[n]}</svg>;
