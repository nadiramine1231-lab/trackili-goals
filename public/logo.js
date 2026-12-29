// L'forme dyal logo Trackili (coordonnées mn tswira l asliya). Kaysta3mlouha SVG w l 3D.
export const THICK = [
  { p: [[546, 389], [1300, 389], [1413, 276]], z: 0.3 },
  { p: [[1313, 276], [1413, 276], [1413, 375]], z: 0.3 },
  { p: [[469, 469], [1462, 469]], z: 0 },
  { p: [[966, 469], [966, 1047]], z: 0 },
  { p: [[596, 549], [837, 549], [888, 600], [888, 979]], z: 0.22 },
  { p: [[1335, 549], [1097, 549], [1043, 603], [1043, 910]], z: 0.22 },
];
export const NODES = [
  [546, 389, 0.3], [469, 469, 0], [1462, 469, 0], [596, 549, 0.22],
  [1335, 549, 0.22], [888, 979, 0.22], [1043, 910, 0.22],
];
export const THIN = [
  [[708, 372], [756, 323], [861, 323]],
  [[1143, 372], [1093, 322], [1093, 259]],
  [[698, 565], [668, 598], [668, 676]],
  [[1180, 565], [1209, 598], [1209, 717]],
  [[872, 762], [789, 844], [789, 943]],
  [[872, 872], [828, 915], [828, 1043]],
  [[1060, 735], [1142, 817], [1142, 894], [1220, 894]],
  [[1060, 845], [1104, 888], [1104, 1015]],
];
export const TARGET = [966, 1140];

export function markSVG({ size = '100%', thin = true, mono = '', id = 'tkg' } = {}) {
  const paint = mono || `url(#${id})`;
  const line = (p, w, o = 1) => `<polyline points="${p.map((q) => q.join()).join(' ')}" fill="none" stroke="${paint}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" opacity="${o}"/>`;
  const [tx, ty] = TARGET;
  // stroke b gradient userSpaceOnUse bach les lignes droites ma ytmes7ouch
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="380 160 1172 1172" width="${size}" height="${size}" aria-hidden="true">
<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="470" y1="380" x2="1130" y2="1240"><stop offset="0" stop-color="#35D8FF"/><stop offset=".45" stop-color="#1D97FF"/><stop offset="1" stop-color="#1A5FFF"/></linearGradient></defs>
${thin ? THIN.map((p) => line(p, 13, 0.85) + `<circle cx="${p.at(-1)[0]}" cy="${p.at(-1)[1]}" r="20" fill="${paint}"/>`).join('') : ''}
${THICK.map((t) => line(t.p, 44)).join('')}
${NODES.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="39" fill="${paint}"/>${mono ? '' : `<circle cx="${x}" cy="${y}" r="15" fill="#fff"/>`}`).join('')}
<circle cx="${tx}" cy="${ty}" r="94" fill="none" stroke="${paint}" stroke-width="31"/><circle cx="${tx}" cy="${ty}" r="42" fill="${paint}"/>${mono ? '' : `<circle cx="${tx}" cy="${ty}" r="17" fill="#fff"/>`}
</svg>`;
}
