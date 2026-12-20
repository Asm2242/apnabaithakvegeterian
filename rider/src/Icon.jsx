const paths = {
  arrow: "M4 12h16m-7-7 7 7-7 7",
  logout: "M10 4H4v16h6M9 12h12m-5-5 5 5-5 5",
  refresh: "M21 4v6h-6m-12 10v-6h6m12-4a9 9 0 0 0-17-2m-1 6a9 9 0 0 0 17 2",
  phone: "M7 3H4C1 3 4 12 8 16s13 7 13 4v-4l-5-2-2 3q-4-2-7-7l3-2-2-5z",
  map: "m2 5 7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17m6-14v17",
  navigate: "M3 10 21 3l-7 18-3-8z",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6",
  pin: "M20 10c0 5-8 12-8 12s-8-7-8-12a8 8 0 0 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  bag: "M4 8h16l1 13H3zM8 11V6a4 4 0 0 1 8 0v5",
  paid: "M3 5h18v14H3zm12 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0M6 12h.01M18 12h.01",
  done: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM8 12l3 3 5-6",
  eye: "M2 12Q12-2 22 12 12 26 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  hidden: "M3 3l18 18M6 7q-2 1-4 5 5 8 14 6M10 5q7-1 12 7l-3 4M10 10q-3 5 4 5",
  lock: "M5 10h14v11H5zm3 0V7a4 4 0 0 1 8 0v3m-4 4v3",
  mail: "M3 5h18v14H3zm0 0 9 8 9-8",
};

export default function Icon({ name }) {
  return <svg className="rider-icon" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden="true"><path d={paths[name]} /></svg>;
}
