import type { ReactNode } from 'react';

const paths = {
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m16 16 4 4" />
    </>
  ),
  cart: (
    <>
      <path d="M2 4h3l3 11h10l3-8H6" />
      <circle cx="9" cy="20" r="1" />
      <circle cx="17" cy="20" r="1" />
    </>
  ),
  box: <path d="m3 7 9-4 9 4v10l-9 4-9-4zm0 0 9 4 9-4m-9 4v10m-4-16 9 4" />,
  palette: (
    <path d="M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1-3.7 1 1 0 0 1 .5-1.8H17A4 4 0 0 0 21 12c0-5-4-9-9-9ZM7 11h.01M10 7.5h.01M14 7.5h.01M17 11h.01" />
  ),
  layers: <path d="m2 9 10-5 10 5-10 5zm0 4 10 5 10-5M2 17l10 5 10-5" />,
  previous: <path d="m14 7-5 5 5 5" transform="translate(0.5)" />,
  next: <path d="m10 7 5 5-5 5" transform="translate(-0.5)" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  forward: <path d="M3 12h17m-6-6 6 6-6 6" />,
  trash: <path d="M4 7h16m-12 0 1-3h6l1 3m2 0-1 13H7L6 7m4 3v6m4-6v6" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  bag: (
    <>
      <rect x="5" y="8" width="14" height="12" rx="2" />
      <path d="M9 8V6a3 3 0 0 1 6 0v2" />
    </>
  ),
  truck: (
    <>
      <path d="M2 5h12v12H2zm12 5h4l4 4v3h-8" />
      <circle cx="6" cy="18" r="2" />
      <circle cx="18" cy="18" r="2" />
    </>
  ),
  pin: (
    <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0z" />
  ),
  email: <path d="M3 5h18v14H3zm0 2 9 7 9-7" />,
  contact: <path d="M4 4h16v12H9l-5 4zM8 9h8m-8 3h5" />,
  list: <path d="M8 5h12M8 12h12M8 19h12M4 5h.1M4 12h.1M4 19h.1" />,
  three: <path d="M3 5h4v14H3zm7 0h4v14h-4zm7 0h4v14h-4z" />,
  four: <path d="M2 5h3v14H2zm6 0h3v14H8zm6 0h3v14h-3zm6 0h2v14h-2z" />,
  filter: <path d="M3 6h18M6 12h12M9 18h6" />,
} satisfies Record<string, ReactNode>;

export function ShopIcon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}
