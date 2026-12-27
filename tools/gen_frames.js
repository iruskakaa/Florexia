const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, '..', 'public', 'img', 'frames');
const C = 224;
const rad = (d) => d * Math.PI / 180;
const pt = (r, deg) => [C + r * Math.cos(rad(deg)), C + r * Math.sin(rad(deg))];
const n = (v) => Math.round(v * 10) / 10;
const wrap = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 448"><g stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>\n`;

/* ---------- 1. Siyah dantel + fiyonk (200) ---------- */
(function () {
  let b = '';
  for (let i = 0; i < 44; i++) { const [x, y] = pt(172, i * 360 / 44); b += `<circle cx="${n(x)}" cy="${n(y)}" r="13" fill="#0b0b0e"/>`; }
  b += `<circle cx="224" cy="224" r="166" fill="none" stroke="#111115" stroke-width="17"/>`;
  b += `<circle cx="224" cy="224" r="166" fill="none" stroke="#26262e" stroke-width="7" opacity=".85"/>`;
  for (let i = 0; i < 28; i++) {
    const a = i * 360 / 28, [x, y] = pt(161, a);
    b += `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(a + 90)})"><ellipse rx="4.2" ry="8.5" fill="#34343e" stroke="#0c0c10" stroke-width="2"/><circle r="1.6" fill="#9a9aa8"/></g>`;
  }
  b += `<g transform="translate(224 34) scale(0.82)" filter="drop-shadow(0 4px 5px rgba(0,0,0,.55))"><path d="M-12 2 Q-44 -34 -86 -34 Q-118 -34 -120 -2 Q-120 30 -88 32 Q-46 32 -12 14 Z" fill="#43434d" stroke="#0c0c10" stroke-width="6"/><path d="M12 2 Q44 -34 86 -34 Q118 -34 120 -2 Q120 30 88 32 Q46 32 12 14 Z" fill="#43434d" stroke="#0c0c10" stroke-width="6"/><path d="M-100 -8 Q-78 -18 -46 -2 M100 -8 Q78 -18 46 -2" fill="none" stroke="#8a8a98" stroke-width="4" opacity=".8"/><path d="M-100 12 Q-76 14 -44 8 M100 12 Q76 14 44 8" fill="none" stroke="#24242b" stroke-width="4" opacity=".8"/><rect x="-19" y="-14" width="38" height="44" rx="14" fill="#33333c" stroke="#0c0c10" stroke-width="6"/></g>`;
  fs.writeFileSync(path.join(OUT, 'frame_lacebow.svg'), wrap(b));
})();

/* ---------- 2. Duman / ışık halkası (300, hareketli) ---------- */
(function () {
  const wisp = (r, w, op, dash) => `<circle cx="224" cy="224" r="${r}" fill="none" stroke="#ffffff" stroke-width="${w}" opacity="${op}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
  let b = `<defs><filter id="sb" x="-25%" y="-25%" width="150%" height="150%"><feGaussianBlur stdDeviation="3.2"/></filter><filter id="sb2" x="-25%" y="-25%" width="150%" height="150%"><feGaussianBlur stdDeviation="6"/></filter></defs>`;
  b += `<g opacity=".9"><animateTransform attributeName="transform" type="rotate" from="0 224 224" to="360 224 224" dur="22s" repeatCount="indefinite"/>` +
    `<g filter="url(#sb2)">${wisp(168, 10, .45, '120 40 70 30')}${wisp(176, 6, .35, '60 90 140 50')}${wisp(160, 7, .4, '90 60')}</g>` +
    `<g filter="url(#sb)">${wisp(165, 5, .75, '150 30 80 60')}${wisp(172, 3.5, .7, '40 80 110 40')}${wisp(157, 4, .55, '70 50 30 70')}</g></g>`;
  b += `<g opacity=".8"><animateTransform attributeName="transform" type="rotate" from="360 224 224" to="0 224 224" dur="34s" repeatCount="indefinite"/>` +
    `<g filter="url(#sb2)">${wisp(171, 9, .3, '40 130 90 70')}${wisp(162, 6, .35, '130 50 30 90')}</g>` +
    `<g filter="url(#sb)">${wisp(167, 3, .6, '110 90 50 30')}</g></g>`;
  b += `<circle cx="224" cy="224" r="158" fill="none" stroke="#ffffff" stroke-width="2.5" opacity=".55" filter="url(#sb)"><animate attributeName="opacity" values=".35;.8;.35" dur="3.6s" repeatCount="indefinite"/></circle>`;
  b += `<circle cx="224" cy="224" r="176" fill="none" stroke="#ffffff" stroke-width="1.5" opacity=".4" filter="url(#sb)"><animate attributeName="opacity" values=".5;.15;.5" dur="5s" repeatCount="indefinite"/></circle>`;
  fs.writeFileSync(path.join(OUT, 'frame_smoke.svg'), wrap(b));
})();

/* ---------- 3. Yılan (ouroboros) (3000) ---------- */
(function () {
  let b = `<circle cx="224" cy="224" r="166" fill="none" stroke="#e9e9ee" stroke-width="23"/>`;
  b += `<circle cx="224" cy="224" r="166" fill="none" stroke="#17171b" stroke-width="15" stroke-dasharray="1.5 9" opacity=".9"/>`;
  b += `<circle cx="224" cy="224" r="159" fill="none" stroke="#17171b" stroke-width="5" stroke-dasharray="1.5 8.5" opacity=".85"/>`;
  b += `<circle cx="224" cy="224" r="173" fill="none" stroke="#17171b" stroke-width="5" stroke-dasharray="1.5 8.5" opacity=".85"/>`;
  b += `<circle cx="224" cy="224" r="177.5" fill="none" stroke="#0c0c10" stroke-width="2" opacity=".7"/>`;
  b += `<circle cx="224" cy="224" r="154.5" fill="none" stroke="#0c0c10" stroke-width="2" opacity=".7"/>`;
  b += `<g filter="drop-shadow(0 3px 4px rgba(0,0,0,.55))"><path d="M236 64 Q242 34 268 30 Q292 27 304 42 Q309 54 300 64 Q286 78 262 78 Q244 76 236 64 Z" fill="#ededf2" stroke="#0b0b0e" stroke-width="3.5"/>`;
  b += `<path d="M250 50 Q262 42 274 42 M250 58 Q263 54 272 56" fill="none" stroke="#8d8d98" stroke-width="2.5" opacity=".8"/>`;
  b += `<ellipse cx="284" cy="46" rx="4.2" ry="3.4" fill="#0b0b0e"/><circle cx="285" cy="45" r="1.1" fill="#fff"/>`;
  b += `<circle cx="300" cy="45" r="1.6" fill="#0b0b0e"/>`;
  b += `<path d="M302 54 Q322 58 326 72 L318 66 M326 72 L330 84 M322 68 L334 66" fill="none" stroke="#ededf2" stroke-width="3.2"/></g>`;
  fs.writeFileSync(path.join(OUT, 'frame_snake.svg'), wrap(b));
})();

/* ---------- 4. Gümüş kıvrım + çiçek (1000) ---------- */
(function () {
  function spiral(cx, cy, r0, r1, turns, startDeg, dir) {
    const steps = Math.ceil(turns * 22); let d = '';
    for (let i = 0; i <= steps; i++) {
      const k = i / steps, a = rad(startDeg) + dir * k * turns * 2 * Math.PI, r = r0 + (r1 - r0) * k;
      d += (i ? 'L' : 'M') + n(cx + r * Math.cos(a)) + ' ' + n(cy + r * Math.sin(a));
    }
    return d;
  }
  let b = `<circle cx="224" cy="224" r="162" fill="none" stroke="#d9d3c7" stroke-width="5" opacity=".9"/>`;
  b += `<circle cx="224" cy="224" r="156" fill="none" stroke="#ffffff" stroke-width="1.6" opacity=".45"/>`;
  b += `<g fill="none" stroke="#e8e2d6" stroke-width="6" filter="drop-shadow(0 2px 3px rgba(0,0,0,.55))">`;
  b += `<path d="${spiral(74, 76, 3, 58, 2.2, -20, -1)}"/>`;
  b += `<path d="${spiral(124, 46, 2, 34, 1.9, 30, 1)}"/>`;
  b += `<path d="${spiral(46, 142, 2, 30, 1.8, 20, -1)}"/>`;
  b += `<path d="${spiral(64, 206, 2, 24, 1.6, -30, 1)}"/>`;
  b += `<path d="M193 66 Q140 76 100 112" stroke-width="5"/>`;
  b += `<path d="M254 62 Q296 74 322 104" stroke-width="5"/>`;
  b += `<path d="${spiral(356, 128, 2, 26, 1.6, 200, 1)}"/>`;
  b += `<path d="${spiral(386, 254, 2, 24, 1.6, 200, -1)}"/>`;
  b += `<path d="M150 386 Q178 366 202 362" stroke-width="5"/>`;
  b += `<path d="M298 386 Q270 366 246 362" stroke-width="5"/>`;
  b += `</g>`;
  b += `<g filter="drop-shadow(0 3px 5px rgba(0,0,0,.55))">`;
  const flower = (cx, cy, s, op) => {
    let g = `<g transform="translate(${cx} ${cy}) scale(${s})" opacity="${op}">`;
    for (let i = 0; i < 5; i++) g += `<ellipse cx="0" cy="-15" rx="8.5" ry="15" fill="#f3efe7" stroke="#bdb6a8" stroke-width="1.6" transform="rotate(${i * 72})"/>`;
    g += `<circle r="5.5" fill="#c9b98f" stroke="#9b8a62" stroke-width="1.6"/></g>`;
    return g;
  };
  b += flower(374, 300, 1.0, .95) + flower(344, 344, .78, .9) + flower(388, 246, .62, .8) + flower(316, 372, .56, .8);
  b += `</g>`;
  fs.writeFileSync(path.join(OUT, 'frame_floral.svg'), wrap(b));
})();

/* ---------- 5. Kalpli dantel (800) ---------- */
(function () {
  function spiral(cx, cy, r0, r1, turns, startDeg, dir) {
    const steps = Math.ceil(turns * 20); let d = '';
    for (let i = 0; i <= steps; i++) {
      const k = i / steps, a = rad(startDeg) + dir * k * turns * 2 * Math.PI, r = r0 + (r1 - r0) * k;
      d += (i ? 'L' : 'M') + n(cx + r * Math.cos(a)) + ' ' + n(cy + r * Math.sin(a));
    }
    return d;
  }
  let b = `<defs><linearGradient id="hg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffdf8"/><stop offset="1" stop-color="#9a958c"/></linearGradient></defs>`;
  b += `<circle cx="224" cy="224" r="161" fill="none" stroke="#e9e3d8" stroke-width="4.5" opacity=".9"/>`;
  b += `<circle cx="224" cy="224" r="166" fill="none" stroke="#8f8a82" stroke-width="1.4" stroke-dasharray="2 6" opacity=".7"/>`;
  b += `<g fill="none" stroke="#efe9de" stroke-width="5" filter="drop-shadow(0 2px 3px rgba(0,0,0,.55))">`;
  b += `<path d="M64 220 Q52 168 76 126"/><path d="${spiral(70, 108, 2, 22, 1.6, 100, 1)}"/>`;
  b += `<path d="M60 252 Q56 300 86 336"/><path d="${spiral(78, 354, 2, 22, 1.6, 200, -1)}"/>`;
  b += `<path d="M88 152 Q98 140 112 138"/><path d="M78 306 Q92 314 106 310"/>`;
  b += `<path d="M384 220 Q396 168 372 126"/><path d="${spiral(378, 108, 2, 22, 1.6, 80, -1)}"/>`;
  b += `<path d="M388 252 Q392 300 362 336"/><path d="${spiral(370, 354, 2, 22, 1.6, -20, 1)}"/>`;
  b += `<path d="M360 152 Q350 140 336 138"/><path d="M370 306 Q356 314 342 310"/>`;
  b += `<path d="M144 366 Q160 382 178 386"/><path d="${spiral(138, 364, 2, 16, 1.4, 190, 1)}"/>`;
  b += `<path d="M304 366 Q288 382 270 386"/><path d="${spiral(310, 364, 2, 16, 1.4, -10, -1)}"/>`;
  b += `<path d="M150 66 Q176 44 200 42"/><path d="${spiral(140, 70, 2, 16, 1.4, 250, -1)}"/>`;
  b += `<path d="M298 66 Q272 44 248 42"/><path d="${spiral(308, 70, 2, 16, 1.4, 290, 1)}"/>`;
  b += `</g>`;
  b += `<g transform="translate(224 410) scale(1.05)" filter="drop-shadow(0 3px 5px rgba(0,0,0,.6))">` +
    `<path d="M0 18 C-26 0 -32 -14 -32 -22 C-32 -34 -22 -38 -14 -38 C-6 -38 -1 -32 0 -26 C1 -32 6 -38 14 -38 C22 -38 32 -34 32 -22 C32 -14 26 0 0 18 Z" fill="url(#hg)" stroke="#fffaf0" stroke-width="3.5"/></g>`;
  fs.writeFileSync(path.join(OUT, 'frame_heartlace.svg'), wrap(b));
})();

/* ---------- 6. Kanatlar + ay (700) ---------- */
(function () {
  let b = `<defs><linearGradient id="wf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#24242c"/><stop offset="1" stop-color="#09090c"/></linearGradient></defs>`;
  const feather = (deg, len, w, op) => {
    const [bx, by] = pt(160, deg);
    return `<g transform="translate(${n(bx)} ${n(by)}) rotate(${n(deg - 116)})" opacity="${op}"><path d="M0 0 Q${-w} ${len * 0.45} ${-w * 0.35} ${len} Q0 ${len * 0.72} ${w * 0.35} ${len} Q${w} ${len * 0.45} 0 0 Z" fill="url(#wf)" stroke="#c9c9d3" stroke-width="2.4"/><path d="M0 6 L0 ${len * 0.86}" stroke="#8e8e9c" stroke-width="1.4" opacity=".8"/></g>`;
  };
  let left = '', right = '';
  const specs = [[158, 126, 17, .95], [168, 142, 18, 1], [178, 152, 19, 1], [188, 150, 18, 1], [198, 138, 17, 1], [208, 118, 16, .95], [216, 92, 15, .9]];
  for (const [a, l, w, op] of specs) { left += feather(a, l, w * 1.7, op); right += feather(180 - a, l, w * 1.7, op); }
  b += left + right;
  b += `<circle cx="224" cy="224" r="164" fill="none" stroke="#0b0b0f" stroke-width="15"/>`;
  b += `<circle cx="224" cy="224" r="164" fill="none" stroke="#e4e4ec" stroke-width="5"/>`;
  b += `<circle cx="224" cy="224" r="156" fill="none" stroke="#c9c9d6" stroke-width="1.6" opacity=".6"/>`;
  b += `<g fill="#e9e9f2" stroke="#0b0b0f" stroke-width="1.4">`;
  for (let i = -4; i <= 4; i++) { const x = 224 + i * 9, h = 32 - Math.abs(i) * 5; b += `<path d="M${x - 4} 62 L${x} ${62 - h} L${x + 4} 62 Z"/>`; }
  b += `<path d="M196 62 Q224 50 252 62 L252 70 Q224 60 196 70 Z"/></g>`;
  b += `<g transform="translate(366 362)" filter="drop-shadow(0 0 8px rgba(220,220,240,.45))"><circle r="29" fill="#e9e9f2"/><circle cx="-11" cy="-7" r="25" fill="#120a10"/><circle cx="8" cy="6" r="3" fill="#b9b9c6" opacity=".7"/><circle cx="15" cy="-6" r="2" fill="#b9b9c6" opacity=".6"/><circle cx="3" cy="16" r="2.2" fill="#b9b9c6" opacity=".6"/></g>`;
  fs.writeFileSync(path.join(OUT, 'frame_wings.svg'), wrap(b));
})();

/* ---------- 7. Nota danteli (300) ---------- */
(function () {
  let b = `<circle cx="224" cy="224" r="168" fill="none" stroke="#fbf8f2" stroke-width="26"/>`;
  for (let i = 0; i < 46; i++) {
    const [x, y] = pt(185, i * 360 / 46);
    b += `<circle cx="${n(x)}" cy="${n(y)}" r="8" fill="#fbf8f2"/>`;
    const [x2, y2] = pt(187, i * 360 / 46 + 3.9);
    b += `<circle cx="${n(x2)}" cy="${n(y2)}" r="2.2" fill="#14090d"/>`;
  }
  for (let i = 0; i < 46; i++) { const [x, y] = pt(156.5, i * 360 / 46 + 3.9); b += `<circle cx="${n(x)}" cy="${n(y)}" r="4.6" fill="#fbf8f2"/>`; }
  for (let r = 159; r <= 177; r += 4.5) b += `<circle cx="224" cy="224" r="${r}" fill="none" stroke="#1d1116" stroke-width="1" opacity=".85"/>`;
  const glyphs = ['♪', '♫', '♩', '♬', '♪', '♫', '♩', '♪', '♫', '♬', '♩', '♪', '♫', '♩'];
  const angs = [255, 282, 308, 334, 2, 30, 56, 84, 112, 140, 168, 196, 222, 238];
  angs.forEach((a, i) => {
    const [x, y] = pt(167, a);
    b += `<text x="${n(x)}" y="${n(y)}" font-family="Georgia, 'Times New Roman', serif" font-size="${i === 0 ? 26 : 19}" fill="#160a0e" text-anchor="middle" dominant-baseline="central" transform="rotate(${n(a + 90)} ${n(x)} ${n(y)})">${glyphs[i]}</text>`;
  });
  fs.writeFileSync(path.join(OUT, 'frame_music.svg'), wrap(b));
})();

/* ---------- 8. Piyano tuşları (400) ---------- */
(function () {
  const keys = 42, step = 360 / keys;
  let b = `<circle cx="224" cy="224" r="171" fill="none" stroke="#f3f1ec" stroke-width="30"/>`;
  for (let i = 0; i < keys; i++) {
    const a = i * step;
    b += `<g transform="rotate(${n(a)} 224 224)"><line x1="224" y1="38" x2="224" y2="68" stroke="#1a1a20" stroke-width="1.4"/></g>`;
  }
  for (let i = 0; i < keys; i++) {
    if ([0, 1, 3, 4, 5].includes(i % 7)) {
      const a = i * step + step / 2;
      b += `<g transform="rotate(${n(a)} 224 224)"><rect x="-6.2" y="39" width="12.4" height="19" rx="2.4" fill="#141418" stroke="#000" stroke-width="1"/></g>`;
    }
  }
  b += `<circle cx="224" cy="224" r="157" fill="none" stroke="#141418" stroke-width="7"/>`;
  b += `<circle cx="224" cy="224" r="186" fill="none" stroke="#141418" stroke-width="2.4"/>`;
  fs.writeFileSync(path.join(OUT, 'frame_piano.svg'), wrap(b));
})();
console.log('frames written');
