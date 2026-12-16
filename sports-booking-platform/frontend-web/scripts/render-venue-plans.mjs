import { mkdirSync, writeFileSync } from 'node:fs';
import { venues, layout } from '../src/api/venues.js';

const output = new URL('../public/images/plans/', import.meta.url);
mkdirSync(output, { recursive: true });

const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
function playArea({ x, y, w, h, name }, sport) {
  const table = sport === 'TABLE_TENNIS';
  const pickle = sport === 'PICKLEBALL';
  const paint = table ? '#a96548' : pickle ? '#216b62' : '#157563';
  const inner = table ? '#174899' : pickle ? '#3268ac' : '#24957a';
  const wide = w > 245;
  const a = wide ? h : w, b = wide ? w : h;
  const width = table ? 83 : Math.min(a - 36, b * .54);
  const length = table ? 152 : b - 32;
  const left = -width/2, top = -length/2;
  const marks = table ? `<path d="M0 ${top}V${-top}"/>` : `
    ${pickle ? `<rect x="${left}" y="-31" width="${width}" height="62" fill="#67adc9" stroke="none"/>` :
      `<path d="M${left+9} ${top}V${-top}M${-left-9} ${top}V${-top}M${left} ${top+13}H${-left}M${left} ${-top-13}H${-left}"/>`}
    <path d="M${left} -31H${-left}M${left} 31H${-left}M0 ${top}V-31M0 31V${-top}"/>`;
  return `<g transform="translate(${x+w/2} ${y+h/2})">
    <rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" rx="10" fill="${paint}"/>
    <g transform="rotate(${wide?90:0})" fill="none" stroke="white" stroke-width="2.4">
      ${table ? `<rect x="${left+5}" y="${top+7}" width="${width}" height="${length}" fill="#673521" stroke="none"/>` : ''}
      <rect x="${left}" y="${top}" width="${width}" height="${length}" fill="${inner}"/>
      ${marks}
      <path d="M${left-8} 0H${-left+8}" stroke="#162c35" stroke-width="7"/>
      <path d="M${left-8} 0H${-left+8}" stroke-dasharray="3 3" stroke-width="2"/>
    </g>
    <rect x="-64" y="-23" width="128" height="46" rx="23" fill="#112b35" stroke="#ffffff" stroke-width="2"/>
    <text y="10" text-anchor="middle" fill="white" font-size="29" font-weight="700">${name}</text>
  </g>`;
}

for (const venue of venues) {
  const { width, height, boxes } = layout(venue);
  const title = escape(venue.name);
  const image = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title desc">
  <title id="title">Sơ đồ minh họa · ${title}</title>
  <desc id="desc">${escape(venue.address)}. ${boxes.map(b=>b.name).join(', ')}. Lối vào bên phải. Vị trí trong sơ đồ là giả lập.</desc>
  <defs>
    <pattern id="tiles" width="26" height="26" patternUnits="userSpaceOnUse"><path d="M0 26V0H26" fill="none" stroke="#d9d5c9" stroke-width="1"/></pattern>
    <g id="tree"><circle r="15" cy="4" fill="#b0b5a1"/><circle r="15" fill="#329369"/><circle r="10" cx="-4" cy="-4" fill="#78b968"/></g>
    <g id="car"><rect width="34" height="63" rx="9" fill="currentColor"/><path d="M4 13L30 13 27 22H7ZM6 44H28L30 53H4Z" fill="#233745"/></g>
    <g id="bench"><rect width="64" height="17" rx="4" fill="#b67b4b"/><path d="M3 6H61M3 11H61" stroke="#f8c391" stroke-width="2"/></g>
  </defs>
  <rect width="100%" height="100%" fill="#f8f5ea"/>
  <g font-family="Arial, sans-serif" fill="#162a34">
    <path d="M0 0H960V110H0Z" fill="#142d38"/>
    <text x="30" y="49" font-weight="700" font-size="37" fill="white">${title}</text>
    <text x="30" y="86" font-size="23" fill="#d8e7e7">${escape(venue.address)}</text>
    <rect x="722" y="26" width="213" height="55" rx="10" fill="#ffe3a4"/>
    <text x="828" y="60" font-size="20" font-weight="700" text-anchor="middle">SƠ ĐỒ MINH HỌA</text>
    <rect y="110" width="960" height="590" fill="url(#tiles)"/>
    <rect x="16" y="126" width="696" height="550" rx="17" fill="#fffdf5" stroke="#b3b6a7" stroke-width="3"/>
    ${boxes.map(box => playArea(box,venue.sports[0])).join('\n    ')}
    <g text-anchor="middle" font-size="24" font-weight="700">
      <path d="M50 400H272M455 400H721" stroke="#a19d8f" stroke-width="4" stroke-dasharray="12 10"/>
      <text x="364" y="409" letter-spacing="3" fill="#596159">LỐI ĐI</text>
      <rect x="730" y="126" width="212" height="148" rx="13" fill="#d4e0e0" stroke="#a5b3b5" stroke-width="2"/>
      <text x="836" y="165" font-size="26">Bãi xe</text>
      <path d="M745 182H927M745 182V258M806 182V258M867 182V258M927 182V258" stroke="white" stroke-width="4" fill="none"/>
      <use href="#car" x="758" y="188" color="#5984a9"/><use href="#car" x="880" y="188" color="#d07247"/>
      <rect x="730" y="289" width="212" height="72" rx="10" fill="#f4d19b"/>
      <text x="836" y="334" font-size="26">Lễ tân</text>
      <path d="M942 372H754L721 400L754 428H942Z" fill="#d94c23"/>
      <text x="838" y="410" font-size="26" fill="white">LỐI VÀO</text>
      <rect x="730" y="441" width="212" height="113" rx="12" fill="#d6e8cf"/>
      <text x="836" y="480" font-size="26">Khu nghỉ</text>
      <use href="#tree" x="759" y="517"/><use href="#tree" x="911" y="517"/><use href="#bench" x="804" y="509"/>
      <rect x="730" y="568" width="212" height="64" rx="10" fill="#d0e3f6"/>
      <text x="836" y="609" font-size="26">WC</text>
      <use href="#tree" x="757" y="656"/><use href="#tree" x="796" y="656"/><use href="#tree" x="835" y="656"/><use href="#tree" x="874" y="656"/><use href="#tree" x="913" y="656"/>
    </g>
  </g>
</svg>\n`;
  writeFileSync(new URL(venue.slug + '.svg', output), image.replace(/[ \t]+$/gm, ''));
}
