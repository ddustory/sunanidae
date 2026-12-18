// 인물 캐릭터(3등신). 발끝이 (0,0), 키는 약 62 단위. 디자인 기준: docs/design.md
const CHAR_DEFS = `
  <linearGradient id="skin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe6d0"/><stop offset="1" stop-color="#ffd0ac"/></linearGradient>
  <linearGradient id="hairBlack" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34343f"/><stop offset="1" stop-color="#15151d"/></linearGradient>
  <linearGradient id="hairGray" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2f0ec"/><stop offset="1" stop-color="#c9c6c1"/></linearGradient>
  <linearGradient id="hairBrown" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9a6844"/><stop offset="1" stop-color="#6b4229"/></linearGradient>
  <linearGradient id="shirtSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a6dcf5"/><stop offset="1" stop-color="#72bbe6"/></linearGradient>
  <linearGradient id="vestNavy" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34508a"/><stop offset="1" stop-color="#1f2f5c"/></linearGradient>
  <linearGradient id="shirtCream" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbf3df"/><stop offset="1" stop-color="#eadcb9"/></linearGradient>
  <linearGradient id="vestOchre" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d4b068"/><stop offset="1" stop-color="#a8833d"/></linearGradient>
  <linearGradient id="vestGreen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#76b862"/><stop offset="1" stop-color="#4a8a44"/></linearGradient>
  <linearGradient id="straw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6dd94"/><stop offset="1" stop-color="#d6b05a"/></linearGradient>
  <linearGradient id="basket" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b57a42"/><stop offset="1" stop-color="#7d4f28"/></linearGradient>
`;

function charHead(hairBack, hairFront) {
  return `
    ${hairBack}
    <circle cx="0" cy="-48" r="12" fill="url(#skin)"/>
    <ellipse cx="-7.5" cy="-44" rx="2.6" ry="1.7" fill="#ff9c9c" opacity=".5"/>
    <ellipse cx="7.5" cy="-44" rx="2.6" ry="1.7" fill="#ff9c9c" opacity=".5"/>
    <ellipse cx="-4.5" cy="-47.5" rx="1.5" ry="2.1" fill="#2b2326"/>
    <ellipse cx="4.5" cy="-47.5" rx="1.5" ry="2.1" fill="#2b2326"/>
    <path d="M-2.5,-42.5 Q0,-40.5 2.5,-42.5" fill="none" stroke="#b5654f" stroke-width="1.2" stroke-linecap="round"/>
    ${hairFront}`;
}

function charBody(shirt, pants, extraUnderArms = '') {
  return `
    <ellipse cx="0" cy="0" rx="16" ry="3.4" fill="#1c3a28" opacity=".2"/>
    <rect x="-7" y="-14" width="6" height="12" rx="2.5" fill="${pants}"/>
    <rect x="1" y="-14" width="6" height="12" rx="2.5" fill="${pants}"/>
    <ellipse cx="-4.5" cy="-1.5" rx="4.5" ry="2.2" fill="#3a2e2a"/>
    <ellipse cx="4.5" cy="-1.5" rx="4.5" ry="2.2" fill="#3a2e2a"/>
    <rect x="-14.5" y="-33" width="5" height="17" rx="2.5" fill="${shirt}"/>
    <rect x="9.5" y="-33" width="5" height="17" rx="2.5" fill="${shirt}"/>
    ${extraUnderArms}
    <circle cx="-12" cy="-15.5" r="2.6" fill="url(#skin)"/>
    <circle cx="12" cy="-15.5" r="2.6" fill="url(#skin)"/>
    <rect x="-10.5" y="-35" width="21" height="23" rx="7" fill="${shirt}"/>`;
}

const Characters = {
  han() {
    const hairFront = `<path d="M-12.6,-49 C-13.5,-65 13.5,-65 12.6,-49 C9,-55 4,-57 -2,-56.5 C-7,-56 -11,-53 -12.6,-49Z" fill="url(#hairBlack)"/>`;
    return `<g class="person person-han">
      ${charBody('url(#shirtSky)', '#3b4766')}
      <path d="M-10.5,-30 Q-10.5,-35 -4,-35 L-3,-12 L-8,-12 Q-10.5,-12 -10.5,-16Z" fill="url(#vestNavy)"/>
      <path d="M10.5,-30 Q10.5,-35 4,-35 L3,-12 L8,-12 Q10.5,-12 10.5,-16Z" fill="url(#vestNavy)"/>
      <path d="M-3.5,-35 L0,-30 L3.5,-35Z" fill="#fff"/>
      <rect x="4.2" y="-29" width="5" height="3" rx=".8" fill="#2f55b0"/>
      <rect x="5.1" y="-27.8" width="3.2" height=".7" fill="#cfe0ff"/>
      <g transform="rotate(-8 -19 -22)">
        <rect x="-26" y="-31" width="13" height="17" rx="1.5" fill="#f7efd6" stroke="#c9bb95" stroke-width=".6"/>
        <rect x="-26" y="-31" width="13" height="4" rx="1.5" fill="#4a78cc"/>
        <rect x="-23.5" y="-22" width="8" height=".8" fill="#b9ac8a"/>
        <rect x="-23.5" y="-19" width="8" height=".8" fill="#b9ac8a"/>
      </g>
      <circle cx="-14" cy="-20" r="2.6" fill="url(#skin)"/>
      ${charHead('', hairFront)}
    </g>`;
  },

  park() {
    const perm = [[-12.5, -50], [-13.5, -44], [-12.5, -38], [12.5, -50], [13.5, -44], [12.5, -38], [-9, -57], [0, -59], [9, -57]]
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="url(#hairGray)"/>`).join('');
    const fringe = [[-7, -50], [-2.5, -51.5], [2.5, -51.5], [7, -50]]
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.2" fill="url(#hairGray)"/>`).join('');
    const hat = `
      ${fringe}
      <ellipse cx="0" cy="-54" rx="25" ry="6" fill="url(#straw)"/>
      <path d="M-11,-54.5 C-11,-70 11,-70 11,-54.5Z" fill="url(#straw)"/>
      <rect x="-10.9" y="-58.5" width="21.8" height="3.6" fill="#ff9fb8"/>
      <path d="M-20,-53 L-23,-52 M20,-53 L23,-52" stroke="#d6b05a" stroke-width="1" opacity=".6"/>
      <path d="M-13,-51.5 Q-13,-38 -4,-35.5 M13,-51.5 Q13,-38 4,-35.5" fill="none" stroke="#ff8fb1" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M-5.5,-42 Q-3.5,-41 -4.5,-39.5 M5.5,-42 Q3.5,-41 4.5,-39.5" fill="none" stroke="#c9856f" stroke-width=".7" stroke-linecap="round"/>
      <path d="M-7,-51.6 Q-4.5,-53 -2.2,-51.8 M2.2,-51.8 Q4.5,-53 7,-51.6" fill="none" stroke="#b5b0aa" stroke-width="1" stroke-linecap="round"/>`;
    const sleeves = `
      <rect x="-14.5" y="-25" width="5" height="9" rx="2.5" fill="#86a9bd"/>
      <rect x="9.5" y="-25" width="5" height="9" rx="2.5" fill="#86a9bd"/>`;
    const flowers = [[-12.5, -30], [12.5, -30], [-12.5, -27], [12.5, -27], [-1.5, -29], [2, -22], [-2, -17], [1.5, -14]]
      .map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="1.2" fill="${i % 2 ? '#ff8fb1' : '#e8607f'}"/>`).join('');
    return `<g class="person person-park">
      ${charBody('url(#shirtCream)', '#6f6350', sleeves)}
      ${flowers}
      <path d="M-4.5,-35 Q0,-31 4.5,-35 L3,-33 Q0,-30 -3,-33Z" fill="#fff"/>
      <path d="M-10.5,-30 Q-10.5,-35 -5,-35 L-5.5,-12 L-8,-12 Q-10.5,-12 -10.5,-16Z" fill="url(#vestOchre)"/>
      <path d="M10.5,-30 Q10.5,-35 5,-35 L5.5,-12 L8,-12 Q10.5,-12 10.5,-16Z" fill="url(#vestOchre)"/>
      <rect x="-9.5" y="-24" width="4" height="5" rx="1" fill="#8f6d2c" opacity=".55"/>
      <rect x="5.5" y="-24" width="4" height="5" rx="1" fill="#8f6d2c" opacity=".55"/>
      <path d="M12,-21 C12,-40 29,-40 28,-21" fill="none" stroke="#7d4f28" stroke-width="1.6"/>
      <path d="M12,-21 L29,-21 L26,-8 L15,-8Z" fill="url(#basket)"/>
      <path d="M16,-18 L16,-10 M20.5,-18 L20.5,-10 M25,-18 L25,-10" stroke="#5e3a1b" stroke-width=".7" opacity=".6"/>
      <circle cx="16.5" cy="-23" r="4.2" fill="#f58b2a"/><circle cx="23" cy="-23.5" r="4.2" fill="#ee7a1e"/><circle cx="19.7" cy="-26.5" r="4.2" fill="#ff9a3c"/>
      <path d="M16.5,-26.5 l1.5,1.5 M23,-27 l-1.5,1.5 M19.7,-30 l1.4,1.4" stroke="#4f8a3a" stroke-width="1.2" stroke-linecap="round"/>
      <circle cx="12" cy="-20.5" r="2.6" fill="url(#skin)"/>
      ${charHead(perm, hat)}
    </g>`;
  },

  yun() {
    const ponytail = `<ellipse cx="13.5" cy="-50" rx="4" ry="8" transform="rotate(-25 13.5 -50)" fill="url(#hairBrown)"/>`;
    const hairFront = `
      <path d="M-12.6,-49 C-14,-66 14,-66 12.6,-49 C10,-54 5,-57.5 -1,-57 C-7,-56.5 -11,-53 -12.6,-49Z" fill="url(#hairBrown)"/>
      <circle cx="12.4" cy="-54" r="1.7" fill="#d9534f"/>`;
    const pockets = [[-9, -27], [4.5, -27], [-9, -19], [4.5, -19]]
      .map(([x, y]) => `<rect x="${x}" y="${y}" width="4.5" height="4.5" rx=".8" fill="#3f7a3a" stroke="#2f5f2d" stroke-width=".5"/>`).join('');
    return `<g class="person person-yun">
      ${charBody('url(#shirtCream)', '#8d8562')}
      <path d="M-10.5,-30 Q-10.5,-35 -4,-35 L-3,-12 L-8,-12 Q-10.5,-12 -10.5,-16Z" fill="url(#vestGreen)"/>
      <path d="M10.5,-30 Q10.5,-35 4,-35 L3,-12 L8,-12 Q10.5,-12 10.5,-16Z" fill="url(#vestGreen)"/>
      ${pockets}
      <path d="M-5.5,-35 L-4,-27.5 M5.5,-35 L4,-27.5" stroke="#3a3330" stroke-width="1"/>
      <rect x="-7.6" y="-28.5" width="5.6" height="6" rx="2" fill="#38383f"/>
      <rect x="2" y="-28.5" width="5.6" height="6" rx="2" fill="#38383f"/>
      <rect x="-2.4" y="-27" width="4.8" height="2.4" fill="#4b4b55"/>
      <g transform="rotate(10 -19 -21)">
        <rect x="-24" y="-28" width="10" height="13" rx="1.2" fill="#b25a3c"/>
        <rect x="-22.8" y="-26.8" width="7.6" height="10.6" rx=".8" fill="#fbf4e2"/>
        <path d="M-21,-23 h5 M-21,-20.5 h5 M-21,-18 h3.5" stroke="#b9ac8a" stroke-width=".6"/>
      </g>
      <circle cx="-13.5" cy="-18" r="2.6" fill="url(#skin)"/>
      ${charHead(ponytail, hairFront)}
    </g>`;
  },
};
