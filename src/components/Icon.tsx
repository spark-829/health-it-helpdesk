const PATHS: Record<string, string> = {
  home: "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10",
  ticket: "M3 7h18v4a2 2 0 000 4v4H3v-4a2 2 0 000-4zM9 7v12",
  visit: "M12 21s7-6.2 7-11.5A7 7 0 005 9.5C5 14.800 12 21 12 21zM12 12a2.500 2.500 0 100-5 2.500 2.500 0 000 5z",
  key: "M15 7a4 4 0 11-3.900 4.900L3 20v-3h3v-3h3l2.100-2.100A4 4 0 0115 7z",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  faq: "M9.500 9a2.500 2.500 0 115 0c0 1.700-2.500 2-2.500 4M12 17v.5M3 12a9 9 0 1018 0 9 9 0 00-18 0",
  report: "M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7",
  building: "M4 21V5l8-2v18M12 9h8v12M7 8h2M7 12h2M7 16h2M15 13h2M15 17h2M2 21h20",
  plus: "M12 5v14M5 12h14",
  menu: "M4 6h16M4 12h16M4 18h16",
};

export default function Icon({ name }: { name: keyof typeof PATHS | string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
      <path d={PATHS[name] ?? PATHS.home} />
    </svg>
  );
}
