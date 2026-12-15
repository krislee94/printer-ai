const paths = {
  add: 'M12 5v14M5 12h14',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  back: 'M20 12H4m6-6-6 6 6 6',
  file: 'M14 2H5v20h14V7zM14 2v6h5M8 12h8M8 16h5',
  download: 'M12 3v13m-5-5 5 5 5-5M4 15v5h16v-5',
  upload: 'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',
  history: 'M3 12a9 9 0 1 0 2-6.2L3 8m0-5v5h5M12 7v5l3 2',
  box: 'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10M8 4.4l9 5',
  check: 'M4 12l5 5 11-11',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
  work: 'M4 7h16a1 1 0 0 1 1 1v12H3V8a1 1 0 0 1 1-1Zm4 0V4h8v3m-13 5q9 4 18 0m-9 1v3',
  print: 'M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zM17 11.5h1',
  user: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 7 0 1 1 16 0',
  send: 'M4 12h16m-7-7 7 7-7 7',
  chat: 'M20 4H4a1 1 0 0 0-1 1v12h5l4 4 4-4h5V5a1 1 0 0 0-1-1ZM7 9h10M7 13h6',
  edit: 'm14 5 5 5M4 20l5-1L21 7l-5-5L4 14z',
  refresh: 'M4 11a8 8 0 0 1 14-4l2 3m0-6v6h-6m6 3a8 8 0 0 1-14 4l-2-3m0 6v-6h6',
  expand: 'M9 3H3v6m12-6h6v6M9 21H3v-6m12 6h6v-6',
  down: 'm6 9 6 6 6-6',
  copy: 'M9 9h11v12H9zM15 9V3H3v12h6',
};
export default function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}
