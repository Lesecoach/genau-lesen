// Zwölf Tier-Illustrationen im gleichen Stil (rund, pastellfarbener Hintergrund, kein Gelb).
export const ANIMALS = [
  { id: "fuchs", name: "Fuchs" },
  { id: "igel", name: "Igel" },
  { id: "eule", name: "Eule" },
  { id: "baer", name: "Bär" },
  { id: "hase", name: "Hase" },
  { id: "frosch", name: "Frosch" },
  { id: "elefant", name: "Elefant" },
  { id: "schildkroete", name: "Schildkröte" },
  { id: "pinguin", name: "Pinguin" },
  { id: "loewe", name: "Löwe" },
  { id: "katze", name: "Katze" },
  { id: "maus", name: "Maus" },
];
export const animalName = (id) => (ANIMALS.find((a) => a.id === id) || {}).name || id;

const INK = "#2b3440";
const eyes = (lx, rx, y, r = 7) =>
  `<circle cx="${lx}" cy="${y}" r="${r}" fill="${INK}"/><circle cx="${rx}" cy="${y}" r="${r}" fill="${INK}"/>` +
  `<circle cx="${lx + r * 0.35}" cy="${y - r * 0.4}" r="${r * 0.35}" fill="#fff"/><circle cx="${rx + r * 0.35}" cy="${y - r * 0.4}" r="${r * 0.35}" fill="#fff"/>`;
const cheeks = (lx, rx, y) =>
  `<ellipse cx="${lx}" cy="${y}" rx="9" ry="6" fill="#f4a7b0" opacity=".7"/><ellipse cx="${rx}" cy="${y}" rx="9" ry="6" fill="#f4a7b0" opacity=".7"/>`;
const smile = (cx, y, w = 10) =>
  `<path d="M${cx - w} ${y} Q${cx - w / 2} ${y + 7} ${cx} ${y} Q${cx + w / 2} ${y + 7} ${cx + w} ${y}" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>`;

const BODIES = {
  fuchs: {
    bg: "#fde3d3",
    svg: `
      <path d="M48 92 L58 34 L92 70Z" fill="#e8813a"/><path d="M152 92 L142 34 L108 70Z" fill="#e8813a"/>
      <path d="M58 46 L64 72 L80 66Z" fill="#7a3e1d"/><path d="M142 46 L136 72 L120 66Z" fill="#7a3e1d"/>
      <path d="M40 98 Q100 40 160 98 Q154 148 100 170 Q46 148 40 98Z" fill="#e8813a"/>
      <path d="M44 110 Q74 118 100 168 Q58 152 44 110Z" fill="#fff6ee"/><path d="M156 110 Q126 118 100 168 Q142 152 156 110Z" fill="#fff6ee"/>
      ${eyes(78, 122, 106)}<ellipse cx="100" cy="160" rx="9" ry="7" fill="${INK}"/>${cheeks(66, 134, 128)}`,
  },
  igel: {
    bg: "#e9e0d6",
    svg: `
      <path d="M100 32 L112 52 L130 38 L134 60 L156 52 L152 74 L172 74 L160 94 L178 104 L158 114 L168 132 L146 132 L148 152 L52 152 L54 132 L32 132 L42 114 L22 104 L40 94 L28 74 L48 74 L44 52 L66 60 L70 38 L88 52Z" fill="#6b4630"/>
      <ellipse cx="100" cy="122" rx="50" ry="44" fill="#f1dcc3"/>
      <ellipse cx="72" cy="80" rx="10" ry="8" fill="#f1dcc3"/><ellipse cx="128" cy="80" rx="10" ry="8" fill="#f1dcc3"/>
      ${eyes(82, 118, 114)}<circle cx="100" cy="138" r="9" fill="${INK}"/>${cheeks(70, 130, 136)}${smile(100, 152, 8)}`,
  },
  eule: {
    bg: "#e4e9f6",
    svg: `
      <path d="M52 70 L58 36 L82 60Z" fill="#8a6342"/><path d="M148 70 L142 36 L118 60Z" fill="#8a6342"/>
      <ellipse cx="100" cy="112" rx="58" ry="62" fill="#a97c50"/>
      <ellipse cx="100" cy="140" rx="34" ry="30" fill="#e8d3b5"/>
      <circle cx="76" cy="96" r="22" fill="#fff"/><circle cx="124" cy="96" r="22" fill="#fff"/>
      ${eyes(76, 124, 96, 10)}<path d="M92 112 L108 112 L100 126Z" fill="#ef8f3c"/>
      <path d="M86 146 l6 6 l6 -6 M102 146 l6 6 l6 -6" fill="none" stroke="#c4a27c" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
  },
  baer: {
    bg: "#efe1d4",
    svg: `
      <circle cx="56" cy="62" r="20" fill="#8c5d3c"/><circle cx="144" cy="62" r="20" fill="#8c5d3c"/>
      <circle cx="56" cy="62" r="10" fill="#d8a982"/><circle cx="144" cy="62" r="10" fill="#d8a982"/>
      <circle cx="100" cy="108" r="60" fill="#9a6a45"/>
      <ellipse cx="100" cy="132" rx="28" ry="22" fill="#e3c19f"/>
      ${eyes(78, 122, 100)}<ellipse cx="100" cy="124" rx="10" ry="7" fill="${INK}"/>${smile(100, 138, 8)}${cheeks(62, 138, 122)}`,
  },
  hase: {
    bg: "#f7e3ea",
    svg: `
      <ellipse cx="76" cy="52" rx="15" ry="40" fill="#d9d4cf"/><ellipse cx="124" cy="52" rx="15" ry="40" fill="#d9d4cf"/>
      <ellipse cx="76" cy="54" rx="7" ry="30" fill="#f4b6c2"/><ellipse cx="124" cy="54" rx="7" ry="30" fill="#f4b6c2"/>
      <circle cx="100" cy="122" r="52" fill="#e9e5e1"/>
      ${eyes(80, 120, 114)}<path d="M94 132 L106 132 L100 139Z" fill="#e98a9e"/>
      <path d="M100 139 L100 146" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
      <rect x="94.5" y="146" width="5.5" height="8" rx="1.5" fill="#fff" stroke="${INK}" stroke-width="1.6"/><rect x="100" y="146" width="5.5" height="8" rx="1.5" fill="#fff" stroke="${INK}" stroke-width="1.6"/>${cheeks(68, 132, 134)}`,
  },
  frosch: {
    bg: "#dff1e1",
    svg: `
      <circle cx="68" cy="74" r="22" fill="#6cbf6a"/><circle cx="132" cy="74" r="22" fill="#6cbf6a"/>
      <circle cx="68" cy="74" r="14" fill="#fff"/><circle cx="132" cy="74" r="14" fill="#fff"/>
      <ellipse cx="100" cy="122" rx="66" ry="46" fill="#6cbf6a"/>
      ${eyes(68, 132, 74, 8)}
      <path d="M62 128 Q100 158 138 128" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
      <circle cx="92" cy="108" r="3" fill="#3f8a46"/><circle cx="108" cy="108" r="3" fill="#3f8a46"/>${cheeks(52, 148, 120)}`,
  },
  elefant: {
    bg: "#e1e8ef",
    svg: `
      <ellipse cx="46" cy="104" rx="32" ry="40" fill="#8794a3"/><ellipse cx="154" cy="104" rx="32" ry="40" fill="#8794a3"/>
      <ellipse cx="46" cy="104" rx="20" ry="28" fill="#c9a7b4"/><ellipse cx="154" cy="104" rx="20" ry="28" fill="#c9a7b4"/>
      <circle cx="100" cy="100" r="50" fill="#9aa5b1"/>
      <path d="M86 116 Q84 150 96 168 Q108 182 124 170 Q110 166 112 150 L114 116Z" fill="#9aa5b1"/>
      ${eyes(80, 120, 94)}${cheeks(70, 130, 116)}
      <path d="M94 130 q6 3 12 0 M95 144 q6 3 12 0" fill="none" stroke="#7d8896" stroke-width="2.5" stroke-linecap="round"/>`,
  },
  schildkroete: {
    bg: "#e3f0dc",
    svg: `
      <path d="M30 170 Q34 112 100 108 Q166 112 170 170Z" fill="#5e8c4a"/>
      <path d="M58 170 L70 136 L100 126 L130 136 L142 170 M70 136 L48 150 M130 136 L152 150 M100 126 L100 112" fill="none" stroke="#45703a" stroke-width="4" stroke-linejoin="round"/>
      <circle cx="100" cy="86" r="44" fill="#8cc073"/>
      ${eyes(84, 116, 80)}${smile(100, 100, 10)}${cheeks(72, 128, 96)}`,
  },
  pinguin: {
    bg: "#dfeaf5",
    svg: `
      <ellipse cx="100" cy="108" rx="60" ry="64" fill="#2f3e4e"/>
      <path d="M100 74 Q70 52 58 82 Q50 112 72 140 Q86 160 100 162 Q114 160 128 140 Q150 112 142 82 Q130 52 100 74Z" fill="#fff"/>
      ${eyes(82, 118, 100)}<path d="M88 116 L112 116 L100 132Z" fill="#f08a3c"/>${cheeks(70, 130, 122)}`,
  },
  loewe: {
    bg: "#f6e5d6",
    svg: `
      ${[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((a) => {
        const r = (a * Math.PI) / 180;
        return `<circle cx="${(100 + 56 * Math.cos(r)).toFixed(1)}" cy="${(108 + 56 * Math.sin(r)).toFixed(1)}" r="22" fill="#b8672f"/>`;
      }).join("")}
      <circle cx="100" cy="108" r="56" fill="#b8672f"/>
      <circle cx="66" cy="70" r="12" fill="#e0a35c"/><circle cx="134" cy="70" r="12" fill="#e0a35c"/>
      <circle cx="100" cy="112" r="44" fill="#e0a35c"/>
      <ellipse cx="100" cy="132" rx="22" ry="16" fill="#f5d6b0"/>
      ${eyes(84, 116, 104)}<path d="M93 124 L107 124 L100 132Z" fill="${INK}"/>${smile(100, 138, 7)}`,
  },
  katze: {
    bg: "#e7e4f1",
    svg: `
      <path d="M50 96 L56 40 L92 72Z" fill="#8c96a3"/><path d="M150 96 L144 40 L108 72Z" fill="#8c96a3"/>
      <path d="M58 56 L62 80 L80 72Z" fill="#f4b6c2"/><path d="M142 56 L138 80 L120 72Z" fill="#f4b6c2"/>
      <circle cx="100" cy="114" r="54" fill="#9ca6b2"/>
      <path d="M86 70 L90 84 M100 66 L100 82 M114 70 L110 84" stroke="#7d8794" stroke-width="4" stroke-linecap="round"/>
      ${eyes(80, 120, 108)}<path d="M94 126 L106 126 L100 133Z" fill="#e98a9e"/>${smile(100, 136, 7)}
      <path d="M52 126 L78 130 M52 140 L78 136 M148 126 L122 130 M148 140 L122 136" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>${cheeks(70, 130, 124)}`,
  },
  maus: {
    bg: "#efe6e3",
    svg: `
      <circle cx="56" cy="74" r="30" fill="#b7b2ad"/><circle cx="144" cy="74" r="30" fill="#b7b2ad"/>
      <circle cx="56" cy="74" r="18" fill="#f4b6c2"/><circle cx="144" cy="74" r="18" fill="#f4b6c2"/>
      <ellipse cx="100" cy="120" rx="46" ry="48" fill="#c4bfba"/>
      ${eyes(84, 116, 112)}<circle cx="100" cy="134" r="7" fill="#e98a9e"/>${smile(100, 144, 6)}
      <path d="M58 132 L84 136 M58 146 L84 142 M142 132 L116 136 M142 146 L116 142" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>${cheeks(74, 126, 130)}`,
  },
};

export function animalSVG(id, { label = true } = {}) {
  const b = BODIES[id];
  if (!b) return "";
  const aria = label ? `role="img" aria-label="${animalName(id)}"` : `aria-hidden="true"`;
  return `<svg viewBox="0 0 200 200" ${aria} xmlns="http://www.w3.org/2000/svg"><defs><clipPath id="gl-clip"><circle cx="100" cy="100" r="98"/></clipPath></defs><circle cx="100" cy="100" r="98" fill="${b.bg}"/><g clip-path="url(#gl-clip)">${b.svg}</g></svg>`;
}
