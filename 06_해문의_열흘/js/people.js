// 인물 그림. 400×400 칸에 상반신을 그리고 도트로 바꾼다.
const LINE = '#3a1f2b';
const CAST = {
  mj: { hair: '#c4622d', hairD: '#7c3322', hairL: '#f5a65a', eye: '#a8501c', eyeL: '#ffb34d', skin: '#ffe0c4', skinD: '#eeae90' },
  sh: { hair: '#2b3566', hairD: '#141838', hairL: '#7f97d6', eye: '#2c4a96', eyeL: '#86b6ff', skin: '#ffe6d6', skinD: '#e8b4a4' },
  hk: { hair: '#6b3a6e', hairD: '#371c42', hairL: '#c987c4', eye: '#2f7a58', eyeL: '#8ff0b4', skin: '#ffdfca', skinD: '#e9ab95' },
  js: { hair: '#2e2a33', hairD: '#17141c', hairL: '#5a5666', eye: '#3b2a22', eyeL: '#8a6a50', skin: '#eebf94', skinD: '#c98c63' },
};
let USED = null; // 인물마다 쓴 색을 모아 팔레트로 삼는다
const P = (g, d, fill, stroke, lw = 2) => {
  if (USED) { if (fill && fill[0] === '#') USED.add(fill); if (stroke) USED.add(stroke); }
  const p = new Path2D(d);
  if (fill) { g.fillStyle = fill; g.fill(p); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.lineJoin = g.lineCap = 'round'; g.stroke(p); }
  return p;
};
const clipIn = (g, path, fn) => { g.save(); g.clip(path); fn(); g.restore(); };
const FACE = 'M147 112 C145 140 147 160 158 176 C169 190 184 201 194 203 C206 202 228 189 240 172 C250 156 254 136 253 108 C250 66 150 66 147 112Z';

function eye(g, cx, cy, s, c, mode, w = 1) {
  g.save(); g.translate(cx, cy); g.scale(s * w, 1);
  if (mode === 'closed' || mode === 'happy') {
    const d = mode === 'happy' ? 'M-16 6 C-10 -9 8 -10 16 5' : 'M-16 2 C-8 10 8 10 16 0';
    P(g, d, null, LINE, 4); P(g, mode === 'happy' ? 'M13 2 L20 3' : 'M13 3 L20 6', null, LINE, 2.5);
    g.restore(); return;
  }
  const lid = mode === 'half' ? 5 : 0;
  const white = `M-16 ${-2 + lid} C-12 ${-17 + lid} 8 ${-19 + lid} 16 ${-5 + lid} C17 6 12 17 2 18 C-8 18 -15 10 -16 ${-2 + lid}Z`;
  const wp = P(g, white, '#fff');
  clipIn(g, wp, () => {
    const gr = g.createLinearGradient(0, -16, 0, 18);
    gr.addColorStop(0, '#1a0f1c'); gr.addColorStop(.42, c.eye); gr.addColorStop(1, c.eyeL);
    g.fillStyle = gr; g.beginPath(); g.ellipse(0, 1, 11.5, 16.5, 0, 0, 7); g.fill();
    g.strokeStyle = '#1a0f1c'; g.lineWidth = 1.8; g.stroke();
    g.fillStyle = '#120a14'; g.beginPath(); g.ellipse(0, 0, 4.6, 8, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(60,40,80,.28)'; g.fillRect(-20, -20 + lid, 40, 8);
  });
  g.fillStyle = '#fff';
  g.beginPath(); g.ellipse(-5 * s, -6 + lid * .6, 4.6, 5.4, 0, 0, 7); g.fill();
  g.beginPath(); g.ellipse(5 * s, 9, 2.4, 3, 0, 0, 7); g.fill();
  P(g, `M-18 ${1 + lid} C-14 ${-19 + lid} 9 ${-22 + lid} 17 ${-6 + lid} L22 ${-6 + lid} L17 ${0 + lid} C10 ${-14 + lid} -10 ${-14 + lid} -18 ${1 + lid}Z`, LINE, LINE, 1.6);
  P(g, `M-11 ${-22 + lid} C-4 ${-26 + lid} 7 ${-26 + lid} 14 ${-19 + lid}`, null, c.skinD, 1.8);
  P(g, 'M-6 19 C2 21 9 18 13 12', null, LINE, 1.6);
  g.restore();
}

const BROW = {
  normal: ['M157 109 C164 102 176 101 185 105', 'M208 105 C218 100 231 101 238 108'],
  smile: ['M157 107 C164 99 176 98 185 103', 'M208 103 C218 97 231 98 238 106'],
  angry: ['M157 104 C166 103 177 107 187 113', 'M206 113 C216 106 228 102 238 103'],
  sad: ['M156 113 C164 107 176 102 185 101', 'M208 101 C218 102 230 107 239 113'],
};
const MOUTH = {
  normal: g => P(g, 'M185 182 C191 185 199 185 204 181', null, '#9c3b3f', 2.4),
  open: g => { P(g, 'M185 179 C191 177 200 177 205 179 C204 190 188 191 185 179Z', '#a33643', LINE, 1.8); P(g, 'M190 187 C194 184 198 184 201 187 C197 190 193 190 190 187Z', '#f08a86'); },
  smile: g => P(g, 'M181 178 C189 188 201 188 208 177', null, '#9c3b3f', 2.6),
  laugh: g => { P(g, 'M180 176 C190 179 200 179 209 175 C207 195 184 196 180 176Z', '#a33643', LINE, 1.8); P(g, 'M182 177 C190 180 200 180 207 176 L205 181 C198 183 190 183 184 181Z', '#fff'); },
  angry: g => P(g, 'M186 185 C191 180 199 180 204 184', null, '#9c3b3f', 2.6),
  sad: g => P(g, 'M188 184 C193 181 198 181 202 183', null, '#9c3b3f', 2.4),
};
// 표정: 눈썹, 눈, 입, 볼
const EXPR = {
  normal: ['normal', 'open', 'normal', 0], talk: ['normal', 'open', 'open', 0],
  smile: ['smile', 'open', 'smile', 1], laugh: ['smile', 'happy', 'laugh', 1],
  angry: ['angry', 'open', 'angry', 0], sad: ['sad', 'half', 'sad', 0],
  blush: ['sad', 'open', 'normal', 2], down: ['sad', 'closed', 'normal', 0],
};

function face(g, c, ex, blink, man) {
  const [b, e, m, bl] = EXPR[ex] || EXPR.normal;
  const f = P(g, FACE, c.skin, LINE, 2.4);
  clipIn(g, f, () => {
    P(g, 'M140 60 H262 V122 C240 112 226 128 206 118 C186 130 168 118 140 132Z', c.skinD);
    P(g, 'M256 100 C250 150 238 176 196 204 L262 210Z', c.skinD);
    if (bl) for (const x of [158, 226]) for (let i = 0; i < 4; i++)
      P(g, `M${x + i * 6} 170 l5 -9`, null, bl > 1 ? '#f2555a' : '#f79a8c', bl > 1 ? 3 : 2);
  });
  const em = blink && (e === 'open' || e === 'half') ? 'closed' : e;
  if (man) { g.save(); g.translate(0, 46); g.scale(1, .68); }
  g.save(); g.translate(198, 143); g.scale(1.12, 1.17); g.translate(-198, -143);
  eye(g, 173, 142, -1, c, em, .98); eye(g, 223, 142, 1, c, em, 1.02); g.restore();
  if (man) g.restore();
  P(g, 'M194 160 L190 167 L195 168', null, c.skinD, 2.4);
  MOUTH[m](g);
  return () => BROW[b].forEach(d => P(g, d, null, c.hairD, man ? 5 : 3));
}
const neck = (g, c) => {
  P(g, 'M180 186 L179 226 C160 236 150 238 138 244 L200 290 L262 244 C246 238 232 234 222 226 L222 180Z', c.skin, LINE, 2.2);
  P(g, 'M181 194 C196 208 212 200 221 190 L221 214 C206 222 192 216 181 206Z', c.skinD);
  P(g, 'M168 246 C178 250 186 252 192 258 M232 246 C222 250 214 252 210 258', null, c.skinD, 2);
};
const arms = (g, c, y = 300) => {
  P(g, `M112 ${y - 10} C104 330 98 370 98 402 L128 402 C130 370 134 340 138 ${y}Z`, c.skin, LINE, 2.2);
  P(g, `M288 ${y - 10} C296 330 302 370 302 402 L272 402 C270 370 266 340 262 ${y}Z`, c.skin, LINE, 2.2);
  P(g, `M126 402 C128 370 132 340 136 ${y + 4} L128 ${y + 4} C122 340 118 370 116 402Z`, c.skinD);
  P(g, `M300 402 C300 370 294 330 288 ${y - 6} L280 ${y - 6} C288 336 290 370 290 402Z`, c.skinD);
};
const shine = (g, d, c) => P(g, d, c);

const strands = (g, d, c) => P(g, d, null, c, 1.6);

const DRAW = {
  mj(g, c, ex, bk) {
    P(g, 'M214 62 C262 40 312 66 316 122 C320 168 300 196 306 236 C286 222 270 196 270 164 C270 128 258 96 226 84Z', c.hair, LINE, 2.4);
    P(g, 'M300 90 C314 120 304 160 296 190 C298 208 300 222 306 236 C288 222 278 200 278 172 C284 140 292 120 300 90Z', c.hairD);
    P(g, 'M250 70 C274 78 288 98 290 124 L282 108 L282 130 L272 104 L268 118 C264 98 258 84 250 70Z', c.hairL);
    P(g, 'M150 96 C134 130 140 170 150 192 L166 180 L240 178 L250 190 C262 160 262 120 250 90Z', c.hairD, LINE, 2);
    neck(g, c); arms(g, c, 312);
    const t = P(g, 'M150 238 C128 246 108 256 102 276 C98 294 98 306 100 322 L136 326 L138 402 L264 402 L264 326 L300 322 C302 306 302 292 298 274 C290 256 270 246 250 238 C236 262 166 262 150 238Z', '#fffaf0', LINE, 2.4);
    clipIn(g, t, () => { P(g, 'M264 402 L262 300 C268 280 276 270 284 262 L310 280 L304 402Z', '#c9c4dc'); P(g, 'M136 330 L132 292 L142 300 L142 402 L136 402Z', '#c9c4dc'); });
    P(g, 'M150 238 C166 262 236 262 250 238', null, '#e8743c', 5);
    const a = P(g, 'M160 250 L166 292 L142 306 L138 402 L264 402 L260 306 L236 292 L242 250 L230 256 L224 286 L176 286 L172 256Z', '#f7c21e', LINE, 2.4);
    clipIn(g, a, () => { P(g, 'M264 402 L262 300 L236 290 C246 330 238 370 232 402Z', '#c98412'); P(g, 'M150 402 C156 380 160 366 160 350 L166 402Z', '#c98412'); });
    P(g, 'M176 318 H226 V346 H176Z', '#fff', LINE, 1.8);
    g.fillStyle = '#c1352b'; g.font = '12px Galmuri11'; g.textAlign = 'center'; g.fillText('새로나', 201, 337);
    const brow = face(g, c, ex, bk);
    P(g, 'M150 110 C140 132 140 152 148 172 C152 164 154 152 153 140Z M250 108 C262 130 262 156 252 178 C248 164 247 150 247 138Z', c.hair, LINE, 2);
    P(g, 'M144 140 C130 72 164 38 204 38 C248 38 272 76 255 142 C254 122 248 106 240 94 C240 112 234 124 224 132 C225 114 220 102 214 92 C210 110 200 124 184 132 C189 116 189 104 187 94 C178 110 168 122 156 126 C150 128 146 134 144 140Z', c.hair, LINE, 2.4);
    P(g, 'M255 142 C268 86 246 48 214 40 C240 60 250 92 247 112Z M187 94 C186 108 186 118 184 132 C194 126 198 122 202 116 C194 116 190 106 187 94Z', c.hairD);
    shine(g, 'M154 88 L162 72 L166 84 L176 64 L180 78 L192 60 L196 76 L208 60 L212 74 L224 64 L226 80 L238 74 L240 90 C216 74 180 76 154 88Z', c.hairL);
    strands(g, 'M168 92 C164 104 160 112 154 118 M206 60 C214 84 220 104 224 124 M196 90 C200 104 196 116 192 124 M236 82 C246 100 252 116 253 130 M292 84 C304 120 292 160 288 196 M268 80 C284 110 278 150 284 190', c.hairD);
    P(g, 'M222 50 C232 40 246 46 250 58 C240 66 228 64 222 50Z', '#4aa3df', LINE, 2);
    brow();
    g.fillStyle = c.skinD; for (const [x, y] of [[184, 170], [179, 166], [205, 170], [211, 166]]) g.fillRect(x, y, 2, 2);
  },
  sh(g, c, ex, bk) {
    P(g, 'M200 36 C140 32 128 90 130 150 C132 220 116 290 118 372 C140 392 150 380 158 350 L246 350 C254 384 268 392 284 374 C290 290 268 220 270 150 C272 86 256 36 200 36Z', c.hair, LINE, 2.4);
    P(g, 'M262 150 C262 220 282 300 280 376 C268 388 258 380 250 350 L238 200Z M138 160 C140 230 128 290 130 380 C148 384 152 370 158 350 L164 200Z', c.hairD);
    neck(g, c); arms(g, c, 304);
    const t = P(g, 'M152 238 C130 244 112 254 108 272 C104 290 104 300 104 312 L138 318 L142 402 L260 402 L262 318 L296 312 C296 298 296 288 292 270 C286 254 268 244 248 238 L200 284Z', '#f4f6ff', LINE, 2.4);
    clipIn(g, t, () => {
      P(g, 'M260 402 L258 300 C262 284 270 272 280 262 L300 280 L300 402Z M138 320 L134 290 L146 306 L150 402 L140 402Z', '#a9b3dc');
      P(g, 'M150 330 C164 338 176 340 188 338 L152 346Z M246 356 C232 364 222 366 212 364 L248 372Z', '#c4cbe8');
      P(g, 'M200 284 V402', null, '#8b97c8', 2);
      g.fillStyle = '#8b97c8'; for (const y of [306, 336, 366]) { g.beginPath(); g.arc(207, y, 3, 0, 7); g.fill(); }
    });
    P(g, 'M152 236 L160 268 L188 284 L200 280 L172 238Z', '#fff', LINE, 2); P(g, 'M248 236 L240 268 L212 284 L200 280 L228 238Z', '#e6e9fa', LINE, 2);
    P(g, 'M176 250 C180 290 186 312 192 322 M226 250 C214 292 204 312 200 322', null, '#c8a23c', 1.8);
    P(g, 'M186 322 H206 L203 342 H189Z', '#33323e', LINE, 1.6); g.fillStyle = '#9fd4e8'; g.beginPath(); g.ellipse(196, 342, 7, 3, 0, 0, 7); g.fill();
    const brow = face(g, c, ex, bk);
    P(g, 'M149 96 C134 130 136 190 144 236 C156 214 158 170 154 130Z M251 96 C268 130 266 190 258 238 C246 214 244 170 247 130Z', c.hair, LINE, 2.2);
    P(g, 'M260 130 C264 170 262 206 258 238 C250 218 248 190 250 160Z', c.hairD);
    P(g, 'M142 148 C126 70 162 34 200 34 C242 34 274 70 258 148 C256 126 250 112 244 100 C243 112 240 120 235 127 C234 112 229 100 222 90 C221 106 216 118 209 126 C208 110 206 100 202 88 C198 104 192 118 182 128 C183 114 181 104 178 94 C174 108 167 120 158 128 C152 132 146 138 142 148Z', c.hair, LINE, 2.4);
    P(g, 'M258 148 C274 80 246 42 212 36 C240 58 250 90 248 116Z', c.hairD);
    shine(g, 'M150 92 L158 74 L161 88 L172 66 L176 82 L188 62 L191 78 L204 60 L208 78 L220 64 L224 82 L234 72 L238 90 L246 84 L248 98 C222 78 178 78 150 92Z', c.hairL);
    strands(g, 'M166 88 C164 104 158 116 150 126 M196 92 C194 106 190 114 185 122 M212 88 C216 100 216 110 212 120 M232 94 C236 106 238 114 236 122', c.hairL);
    P(g, 'M250 84 L262 76 L266 98 L254 102Z', '#e9eefc', LINE, 1.8);
    brow();
  },
  hk(g, c, ex, bk) {
    P(g, 'M200 40 C140 38 126 92 132 150 C134 176 138 196 146 212 L160 202 L172 212 L186 202 L200 212 L214 202 L228 212 L240 202 L252 212 C264 194 268 174 270 150 C276 90 258 40 200 40Z', c.hairD, LINE, 2.4);
    neck(g, c); arms(g, c, 306);
    const t = P(g, 'M150 238 C128 246 112 256 106 274 C102 292 102 302 102 314 L138 320 L140 402 L262 402 L262 320 L298 314 C300 298 298 288 294 272 C288 256 270 246 250 238 C232 270 168 270 150 238Z', '#fff', LINE, 2.4);
    clipIn(g, t, () => {
      for (let y = 262; y < 402; y += 24) P(g, `M96 ${y} C140 ${y + 10} 250 ${y + 10} 304 ${y} V${y + 11} C250 ${y + 21} 140 ${y + 21} 96 ${y + 11}Z`, '#2f9e8f');
      P(g, 'M264 402 L260 306 C266 286 274 270 286 260 L310 280 L304 402Z', 'rgba(40,30,80,.32)');
    });
    const v = P(g, 'M150 238 C134 244 122 250 120 262 L128 320 L132 402 L176 402 C168 350 166 300 172 256Z', '#4a6fb5', LINE, 2.4);
    const v2 = P(g, 'M250 238 C266 244 278 250 280 262 L272 320 L268 402 L226 402 C234 350 236 300 230 256Z', '#3b5a9a', LINE, 2.4);
    clipIn(g, v, () => P(g, 'M132 402 L128 300 L140 330 L146 402Z', '#2c4274')); clipIn(g, v2, () => P(g, 'M250 402 C258 350 256 300 262 250 L290 250 V402Z', '#263a68'));
    P(g, 'M142 306 H164 V330 L153 336 L142 330Z', '#5b82c9', LINE, 1.6);
    g.fillStyle = '#f2c230'; g.beginPath(); g.arc(246, 308, 7, 0, 7); g.fill(); g.strokeStyle = LINE; g.lineWidth = 1.5; g.stroke();
    P(g, 'M146 226 C160 262 240 262 256 226', null, LINE, 10); P(g, 'M146 226 C160 262 240 262 256 226', null, '#5c5868', 6);
    P(g, 'M132 214 C146 208 160 216 162 232 C162 250 150 258 138 254 C126 246 124 226 132 214Z', '#e2543f', LINE, 2.2); P(g, 'M270 214 C256 208 242 216 240 232 C240 250 252 258 264 254 C276 246 278 226 270 214Z', '#b83a30', LINE, 2.2);
    g.fillStyle = '#3a3642'; g.beginPath(); g.ellipse(146, 234, 8, 11, .2, 0, 7); g.ellipse(256, 234, 8, 11, -.2, 0, 7); g.fill();
    const brow = face(g, c, ex, bk);
    P(g, 'M150 92 C130 120 130 168 142 206 C158 200 164 186 160 172 C154 156 154 130 156 112Z M250 92 C274 120 274 168 260 208 C244 202 238 188 242 172 C248 156 248 130 246 112Z', c.hair, LINE, 2.2);
    P(g, 'M264 130 C270 160 268 186 260 208 C252 204 246 198 244 190 C256 180 262 156 264 130Z', c.hairD);
    P(g, 'M142 142 C124 74 160 36 200 36 C244 36 276 74 260 144 C258 128 254 118 248 110 C238 120 214 122 196 112 C184 104 178 96 174 86 C172 104 162 118 152 124 C146 128 143 134 142 142Z', c.hair, LINE, 2.4);
    P(g, 'M260 144 C276 82 248 44 214 38 C242 62 252 92 250 112Z M196 112 C214 122 238 120 248 110 L247 104 C230 112 212 110 196 104Z', c.hairD);
    shine(g, 'M148 94 L156 74 L160 88 L170 64 L174 78 C184 70 190 64 196 60 L199 74 L212 60 L215 76 L228 66 L230 82 L242 78 L244 94 C230 84 214 82 198 82 C180 82 162 86 148 94Z', c.hairL);
    strands(g, 'M172 90 C168 104 162 112 154 118 M206 84 C212 96 226 104 244 106 M190 84 C196 98 204 108 218 114 M146 120 C142 150 144 176 150 198 M154 130 C152 156 156 176 154 194 M256 124 C262 150 260 176 254 200', c.hairD);
    P(g, 'M160 108 L178 100 M162 113 L180 105', null, '#f2c230', 3);
    brow();
  },
  js(g, c, ex, bk, opt) {
    P(g, 'M178 180 L176 226 C150 236 120 244 104 262 L200 300 L298 262 C282 244 250 236 226 226 L226 176Z', c.skin, LINE, 2.2);
    P(g, 'M179 194 C196 212 214 204 225 192 L225 216 C206 226 192 220 179 208Z', c.skinD);
    P(g, 'M94 300 L84 402 H122 L132 310Z M306 300 L316 402 H278 L270 310Z', c.skin, LINE, 2.2);
    const t = P(g, 'M146 234 C116 242 96 252 88 276 L80 326 L126 334 L128 402 H274 L276 334 L322 326 L314 276 C306 252 284 242 256 234 C240 262 164 262 146 234Z', '#4d8fd0', LINE, 2.4);
    clipIn(g, t, () => { P(g, 'M274 402 L270 306 C278 284 286 270 298 256 L326 280 L322 402Z', '#2d5a92'); P(g, 'M80 286 H330 V306 H80Z', '#fff'); P(g, 'M270 286 H330 V306 H270Z', '#b9c4da'); });
    P(g, 'M145 120 C134 122 134 146 147 152 M254 118 C266 120 266 146 253 152', c.skin, LINE, 2.2);
    P(g, FACE.replace('194 203', '196 206'), c.skin);
    const brow = face(g, c, ex, bk, true);
    if (opt === 'bald') {
      P(g, 'M147 116 C140 60 168 40 200 40 C236 40 262 62 253 114 C246 92 236 86 200 84 C166 86 154 94 147 116Z', '#a98a78', LINE, 2.2);
      g.fillStyle = '#5d4840'; const r = rng(5); for (let i = 0; i < 260; i++) { const x = 150 + r() * 100, y = 44 + r() * 50; if (((x - 200) / 52) ** 2 + ((y - 92) / 50) ** 2 < 1 && y < 82 + Math.abs(x - 200) * .25) g.fillRect(x, y, 2, 2); }
    } else {
      P(g, 'M140 112 C130 52 166 30 200 30 C240 30 270 56 258 112Z', '#c23a34', LINE, 2.4);
      P(g, 'M258 112 C268 62 246 36 214 30 C236 56 240 90 236 112Z', '#7f2028');
      P(g, 'M136 108 C160 92 232 90 262 106 C262 116 258 120 250 122 C220 108 170 110 128 130 C120 124 126 114 136 108Z', '#a82e2e', LINE, 2.4);
      P(g, 'M184 54 H216 V80 H184Z', '#fff', LINE, 1.8); g.fillStyle = '#c23a34'; g.font = '24px Galmuri11'; g.textAlign = 'center'; g.fillText('H', 200, 77);
    }
    if (opt === 'bald') brow();
  },
};
const personCache = {}, personPal = {};
function palOf(who) {
  if (personPal[who]) return personPal[who];
  USED = new Set(['#ffffff', '#1a0f1c', CAST[who].eye, CAST[who].eyeL]);
  const g = mk(400, 400).getContext('2d');
  for (const e of ['laugh', 'blush']) for (const o of ['', 'bald']) DRAW[who](g, CAST[who], e, false, o);
  const hex = [...USED]; USED = null;
  return personPal[who] = hex.map(h => { if (h.length < 7) h = '#' + [...h.slice(1)].map(x => x + x).join(''); return [1, 3, 5].map(i => Math.round(parseInt(h.slice(i, i + 2), 16) / 17) * 17); });
}
function person(who, ex = 'normal', blink = false, opt = '') {
  const k = [who, ex, blink, opt].join();
  if (personCache[k]) return personCache[k];
  const c = mk(400, 400), g = c.getContext('2d');
  DRAW[who](g, CAST[who], ex, blink, opt);
  return personCache[k] = quantize(c, 0, 18, palOf(who));
}
