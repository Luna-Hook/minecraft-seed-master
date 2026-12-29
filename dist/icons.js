const paths = {
  folder: 'M2 7V5q0-1 1-1h6l2 2h9q2 0 2 2v10q0 2-2 2H4q-2 0-2-2Zm0 3h20',
  map: 'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2z M9 3v16m6-14v16',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
  bookmark: 'M6 4q0-1 1-1h10q1 0 1 1v17l-6-4-6 4z',
  help: 'M21 12a9 9 0 1 0-18 0 9 9 0 0 0 18 0ZM9.5 9a2.5 2.5 0 1 1 4 2l-1.5 1v1m0 3v.2',
  share:
    'M8 10l8-4M8 14l8 4M8 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm13-7a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm0 14a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  upload: 'M4 15v5h16v-5M12 15V3M7 8l5-5 5 5',
  check: 'M5 12l4 4 10-10',
  dice: 'M4 3h16q1 0 1 1v16q0 1-1 1H4q-1 0-1-1V4q0-1 1-1ZM8 8h.1m8 0h.1m-4 4h.1m-4 4h.1m8 0h.1',
  cross: 'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM12 1v5m0 12v5M1 12h5m12 0h5M12 12h.1',
  pin: 'M19 10q0 5-7 12Q5 15 5 10a7 7 0 1 1 14 0ZM14 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  area: 'M3 5h4v4H3zm14-3h4v4h-4zm-2 15h4v4h-4zM7 6l10-2m2 2-2 11m-2 2L5 9',
  ruler: 'M2 16 16 2l6 6L8 22ZM6 12l3 3m0-6 2 2m1-5 3 3',
  grid: 'M3 3h18v18H3zm6 0v18m6-18v18M3 9h18M3 15h18',
  expand: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  rotate: 'M4 9a8 8 0 1 1 1 9M4 3v6h6',
  home: 'M3 10 12 3l9 7v10h-6v-7H9v7H3z',
  layers: 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  x: 'M6 6l12 12M18 6 6 18',
};
const icon = (k) =>
  '<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  paths[k] +
  '"/></svg>';
const glyphs = {
  house: 'M2 9h2V7h2V5h2V3h4v2h2v2h2v2h2v2h-2v6H4v-6H2Z',
  compass: 'M8 2h4v2h4v4h2v4h-2v4h-4v2H8v-2H4v-4H2V8h2V4h4Z',
  portal: 'M4 2h12v16H4z',
  city: 'M2 18V6h2V4h2v4h2V2h4v6h2V4h2v2h2v12Z',
  trial: 'M2 4h16v14H2z',
  eye: 'M2 8h2V6h3V4h6v2h3v2h2v4h-2v2h-3v2H7v-2H4v-2H2z',
  tower: 'M3 3h14v6h-2v7h2v2H3v-2h2V9H3z',
  mansion: 'M2 18V5h4V3h8v2h4v13z',
  pyramid: 'M1 17v-3h2v-3h2V8h2V5h2V3h2v2h2v3h2v3h2v3h2v3Z',
  temple: 'M2 18V8h3V5h3V3h4v2h3v3h3v10z',
  hut: 'M2 7h2V5h2V3h8v2h2v2h2v2h-2v5h-1v4h-2v-4H7v4H5v-4H4V9H2z',
  igloo: 'M1 17v-6h2V8h2V6h2V4h6v2h2v2h2v3h2v6z',
  ship: 'M2 12h16v3h-2v2H5v-2H3zm6 0V2h2v2h4v2h2v4h-6v2z',
  ruin: 'M3 18V6h5v5h4V3h5v15Z',
  monument: 'M1 17V7h3v3h2V5h2V3h4v2h2v5h2V7h3v10Z',
  chest: 'M2 5h16v12H2Z',
  mine: 'M2 3h16v3h-2v12h-3V8H7v10H4V6H2z',
  slime: 'M2 2h16v16H2z',
};
const details = {
  house: 'M4 10h12v2H4zm4 3h4v4H8zm-2-6h8v1H6z',
  compass: 'M7 7h6v6H7z',
  portal: 'M7 5h6v10H7z',
  trial: 'M4 6h12v3H4zm2 5h2v3H6zm6 0h2v3h-2z',
  eye: 'M8 6h4v8H8z',
  tower: 'M5 5h10v3H5zm3 7h4v6H8z',
  mansion: 'M3 7h14v2H3zm1 4h2v3H4zm5 0h2v7H9zm5 0h2v3h-2z',
  ship: 'M4 13h12v2H4z',
  chest: 'M2 9h16v2H2zm7-1h2v5H9z',
  slime: 'M5 6h3v4H5zm7 0h3v4h-3zm-4 6h4v2H8z',
  mine: 'M6 4h8v1H6z',
  ruin: 'M4 8h3v2H4zm9-2h3v2h-3z',
};
function symbol(type) {
  const [, k, c] = type === -1 ? ['', 'slime', '#96eb6d'] : F[type].slice(1);
  const d = glyphs[k];
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" width="24" height="24" shape-rendering="crispEdges"><path d="' +
    d +
    '" stroke="#192029" stroke-width="2.4" fill="' +
    c +
    '"/><path d="' +
    d +
    '" fill="' +
    c +
    '"/><path d="' +
    (details[k] || 'M8 12h4v6H8zm0-5h4v2H8z') +
    '" fill="#3b3035"/><path d="' +
    (k === 'compass'
      ? 'M8 11h2V8h2V5h2v5h-2v2h-2v3H7v-3h1z'
      : k === 'portal'
        ? 'M8 7h3v2H8zm2 4h2v2h-2z'
        : 'M6 7h2v2H6z') +
    '" fill="#fffded"/></svg>'
  );
}
