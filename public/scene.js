// 마을 풍경 SVG. 디자인 기준: docs/design.md
// 햇빛은 왼쪽 위 해에서 오므로, 모든 면은 왼쪽(밝은 노란 연두) → 오른쪽(푸른 초록)으로 칠한다.
const hillGradient = (id, sun, shade) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0.35"><stop offset="0" stop-color="${sun}"/><stop offset="1" stop-color="${shade}"/></linearGradient>`;

const SCENE_DEFS = `
  <linearGradient id="gSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fd3f0"/><stop offset="1" stop-color="#dff3f6"/></linearGradient>
  <radialGradient id="gSunGlow"><stop offset="0" stop-color="#fffdf0"/><stop offset=".12" stop-color="#fff6b8" stop-opacity=".95"/><stop offset=".3" stop-color="#ffeb8a" stop-opacity=".5"/><stop offset=".6" stop-color="#ffe9a8" stop-opacity=".18"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient>
  <radialGradient id="gSunWash"><stop offset="0" stop-color="#fff3a0" stop-opacity=".32"/><stop offset="1" stop-color="#fff3a0" stop-opacity="0"/></radialGradient>
  <linearGradient id="gCloud" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#fff6f8"/><stop offset=".78" stop-color="#f9d2e2"/><stop offset="1" stop-color="#d9c9f0"/></linearGradient>
  ${hillGradient('gMtn1', '#e0efe6', '#b3d4e4')}
  ${hillGradient('gMtn2', '#b9dcc2', '#7db7c0')}
  ${hillGradient('gH3', '#b9c96f', '#5ea597')}
  ${hillGradient('gH4', '#c4d96f', '#5aa68a')}
  ${hillGradient('gH5', '#b2d462', '#4f9f7c')}
  ${hillGradient('gH6', '#e6f48e', '#8fd06c')}
  <linearGradient id="gClump" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4aa35c"/><stop offset="1" stop-color="#1f6a45"/></linearGradient>
  <linearGradient id="gTree" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5fb065"/><stop offset="1" stop-color="#2a7448"/></linearGradient>
  <linearGradient id="gTree2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8ccf70"/><stop offset="1" stop-color="#4a9f5a"/></linearGradient>
  <linearGradient id="gRoofR" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ea6247"/><stop offset="1" stop-color="#c8412f"/></linearGradient>
  <linearGradient id="gRoofO" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fba856"/><stop offset="1" stop-color="#e0782c"/></linearGradient>
  <linearGradient id="gWall" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#ebe5d6"/></linearGradient>
  <linearGradient id="gWood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d09a62"/><stop offset="1" stop-color="#9c6a3c"/></linearGradient>
  <linearGradient id="gRoofWood" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#c1814f"/><stop offset="1" stop-color="#8a5532"/></linearGradient>
  <linearGradient id="gRiver" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fd3ee"/><stop offset="1" stop-color="#5fb4dc"/></linearGradient>
  <linearGradient id="gRoad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3dfb0"/><stop offset="1" stop-color="#e4c88a"/></linearGradient>
  <linearGradient id="gPave" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f9ecc9"/><stop offset="1" stop-color="#e6cf98"/></linearGradient>
  <linearGradient id="gSoil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b98a5c"/><stop offset="1" stop-color="#99683c"/></linearGradient>
  <linearGradient id="gFlag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7cc3ee"/><stop offset="1" stop-color="#4f9fd8"/></linearGradient>
  <linearGradient id="gBladeL" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#6cbd4a"/><stop offset="1" stop-color="#d6ef6a"/></linearGradient>
  <linearGradient id="gBladeD" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#3f9a5a"/><stop offset="1" stop-color="#8fd05a"/></linearGradient>
  <pattern id="fieldA" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(-14)"><rect width="12" height="12" fill="#cfe070"/><rect width="12" height="5" fill="#8fc45a"/></pattern>
  <pattern id="fieldB" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(10)"><rect width="12" height="12" fill="#ecd67a"/><rect width="12" height="5" fill="#c9b24a"/></pattern>
  <pattern id="fieldC" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(-6)"><rect width="12" height="12" fill="#9fd36e"/><rect width="12" height="5" fill="#5fa860"/></pattern>
  <filter id="paper" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="4" result="n"/>
    <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.35  0 0 0 0 0.3  0 0 0 0 0.2  0 0 0 0.10 0"/>
  </filter>
  <filter id="labelShadow" x="-20%" y="-30%" width="140%" height="190%"><feDropShadow dx="0" dy="1.5" stdDeviation="1.6" flood-color="#3b3426" flood-opacity=".22"/></filter>
  <clipPath id="solarClip"><polygon points="1120,316 1190,288 1290,296 1340,328 1220,342"/></clipPath>
`;

function makeRandom(seed) {
  let s = seed;
  return () => (s = (s * 9301 + 49297) % 233280) / 233280;
}

function sceneCloud(x, y, s) {
  return `<g transform="translate(${x} ${y}) scale(${s})" fill="url(#gCloud)">
    <ellipse cx="0" cy="14" rx="90" ry="20" fill="#e2c8ee" opacity=".35"/>
    <ellipse cx="-48" cy="2" rx="36" ry="24"/><ellipse cx="-12" cy="-14" rx="42" ry="34"/>
    <ellipse cx="34" cy="-6" rx="40" ry="30"/><ellipse cx="64" cy="6" rx="28" ry="20"/>
    <ellipse cx="0" cy="8" rx="84" ry="20"/></g>`;
}

function sceneHouse(x, y, s, roof = 'gRoofR') {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <ellipse cx="6" cy="2" rx="66" ry="8" fill="#1c4a2a" opacity=".2"/>
    <rect x="30" y="-100" width="14" height="30" fill="#e8dfd0"/>
    <rect x="-50" y="-58" width="100" height="58" fill="url(#gWall)"/>
    <rect x="0" y="-58" width="50" height="58" fill="#6a7fa0" opacity=".1"/>
    <polygon points="-64,-56 0,-104 64,-56" fill="url(#${roof})"/>
    <polygon points="0,-104 64,-56 0,-56" fill="#5a1f2a" opacity=".22"/>
    <rect x="-52" y="-56" width="104" height="6" fill="#5a2a1a" opacity=".16"/>
    <rect x="-9" y="-30" width="18" height="30" rx="2" fill="#a8703a"/>
    <circle cx="5" cy="-14" r="1.4" fill="#f6dd94"/>
    <rect x="-40" y="-44" width="20" height="18" rx="2" fill="#bfe6f5" stroke="#d9a35d" stroke-width="2"/>
    <rect x="20" y="-44" width="20" height="18" rx="2" fill="#bfe6f5" stroke="#d9a35d" stroke-width="2"/>
    <path d="M-30,-44 v18 M-40,-35 h20 M30,-44 v18 M20,-35 h20" stroke="#d9a35d" stroke-width="1.4"/></g>`;
}

function sceneHouses(list) {
  return [...list]
    .sort((a, b) => a[1] - b[1])
    .map(([x, y, s, roof]) => sceneHouse(x, y, s, roof))
    .join('');
}

function sceneTree(x, y, s, grad = 'gTree') {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <ellipse cx="3" cy="2" rx="18" ry="4" fill="#1c4a2a" opacity=".2"/>
    <rect x="-3" y="-14" width="6" height="16" fill="#8a5a36"/>
    <path d="M0,-72 C20,-50 26,-30 22,-12 C10,-6 -10,-6 -22,-12 C-26,-30 -20,-50 0,-72Z" fill="url(#${grad})"/>
    <path d="M0,-72 C20,-50 26,-30 22,-12 C12,-8 6,-8 0,-8Z" fill="#0b3a28" opacity=".16"/></g>`;
}

function sceneClump(x, y, s) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <ellipse cx="4" cy="4" rx="44" ry="8" fill="#14452c" opacity=".25"/>
    <circle cx="-22" cy="-12" r="19" fill="url(#gClump)"/><circle cx="6" cy="-22" r="24" fill="url(#gClump)"/>
    <circle cx="30" cy="-10" r="18" fill="url(#gClump)"/><circle cx="-4" cy="-8" r="20" fill="url(#gClump)"/></g>`;
}

function sceneField(points, pat) {
  return `<polygon points="${points}" fill="url(#${pat})" stroke="#6f9a3e" stroke-opacity=".45" stroke-width="1.5" stroke-linejoin="round"/>`;
}

function sceneLabel(x, y, text) {
  const w = text.length * 21 + 34;
  return `<g class="label" transform="translate(${x} ${y})">
    <rect x="${-w / 2}" y="-21" width="${w}" height="40" rx="20" fill="#fff8e7" fill-opacity=".82" stroke="#b9a77c" stroke-width="1" filter="url(#labelShadow)"/>
    <text x="0" y="0" text-anchor="middle" dominant-baseline="middle" font-size="22" font-weight="700" fill="#3b3426">${text}</text></g>`;
}

function sceneForest() {
  const rnd = makeRandom(7);
  let out = '';
  const rows = [[1070, 1590, 424, 14], [1050, 1590, 446, 14], [10, 220, 436, 6], [10, 210, 456, 6]];
  for (const [x0, x1, y, n] of rows) {
    for (let i = 0; i < n; i++) {
      const x = x0 + ((x1 - x0) * (i + rnd() * 0.6)) / n;
      out += sceneTree(x, y + rnd() * 10, 0.5 + rnd() * 0.25, rnd() > 0.5 ? 'gTree' : 'gTree2');
    }
  }
  return out;
}

// 태양광 예정지 안쪽에 빽빽한 작은 나무들
function sceneSolarForest() {
  const rnd = makeRandom(21);
  let out = '';
  for (let y = 300; y <= 350; y += 8) {
    for (let x = 1112; x <= 1348; x += 13) {
      out += sceneTree(x + rnd() * 8, y + rnd() * 4, 0.24 + rnd() * 0.08, rnd() > 0.4 ? 'gTree' : 'gTree2');
    }
  }
  return out;
}

// 화면 아래를 감싸는 풀잎과 들꽃. 가운데는 낮게 두어 광장을 가리지 않는다.
function sceneGrass() {
  const rnd = makeRandom(5);
  let blades = '';
  for (let i = 0; i < 190; i++) {
    const x = rnd() * 1640 - 20;
    const edge = Math.min(1, Math.abs(x - 800) / 520);
    const h = 18 + rnd() * (22 + 90 * edge * edge);
    const lean = (rnd() - 0.5) * 34;
    const w = 5 + rnd() * 5;
    blades += `<path d="M${(x - w).toFixed(1)},905 Q${(x + lean * 0.3).toFixed(1)},${(905 - h * 0.6).toFixed(1)} ${(x + lean).toFixed(1)},${(905 - h).toFixed(1)} Q${(x + w + lean * 0.3).toFixed(1)},${(905 - h * 0.55).toFixed(1)} ${(x + w).toFixed(1)},905Z" fill="url(#${rnd() > 0.45 ? 'gBladeL' : 'gBladeD'})"/>`;
  }
  let flowers = '';
  for (let i = 0; i < 46; i++) {
    const x = rnd() * 1600;
    const edge = Math.min(1, Math.abs(x - 800) / 520);
    const y = 870 - rnd() * (14 + 70 * edge);
    const c = rnd() > 0.5 ? '#ffd23f' : '#ffffff';
    flowers += `<g><rect x="${(x - 0.8).toFixed(1)}" y="${y.toFixed(1)}" width="1.6" height="${(905 - y).toFixed(1)}" fill="#4a9f3a" opacity=".7"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(2.6 + rnd() * 1.6).toFixed(1)}" fill="${c}"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1" fill="${c === '#ffffff' ? '#ffd23f' : '#f08a1c'}"/></g>`;
  }
  return `<g pointer-events="none">${blades}${flowers}</g>`;
}

const PLACE_DATA = [
  { id: 'plaza', name: '마을 광장', route: null },
  { id: 'office', name: '군청 출장소', route: 'route-office' },
  { id: 'park', name: '박OO 씨네 집', route: 'route-park' },
  { id: 'hut', name: '숲 연구 오두막', route: 'route-hut' },
];

function buildVillageSvg() {
  const place = (id, name, box, inner) => `
    <g class="place" id="place-${id}" role="button" tabindex="0" aria-label="${name}">
      <rect class="focus-ring" x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}" rx="18"/>
      <rect class="hit" x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}" rx="18"/>
      <g class="lift">${inner}</g></g>`;

  const office = `
    <ellipse cx="6" cy="2" rx="82" ry="9" fill="#1c4a2a" opacity=".2"/>
    <rect x="-62" y="-52" width="124" height="52" fill="url(#gWall)"/>
    <rect x="0" y="-52" width="62" height="52" fill="#6a7fa0" opacity=".1"/>
    <polygon points="-74,-50 -50,-82 50,-82 74,-50" fill="url(#gRoofR)"/>
    <polygon points="0,-82 50,-82 74,-50 0,-50" fill="#5a1f2a" opacity=".2"/>
    <rect x="-70" y="-52" width="140" height="5" fill="#a63524" opacity=".5"/>
    <rect x="-10" y="-34" width="20" height="34" rx="2" fill="#4a78b8"/>
    <rect x="-52" y="-42" width="24" height="18" rx="2" fill="#bfe6f5" stroke="#d9a35d" stroke-width="2"/>
    <rect x="28" y="-42" width="24" height="18" rx="2" fill="#bfe6f5" stroke="#d9a35d" stroke-width="2"/>
    <rect x="-16" y="-48" width="32" height="10" rx="2" fill="#2f4f8c"/>
    <rect x="-9" y="-45" width="18" height="2.4" fill="#dbe7ff"/>
    <rect x="46" y="-132" width="3.5" height="60" fill="#8b6b4a"/>
    <path d="M49.5,-132 L84,-124 L49.5,-114Z" fill="url(#gFlag)"/>
    <circle cx="63" cy="-123.5" r="3.6" fill="#fff"/>`;

  const hut = `
    <ellipse cx="4" cy="2" rx="60" ry="8" fill="#1c4a2a" opacity=".22"/>
    <rect x="30" y="-92" width="12" height="26" fill="#8a5532"/>
    <rect x="-46" y="-50" width="92" height="50" fill="url(#gWood)"/>
    <path d="M-46,-38 H46 M-46,-26 H46 M-46,-14 H46" stroke="#7a4f2c" stroke-width="1.6" opacity=".55"/>
    <polygon points="-58,-48 0,-98 58,-48" fill="url(#gRoofWood)"/>
    <polygon points="0,-98 58,-48 0,-48" fill="#2a1408" opacity=".2"/>
    <rect x="-9" y="-30" width="18" height="30" rx="9" fill="#6e4426"/>
    <circle cx="-30" cy="-30" r="8" fill="#bfe6f5" stroke="#6e4426" stroke-width="2.4"/>
    <circle cx="30" cy="-30" r="8" fill="#bfe6f5" stroke="#6e4426" stroke-width="2.4"/>
    <path d="M-52,0 q-2,-10 6,-12 M52,0 q2,-10 -6,-12" stroke="#4a9f5a" stroke-width="3" fill="none"/>`;

  const persimmon = `
    <g transform="translate(520 472) scale(1.1)">
      <ellipse cx="4" cy="2" rx="30" ry="6" fill="#1c4a2a" opacity=".22"/>
      <rect x="-4" y="-34" width="8" height="36" fill="#8a5a36"/>
      <circle cx="-16" cy="-52" r="24" fill="url(#gTree2)"/><circle cx="14" cy="-54" r="26" fill="url(#gTree)"/><circle cx="0" cy="-70" r="22" fill="url(#gTree2)"/>
      ${[[-22, -50], [-6, -42], [12, -60], [24, -46], [2, -68], [-14, -66]].map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="5.2" fill="#f58b2a" stroke="#d9701a" stroke-width=".8"/>`).join('')}
    </g>`;

  const plazaInner = `
    <ellipse cx="6" cy="6" rx="210" ry="58" fill="#1c4a2a" opacity=".16"/>
    <ellipse cx="0" cy="0" rx="200" ry="52" fill="url(#gPave)" stroke="#d6b97c" stroke-width="3"/>
    <ellipse cx="0" cy="0" rx="140" ry="34" fill="none" stroke="#d6b97c" stroke-width="2" stroke-dasharray="4 10"/>
    <g transform="translate(150 -6)"><rect x="-2" y="-62" width="4" height="62" fill="#8b6b4a"/><circle cx="0" cy="-66" r="9" fill="#fff3a8" stroke="#d9a35d" stroke-width="2"/></g>
    ${[[-150, 8, '#ff9eb8'], [-130, 16, '#ffd23f'], [-170, 18, '#fff'], [118, 26, '#ff9eb8'], [-110, 24, '#fff']].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="5" fill="${c}"/><rect x="${x - .8}" y="${y + 4}" width="1.6" height="7" fill="#4a9f5a"/>`).join('')}`;

  const boardInner = `
    <ellipse cx="4" cy="2" rx="52" ry="7" fill="#1c4a2a" opacity=".22"/>
    <rect x="-34" y="-50" width="6" height="52" fill="#8b6b4a"/><rect x="28" y="-50" width="6" height="52" fill="#8b6b4a"/>
    <rect x="-44" y="-96" width="88" height="56" rx="6" fill="url(#gWood)" stroke="#7a4f2c" stroke-width="2"/>
    <rect x="-36" y="-88" width="32" height="40" rx="2" fill="#fff"/><rect x="-1" y="-88" width="30" height="22" rx="2" fill="#ffe3ec"/><rect x="2" y="-62" width="28" height="14" rx="2" fill="#fff6c2"/>
    <path d="M-31,-79 h22 M-31,-72 h22 M-31,-65 h22 M-31,-58 h14 M4,-80 h20 M4,-74 h14 M6,-57 h18" stroke="#b9ac8a" stroke-width="2"/>`;

  const ridge = (d) => `<path d="${d}" fill="none" stroke="#fffbc4" stroke-opacity=".4" stroke-width="3" stroke-linecap="round"/>`;
  const L3 = 'M0,372 C150,340 300,345 430,365 C560,385 680,350 820,365 C960,380 1100,340 1250,350 C1400,360 1500,345 1600,355';
  const L4 = 'M0,430 C200,395 420,405 640,432 C860,462 1100,402 1320,422 C1450,432 1540,418 1600,422';
  const L5 = 'M0,505 C220,455 480,475 700,505 C950,540 1250,475 1600,505';
  const L6 = 'M0,650 C260,600 560,630 800,660 C1050,690 1350,610 1600,650';

  return `
  <svg id="village" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" role="group" aria-label="가람군 마을 지도">
    <defs>${SCENE_DEFS}${CHAR_DEFS}
      <path id="route-office" d="M800,766 C800,730 794,718 800,690 C800,660 792,640 794,622"/>
      <path id="route-park" d="M800,766 C800,730 794,718 800,690 C720,670 600,690 520,640 C460,600 470,560 440,520 C430,500 400,492 340,482"/>
      <path id="route-hut" d="M800,766 C800,730 794,718 800,690 C900,680 1050,690 1120,640 C1190,600 1180,560 1222,540 C1250,522 1270,506 1272,494"/>
    </defs>

    <rect width="1600" height="900" fill="url(#gSky)"/>
    <circle cx="130" cy="90" r="340" fill="url(#gSunGlow)"/>
    ${sceneCloud(470, 78, 1.5)}${sceneCloud(960, 50, 1.3)}${sceneCloud(1380, 92, 1.7)}${sceneCloud(700, 138, 0.9)}

    <path d="M0,250 C100,215 180,190 280,215 C380,240 470,205 580,200 C700,195 760,235 880,225 C1000,215 1080,175 1200,185 C1320,195 1420,170 1600,215 V460 H0Z" fill="url(#gMtn1)"/>
    <path d="M0,300 C140,255 250,250 360,285 C470,320 560,270 700,270 C840,270 900,310 1020,290 C1130,270 1180,235 1290,240 C1400,245 1500,265 1600,290 V480 H0Z" fill="url(#gMtn2)"/>
    ${ridge('M0,300 C140,255 250,250 360,285 C470,320 560,270 700,270 C840,270 900,310 1020,290 C1130,270 1180,235 1290,240 C1400,245 1500,265 1600,290')}

    <g id="solar" aria-label="태양광 예정지(누를 수 없음)">
      <polygon points="1120,316 1190,288 1290,296 1340,328 1220,342" fill="#2f7a4a" fill-opacity=".55"/>
      <g clip-path="url(#solarClip)">${sceneSolarForest()}</g>
      <polygon points="1120,316 1190,288 1290,296 1340,328 1220,342" fill="none" stroke="#f0a91a" stroke-width="2.5" stroke-dasharray="9 7" stroke-linejoin="round"/>
      ${sceneLabel(1430, 312, '태양광 예정지')}
    </g>

    <path d="${L3} V540 H0Z" fill="url(#gH3)"/>${ridge(L3)}
    ${sceneClump(150, 392, 0.8)}${sceneClump(470, 384, 0.65)}${sceneClump(760, 384, 0.8)}${sceneClump(1120, 366, 0.7)}${sceneClump(1500, 372, 0.8)}

    <path d="${L4} V570 H0Z" fill="url(#gH4)"/>${ridge(L4)}
    ${sceneField('830,458 930,454 955,488 815,492', 'fieldA')}
    ${sceneField('610,470 700,466 716,494 596,498', 'fieldB')}
    ${sceneClump(60, 462, 1)}${sceneClump(740, 452, 1.1)}${sceneClump(1000, 444, 0.9)}${sceneClump(560, 450, 0.8)}
    ${sceneForest()}

    <path d="${L5} V650 H0Z" fill="url(#gH5)"/>${ridge(L5)}

    <path d="M-20,548 C220,500 380,590 640,545 C860,505 1000,565 1180,530 C1340,500 1500,545 1640,525" fill="none" stroke="#c9eef9" stroke-width="58" stroke-linecap="round" opacity=".7"/>
    <path d="M-20,548 C220,500 380,590 640,545 C860,505 1000,565 1180,530 C1340,500 1500,545 1640,525" fill="none" stroke="url(#gRiver)" stroke-width="44" stroke-linecap="round"/>
    <path d="M60,540 q40,-10 80,0 M560,552 q40,-10 80,0 M900,538 q40,-10 80,0 M1400,525 q40,-10 80,0" fill="none" stroke="#fff" stroke-width="3" opacity=".6" stroke-linecap="round"/>

    <path d="${L6} V900 H0Z" fill="url(#gH6)"/>${ridge(L6)}
    ${sceneField('520,628 660,622 676,652 506,658', 'fieldC')}
    ${sceneField('950,626 1050,618 1062,644 945,650', 'fieldB')}
    <rect width="1600" height="900" fill="url(#gSunWash)" opacity=".0"/>
    <circle cx="130" cy="90" r="900" fill="url(#gSunWash)" pointer-events="none"/>

    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <g stroke="#d4b574" stroke-width="32"><use href="#route-office"/><use href="#route-park"/><use href="#route-hut"/></g>
      <g stroke="url(#gRoad)" stroke-width="25"><use href="#route-office"/><use href="#route-park"/><use href="#route-hut"/></g>
    </g>
    <g id="bridge-l" transform="translate(452 540) rotate(8)"><rect x="-22" y="-38" width="44" height="76" rx="4" fill="url(#gWood)" stroke="#7a4f2c" stroke-width="2.5"/><path d="M-22,-28 h44 M-22,-14 h44 M-22,0 h44 M-22,14 h44 M-22,28 h44" stroke="#7a4f2c" stroke-width="1.6" opacity=".5"/></g>
    <g id="bridge-r" transform="translate(1214 538) rotate(-14)"><rect x="-22" y="-38" width="44" height="76" rx="4" fill="url(#gWood)" stroke="#7a4f2c" stroke-width="2.5"/><path d="M-22,-28 h44 M-22,-14 h44 M-22,0 h44 M-22,14 h44 M-22,28 h44" stroke="#7a4f2c" stroke-width="1.6" opacity=".5"/></g>

    <g transform="translate(160 436)">${sceneField('-10,0 100,0 116,26 -30,26', 'fieldC')}</g>
    ${sceneClump(40, 712, 1.2)}${sceneClump(1560, 700, 1.2)}${sceneClump(580, 716, 0.9)}${sceneClump(1030, 718, 0.9)}

    ${place('park', '박OO 씨네 집', [230, 310, 350, 215], `
      <g transform="translate(330 470)">${sceneHouse(0, 0, 1, 'gRoofO')}</g>${persimmon}
      <g transform="translate(405 502) scale(2.1)">${Characters.park()}</g>
      ${sceneLabel(330, 335, '박OO 씨네 집')}`)}

    ${place('hut', '숲 연구 오두막', [1190, 340, 230, 180], `
      <g transform="translate(1272 480) scale(0.7)">${hut}</g>
      <g transform="translate(1340 506) scale(1.9)">${Characters.yun()}</g>
      ${sceneLabel(1272, 362, '숲 연구 오두막')}`)}

    ${place('office', '군청 출장소', [690, 430, 250, 220], `
      <g transform="translate(800 612)">${office}</g>
      <g transform="translate(905 642) scale(2.1)">${Characters.han()}</g>
      ${sceneLabel(800, 452, '군청 출장소')}`)}

    ${place('plaza', '마을 광장', [590, 712, 420, 120], `
      <g transform="translate(800 772)">${plazaInner}</g>
      ${sceneLabel(800, 818, '마을 광장')}`)}

    <g class="place" id="place-board" role="button" tabindex="0" aria-label="게시판">
      <rect class="focus-ring" x="636" y="673" width="108" height="112" rx="14"/>
      <rect class="hit" x="636" y="673" width="108" height="112" rx="14"/>
      <g class="lift"><g transform="translate(690 775)">${boardInner}</g>${sceneLabel(690, 658, '게시판')}</g>
    </g>

    ${sceneGrass()}

    <g id="marker" aria-hidden="true">
      <ellipse class="pulse" cx="0" cy="0" rx="14" ry="5" fill="#ff7aa2" opacity=".35"/>
      <path d="M0,0 L-7,-16 L7,-16Z" fill="#ff7aa2"/>
      <g class="bob">
        <circle cx="0" cy="-32" r="17" fill="#fff" stroke="#ff7aa2" stroke-width="3"/>
        <path d="M-8,-23 C-6,-36 4,-44 11,-43 C12,-35 6,-26 -2,-24Z" fill="#ff9eb8" stroke="#d9527c" stroke-width="1.4" stroke-linejoin="round"/>
        <path d="M-9,-22 L3,-35" stroke="#d9527c" stroke-width="1.4" stroke-linecap="round"/>
      </g>
    </g>

    <rect width="1600" height="900" filter="url(#paper)" pointer-events="none"/>
  </svg>`;
}
