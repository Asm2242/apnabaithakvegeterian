import PropTypes from "prop-types";

const paths = {
  external: "M6 18 18 6M7 6h11v11",
  down: "m6 9 6 6 6-6",
  clock:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2",
  home:"m3 10 9-7 9 7v10H15v-7H9v7H3Z",
  menu:"M4 3v6q0 3 3 3t3-3V3M7 3v18M20 3q-6 3-5 11h5M20 3v18",
  message: "M21 12a9 9 0 0 1-13.1 8L3 21l1.1-4.9A9 9 0 1 1 21 12ZM8 10h8m-8 4h5",
  wallet: "M20 8V6H5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h15V8H5M3 8V6a2 2 0 0 1 1.6-2l11-2v4M21 12h-5a2.5 2.5 0 0 0 0 5h5z",
  bell: "M18.5 9a6.5 6.5 0 0 0-13 0c0 5-2.5 6-2.5 8h18c0-2-2.5-3-2.5-8ZM10 20a2.2 2.2 0 0 0 4 0",
  search: "M20.5 20.5 16 16 M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0",
  user: "M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21v-1a7 6 0 0 1 7-5h2a7 6 0 0 1 7 5v1",
  orders: "M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21Z M9 8h6m-6 5h4",
  heart: "M12 21 3.7 12.6C-2 6.3 6.8-.1 12 6.3 17.2-.1 26 6.3 20.3 12.6Z",
  bag: "M5 7h14l1.5 14h-17L5 7Zm4 2V6a3 3 0 0 1 6 0v3",
  pin: "M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  phone: "M7 3H4a2 2 0 0 0-2 2A18 18 0 0 0 19 22a2 2 0 0 0 2-2v-3l-5-2-2 2a17 17 0 0 1-7-7l2-2Z",
  arrow: "M3 12h17m-6-6 6 6-6 6",
  left: "m15 5-7 7 7 7",
  right: "m9 5 7 7-7 7",
  leaf: "M4 19Q4 11 11 9Q17 8 20 3C24 18 13 23 6 18 M3 21 15 12",
  copy: "M9 9h11v12H9zM5 15H3V3h11v2",
  check: "m4 12 5 5L20 6",
  ticket: "M2 5h20v4a3 3 0 1 0 0 6v4H2v-4a3 3 0 1 0 0-6Zm12 0v2m0 4v2m0 4v2",
};
export default function Icon({ name, size = 20, filled = false }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}
Icon.propTypes = { name: PropTypes.oneOf(Object.keys(paths)).isRequired, size: PropTypes.number, filled: PropTypes.bool };
