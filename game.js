/* ============================================================
 *  KanjiWorld — 2D side-scroll ink-brush kanji puzzle
 * ============================================================ */

(() => {
'use strict';

// ---------------------------------------------------------------
// Canvas + HiDPI + fit-to-window scaling
// ---------------------------------------------------------------
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
let W = 0, H = 0, DPR = 1;

// Reference frame — all gameplay coords are in this space
const REF_W = 1600, REF_H = 900;
let scl = 1, ox = 0, oy = 0;

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = W * DPR;
  canvas.height = H * DPR;
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  scl = Math.min(W / REF_W, H / REF_H);
  ox = (W - REF_W * scl) / 2;
  oy = (H - REF_H * scl) / 2;
}
window.addEventListener('resize', resize);
resize();

function screenToWorld(sx, sy) {
  return { x: (sx - ox) / scl, y: (sy - oy) / scl };
}

// ---------------------------------------------------------------
// Utility
// ---------------------------------------------------------------
const rand = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const easeOut = t => 1 - Math.pow(1 - t, 3);
const easeInOut = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

// Constants
const GROUND_Y = 760;
const HORIZON_Y = 380;
const VANISH_X = 1480;
const VANISH_Y = 470;

// ---------------------------------------------------------------
// Ink helpers
// ---------------------------------------------------------------
function drawKanji(ch, x, y, size, opacity = 1, color = '#0d0d0d') {
  ctx.save();
  ctx.font = `${size}px "Yuji Boku", "Yuji Mai", "Shippori Mincho", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = opacity * 0.20;
  ctx.fillStyle = color;
  ctx.fillText(ch, x + 1.5, y + 2);
  ctx.fillText(ch, x - 1.5, y + 1.3);
  ctx.globalAlpha = opacity * 0.95;
  ctx.fillText(ch, x, y);
  ctx.restore();
}

// ---------------------------------------------------------------
// Player chibi (2D)
// ---------------------------------------------------------------
function drawChibi(x, y, sc = 1, face = 'neutral', facing = 1, bob = 0) {
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.scale(sc * (facing < 0 ? -1 : 1), sc);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const stroke = '#0d0d0d';
  const fill = '#fbf7ec';

  // ground shadow
  ctx.save();
  ctx.translate(0, 4);
  ctx.scale(1, 0.3);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.arc(0, 0, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.lineWidth = 4;
  ctx.strokeStyle = stroke;
  ctx.fillStyle = fill;

  // legs
  ctx.beginPath();
  ctx.moveTo(-10, -30);
  ctx.bezierCurveTo(-14, -10, -12, -2, -8, 0);
  ctx.bezierCurveTo(-4, 0, -3, -12, -4, -28);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(10, -30);
  ctx.bezierCurveTo(14, -10, 12, -2, 8, 0);
  ctx.bezierCurveTo(4, 0, 3, -12, 4, -28);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  // body
  ctx.beginPath();
  ctx.ellipse(0, -45, 24, 28, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  // arms
  ctx.beginPath();
  ctx.moveTo(-22, -52);
  ctx.bezierCurveTo(-32, -42, -32, -28, -22, -22);
  ctx.bezierCurveTo(-18, -22, -16, -32, -16, -42);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(22, -52);
  ctx.bezierCurveTo(32, -42, 32, -28, 22, -22);
  ctx.bezierCurveTo(18, -22, 16, -32, 16, -42);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  // head
  ctx.beginPath();
  ctx.ellipse(0, -88, 34, 38, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  // eyes
  ctx.fillStyle = '#0d0d0d';
  if (face === 'happy') {
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = '#0d0d0d';
    ctx.beginPath();
    ctx.arc(-11, -88, 7, Math.PI * 0.08, Math.PI * 0.92);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(11, -88, 7, Math.PI * 0.08, Math.PI * 0.92);
    ctx.stroke();
  } else if (face === 'thinking') {
    ctx.beginPath();
    ctx.arc(-4, -88, 5, 0, Math.PI * 2);
    ctx.arc(15, -88, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (face === 'surprised') {
    ctx.beginPath();
    ctx.arc(-11, -88, 6, 0, Math.PI * 2);
    ctx.arc(11, -88, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(-11, -88, 2.5, 0, Math.PI * 2);
    ctx.arc(11, -88, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(-11, -86, 5, 0, Math.PI * 2);
    ctx.arc(11, -86, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

// ---------------------------------------------------------------
// Distant forest backdrop — inked trees with god rays
// ---------------------------------------------------------------
let forestSeed = null;
function getForestSeed() {
  if (forestSeed) return forestSeed;
  forestSeed = [];
  for (let i = 0; i < 22; i++) {
    const x = 40 + i * (REF_W - 80) / 21 + rand(-18, 18);
    const h = rand(220, 320);
    const crowns = [];
    for (let j = 0; j < 70; j++) {
      crowns.push({
        a: rand(0, Math.PI * 2),
        r1: rand(6, 26),
        r2: rand(28, 70),
        th: rand(0.6, 1.4),
      });
    }
    forestSeed.push({ x, h, skew: rand(-3, 3), crowns });
  }
  return forestSeed;
}

function drawForestBackdrop() {
  const baseY = HORIZON_Y;
  const trees = getForestSeed();
  ctx.save();
  ctx.lineCap = 'round';

  // wash background — slight grey haze
  const haze = ctx.createLinearGradient(0, 60, 0, baseY + 20);
  haze.addColorStop(0, 'rgba(230,225,210,0.45)');
  haze.addColorStop(1, 'rgba(255,250,235,0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, REF_W, baseY + 20);

  // tree trunks + crowns
  for (const t of trees) {
    // trunk pair
    ctx.strokeStyle = 'rgba(20,18,14,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(t.x - 5, baseY);
    ctx.lineTo(t.x + t.skew - 3, baseY - t.h);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(t.x + 5, baseY);
    ctx.lineTo(t.x + t.skew + 3, baseY - t.h);
    ctx.stroke();

    // dense scribble crown
    ctx.save();
    ctx.translate(t.x + t.skew, baseY - t.h - 30);
    ctx.strokeStyle = 'rgba(10,8,6,0.65)';
    for (const c of t.crowns) {
      ctx.lineWidth = c.th;
      ctx.beginPath();
      ctx.moveTo(Math.cos(c.a) * c.r1, Math.sin(c.a) * c.r1 - 8);
      ctx.lineTo(Math.cos(c.a) * c.r2, Math.sin(c.a) * c.r2 - 8);
      ctx.stroke();
    }
    ctx.restore();
  }

  // crosshatch on trunks for darkness
  ctx.globalAlpha = 0.45;
  ctx.strokeStyle = 'rgba(0,0,0,1)';
  ctx.lineWidth = 0.6;
  for (let yy = baseY; yy > baseY - 280; yy -= 6) {
    ctx.beginPath();
    ctx.moveTo(60, yy);
    ctx.lineTo(REF_W - 60, yy - 3);
    ctx.stroke();
  }
  for (let xx = 60; xx < REF_W - 60; xx += 10) {
    ctx.beginPath();
    ctx.moveTo(xx, baseY);
    ctx.lineTo(xx + 6, baseY - 280);
    ctx.stroke();
  }

  // god rays — diagonal white strokes from upper right down-left
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = '#fbf7ec';
  ctx.lineWidth = 16;
  for (let i = 0; i < 5; i++) {
    const x = REF_W * 0.35 + i * 90;
    ctx.beginPath();
    ctx.moveTo(x, 50);
    ctx.lineTo(x + 220, baseY - 30);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.3;
  ctx.lineWidth = 5;
  for (let i = 0; i < 9; i++) {
    const x = REF_W * 0.28 + i * 70;
    ctx.beginPath();
    ctx.moveTo(x, 30);
    ctx.lineTo(x + 260, baseY - 10);
    ctx.stroke();
  }

  // soft wash light pool below rays
  ctx.globalAlpha = 1;
  const lp = ctx.createRadialGradient(REF_W * 0.55, baseY - 60, 20, REF_W * 0.55, baseY - 60, 360);
  lp.addColorStop(0, 'rgba(255,250,225,0.45)');
  lp.addColorStop(1, 'rgba(255,250,225,0)');
  ctx.fillStyle = lp;
  ctx.fillRect(0, 60, REF_W, baseY);

  ctx.restore();
}

// ---------------------------------------------------------------
// Mid-trees — 木 kanji at varying sizes (these become 森 after solve)
// ---------------------------------------------------------------
function drawMidTrees() {
  ctx.save();
  // far row (small, faded)
  const farRow = [
    { x: 220, y: 460, s: 28, a: 0.42 },
    { x: 290, y: 455, s: 22, a: 0.36 },
    { x: 370, y: 462, s: 26, a: 0.40 },
    { x: 1020, y: 460, s: 26, a: 0.4 },
    { x: 1100, y: 458, s: 22, a: 0.36 },
    { x: 1180, y: 462, s: 30, a: 0.45 },
  ];
  for (const t of farRow) drawKanji('木', t.x, t.y, t.s, t.a);

  // mid row (medium)
  const midRow = [
    { x: 560, y: 470, s: 36, a: 0.5 },
    { x: 650, y: 478, s: 32, a: 0.48 },
    { x: 850, y: 472, s: 38, a: 0.52 },
    { x: 940, y: 480, s: 32, a: 0.48 },
  ];
  for (const t of midRow) drawKanji('木', t.x, t.y, t.s, t.a);

  // featured "teaching" tree with labels
  drawKanji('木', 450, 510, 96, 1);
  ctx.font = '22px "Klee One", serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(10,10,10,0.6)';
  ctx.fillText('дерево', 530, 488);
  ctx.font = 'italic 20px "Klee One", serif';
  ctx.fillText('ki', 450, 575);

  ctx.restore();
}

// ---------------------------------------------------------------
// Path (perspective trapezoid)
// ---------------------------------------------------------------
function drawPath() {
  ctx.save();

  // path fill
  ctx.beginPath();
  ctx.moveTo(140, 900);
  ctx.lineTo(VANISH_X - 90, VANISH_Y);
  ctx.lineTo(VANISH_X + 70, VANISH_Y);
  ctx.lineTo(REF_W - 80, 900);
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, VANISH_Y, 0, 900);
  grad.addColorStop(0, 'rgba(40,30,18,0.04)');
  grad.addColorStop(1, 'rgba(40,30,18,0.12)');
  ctx.fillStyle = grad;
  ctx.fill();

  // edges — slightly scribbly
  ctx.strokeStyle = 'rgba(30,25,15,0.55)';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  // left edge
  ctx.beginPath();
  ctx.moveTo(140, 900);
  ctx.quadraticCurveTo(700, 700, VANISH_X - 90, VANISH_Y);
  ctx.stroke();
  // right edge
  ctx.beginPath();
  ctx.moveTo(REF_W - 80, 900);
  ctx.quadraticCurveTo(1300, 700, VANISH_X + 70, VANISH_Y);
  ctx.stroke();

  // texture lines on path
  ctx.strokeStyle = 'rgba(30,25,15,0.15)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    const y = lerp(880, VANISH_Y + 10, t);
    const x1 = lerp(160, VANISH_X - 88, t);
    const x2 = lerp(REF_W - 100, VANISH_X + 68, t);
    ctx.beginPath();
    ctx.moveTo(x1 + 20, y);
    ctx.lineTo(x2 - 20, y);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------
// Grass — 草 kanji along the path edges
// ---------------------------------------------------------------
function drawGrass() {
  ctx.save();
  // small kanji at horizon (smaller, faded)
  const horizonGrass = [380, 460, 540, 1060, 1140, 1220];
  for (const x of horizonGrass) drawKanji('草', x, 540, 22, 0.45);

  // mid kanji
  const midGrass = [
    { x: 320, y: 620, s: 38, a: 0.7 },
    { x: 1100, y: 620, s: 36, a: 0.7 },
    { x: 1230, y: 640, s: 40, a: 0.75 },
  ];
  for (const g of midGrass) drawKanji('草', g.x, g.y, g.s, g.a);

  // foreground row (large)
  const fgY = 850;
  const fgXs = [310, 470, 640, 820, 990, 1170, 1330];
  for (const x of fgXs) drawKanji('草', x, fgY, 60, 0.92);

  // real grass blades scattered around
  ctx.strokeStyle = 'rgba(0,0,0,0.85)';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  for (let i = 0; i < 22; i++) {
    const x = 200 + i * 70 + rand(-25, 25);
    const y = 870 + rand(-12, 18);
    drawGrassBlade(x, y, 18 + Math.random() * 16);
  }
  for (let i = 0; i < 14; i++) {
    const x = 250 + i * 90 + rand(-30, 30);
    const y = 650 + rand(-8, 10);
    drawGrassBlade(x, y, 10 + Math.random() * 8);
  }
  ctx.restore();
}

function drawGrassBlade(x, y, h) {
  for (let i = 0; i < 4; i++) {
    const dx = (i - 1.5) * 4;
    const lean = (i - 1.5) * 0.25 + rand(-0.15, 0.15);
    ctx.beginPath();
    ctx.moveTo(x + dx, y);
    ctx.quadraticCurveTo(x + dx + lean * 5, y - h * 0.6, x + dx + lean * 9, y - h);
    ctx.stroke();
  }
}

// ---------------------------------------------------------------
// Doorway — old house entrance on left
// ---------------------------------------------------------------
function drawDoorway() {
  ctx.save();

  // stone wall behind door
  ctx.strokeStyle = 'rgba(30,20,10,0.4)';
  ctx.lineWidth = 1.5;
  for (let row = 0; row < 9; row++) {
    const y = 400 + row * 56;
    const offset = (row % 2) * 36;
    for (let col = 0; col < 4; col++) {
      const x = -60 + col * 72 + offset;
      ctx.strokeRect(x, y, 72, 56);
      // subtle inner shading
      ctx.fillStyle = 'rgba(0,0,0,0.025)';
      ctx.fillRect(x, y, 72, 56);
    }
  }

  // doorway frame
  ctx.strokeStyle = '#0d0d0d';
  ctx.lineWidth = 3;
  const dx = 140, dy = 590, dw = 110, dh = 240;

  // outer frame
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(dx - 12, dy + dh);
  ctx.lineTo(dx - 12, dy + 40);
  ctx.quadraticCurveTo(dx - 12, dy - 14, dx + dw / 2, dy - 14);
  ctx.quadraticCurveTo(dx + dw + 12, dy - 14, dx + dw + 12, dy + 40);
  ctx.lineTo(dx + dw + 12, dy + dh);
  ctx.stroke();

  // door
  ctx.fillStyle = '#e8dec5';
  ctx.strokeStyle = '#0d0d0d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(dx, dy + dh);
  ctx.lineTo(dx, dy + 40);
  ctx.quadraticCurveTo(dx, dy, dx + dw / 2, dy);
  ctx.quadraticCurveTo(dx + dw, dy, dx + dw, dy + 40);
  ctx.lineTo(dx + dw, dy + dh);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // wood grain
  ctx.strokeStyle = 'rgba(20,15,10,0.4)';
  ctx.lineWidth = 1.3;
  for (let i = 0; i < 5; i++) {
    const y = dy + 50 + i * 38;
    ctx.beginPath();
    ctx.moveTo(dx + 8, y);
    ctx.quadraticCurveTo(dx + dw / 2 + rand(-3, 3), y + 4, dx + dw - 8, y);
    ctx.stroke();
  }
  // panel splits
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(dx + dw / 2, dy + 30);
  ctx.lineTo(dx + dw / 2, dy + dh - 4);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(dx + 6, dy + dh / 2);
  ctx.lineTo(dx + dw - 6, dy + dh / 2);
  ctx.stroke();

  // doorknob
  ctx.fillStyle = '#0d0d0d';
  ctx.beginPath();
  ctx.arc(dx + dw - 22, dy + dh / 2 + 30, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

// ---------------------------------------------------------------
// Slot — dashed parallelogram on the path
// ---------------------------------------------------------------
function drawSlot(s) {
  ctx.save();
  ctx.translate(s.x, s.y);
  const isHover = state.hoverSlot === s;
  const isFilled = !!s.occupiedBy;

  ctx.fillStyle = isHover ? 'rgba(0,0,0,0.13)' :
                  isFilled ? 'rgba(0,0,0,0.05)' :
                  'rgba(0,0,0,0.04)';
  ctx.strokeStyle = isHover ? 'rgba(0,0,0,0.75)' :
                    isFilled ? 'rgba(0,0,0,0.5)' :
                    'rgba(0,0,0,0.45)';
  ctx.lineWidth = isHover ? 2.6 : 1.8;
  ctx.setLineDash([7, 9]);

  const w = s.w, h = s.h, sk = s.skew || 0;
  ctx.beginPath();
  ctx.moveTo(-w / 2, h / 2);
  ctx.lineTo(w / 2, h / 2);
  ctx.lineTo(w / 2 - sk, -h / 2);
  ctx.lineTo(-w / 2 - sk, -h / 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // ghost label for empty slots
  if (!isFilled && s.role !== 'player') {
    drawKanji(s.ch, s.x, s.y - 38, 40, 0.2);
  }

  // pulsing footprint for player-role slot
  if (s.role === 'player') {
    const pulse = 0.5 + Math.sin(performance.now() * 0.004) * 0.25;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.scale(1, 0.5);
    ctx.beginPath();
    ctx.arc(0, 0, 36 + pulse * 5, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(40,40,40,${0.08 + pulse * 0.06})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(0,0,0,${0.3 + pulse * 0.2})`;
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
    drawKanji(s.ch, s.x, s.y - 50, 36, 0.22);
  }
}

// ---------------------------------------------------------------
// Component — draggable kanji "cube"
// ---------------------------------------------------------------
function drawCube(c, isDragging) {
  const x = c.x, y = c.y, size = c.size;
  ctx.save();
  ctx.translate(x, y);

  // shadow (bigger when dragged/lifted)
  ctx.save();
  ctx.translate(0, size * 0.55 + (isDragging ? 12 : 0));
  ctx.scale(1, 0.3);
  ctx.fillStyle = `rgba(0,0,0,${isDragging ? 0.28 : 0.18})`;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.globalAlpha = c.opacity;
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#0d0d0d';
  const h = size / 2;
  const dpth = 14;

  // top face
  ctx.fillStyle = '#f4ecd6';
  ctx.beginPath();
  ctx.moveTo(-h, -h);
  ctx.lineTo(h, -h);
  ctx.lineTo(h + dpth, -h - dpth);
  ctx.lineTo(-h + dpth, -h - dpth);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // right side face
  ctx.fillStyle = '#e8dec5';
  ctx.beginPath();
  ctx.moveTo(h, -h);
  ctx.lineTo(h, h);
  ctx.lineTo(h + dpth, h - dpth);
  ctx.lineTo(h + dpth, -h - dpth);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // front face
  ctx.fillStyle = '#fbf7ec';
  ctx.beginPath();
  ctx.rect(-h, -h, size, size);
  ctx.fill();
  ctx.stroke();

  // kanji on the front
  drawKanji(c.ch, 0, 0, size * 0.7, 1);

  if (isDragging) {
    ctx.globalAlpha = 0.25;
    ctx.strokeStyle = '#0d0d0d';
    ctx.lineWidth = 4;
    ctx.strokeRect(-h - 2, -h - 2, size + 4, size + 4);
  }

  ctx.restore();
}

// ---------------------------------------------------------------
// Foreground bokeh plants (left & right edges)
// ---------------------------------------------------------------
function drawSidePlants() {
  ctx.save();
  // top-left leaves
  drawLeaves(-40, 120, 1.0, 'rgba(0,0,0,0.7)');
  drawLeaves(-30, 340, 0.85, 'rgba(0,0,0,0.7)');
  // bottom-left dandelion + plant
  drawDandelion(70, 820, 1.1);
  drawSideFern(20, 880, 1.0);
  // top-right leaves
  drawLeaves(REF_W + 30, 220, 1.1, 'rgba(0,0,0,0.7)');
  // bottom-right dandelion
  drawDandelion(REF_W - 30, 760, 1.4);
  drawSideFern(REF_W - 70, 860, 1.0, true);
  ctx.restore();
}

function drawLeaves(x, y, sc, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  ctx.fillStyle = color;
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    const a = i * 0.55 - 0.8;
    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.ellipse(90, 0, 95, 36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(180, 0);
    ctx.stroke();
    // serrated edge hints
    for (let j = 1; j < 6; j++) {
      const t = j / 6;
      const px = lerp(0, 180, t);
      ctx.beginPath();
      ctx.moveTo(px, 18);
      ctx.lineTo(px + 8, 24);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawDandelion(x, y, sc) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  ctx.strokeStyle = 'rgba(0,0,0,0.88)';
  ctx.fillStyle = 'rgba(0,0,0,0.78)';
  ctx.lineWidth = 2.2;
  // stem
  ctx.beginPath();
  ctx.moveTo(0, 130);
  ctx.quadraticCurveTo(-6, 60, 0, 0);
  ctx.stroke();
  // puff
  ctx.beginPath();
  ctx.arc(0, 0, 20, 0, Math.PI * 2);
  ctx.fill();
  // spikes
  ctx.lineWidth = 1.3;
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 20, Math.sin(a) * 20);
    ctx.lineTo(Math.cos(a) * 44, Math.sin(a) * 44);
    ctx.stroke();
  }
  // leaves
  ctx.beginPath();
  ctx.moveTo(0, 110);
  ctx.quadraticCurveTo(-30, 115, -55, 138);
  ctx.quadraticCurveTo(-30, 118, 0, 118);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, 115);
  ctx.quadraticCurveTo(30, 120, 50, 142);
  ctx.quadraticCurveTo(30, 125, 0, 122);
  ctx.fill();
  ctx.restore();
}

function drawSideFern(x, y, sc, flip = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc * (flip ? -1 : 1), sc);
  ctx.strokeStyle = 'rgba(0,0,0,0.85)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(40, -70, 60, -180);
  ctx.stroke();
  // fronds
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    const bx = lerp(0, 60, t);
    const by = lerp(0, -180, t);
    const a = -0.4 + t * 0.6;
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(30, -8, 60 - i * 4, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(30, 8, 60 - i * 4, 0);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

// ---------------------------------------------------------------
// Particles & splashes
// ---------------------------------------------------------------
const particles = [];
const splashes = [];

function spawnAmbient() {
  if (particles.length < 24 && Math.random() < 0.04) {
    particles.push({
      x: rand(-50, REF_W + 50),
      y: rand(-50, REF_H + 50),
      vx: rand(-0.08, 0.08),
      vy: rand(-0.05, 0.02),
      size: rand(2, 5),
      alpha: rand(0.05, 0.15),
      life: rand(400, 900),
      age: 0,
    });
  }
}
function updateParticles(dt) {
  spawnAmbient();
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.age += dt;
    if (p.age > p.life) particles.splice(i, 1);
  }
}
function renderParticles() {
  for (const p of particles) {
    const t = p.age / p.life;
    const a = p.alpha * (t < 0.5 ? t * 2 : 1 - (t - 0.5) * 2);
    ctx.fillStyle = `rgba(20,18,12,${a})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
}
function spawnSplash(x, y, count = 8, scale = 1) {
  for (let i = 0; i < count; i++) {
    splashes.push({
      x, y,
      vx: rand(-1.4, 1.4) * scale,
      vy: rand(-1.4, 1.4) * scale,
      size: rand(2, 6) * scale,
      alpha: rand(0.4, 0.8),
      life: rand(280, 600),
      age: 0,
    });
  }
}
function updateSplashes(dt) {
  for (let i = splashes.length - 1; i >= 0; i--) {
    const s = splashes[i];
    s.x += s.vx * dt * 0.06;
    s.y += s.vy * dt * 0.06;
    s.vy += 0.001 * dt;
    s.age += dt;
    if (s.age > s.life) splashes.splice(i, 1);
  }
}
function renderSplashes() {
  for (const s of splashes) {
    const t = s.age / s.life;
    const a = s.alpha * (1 - t);
    ctx.fillStyle = `rgba(10,10,10,${a})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size * (1 + t * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---------------------------------------------------------------
// Levels
// ---------------------------------------------------------------
const LEVELS = [
  {
    target: '森',
    reading: 'mori',
    meaning: 'forest',
    hint: 'Войди в лес',
    sub: 'three trees together make a forest',
    components: [
      // start as a stack on the right (cube tower visual)
      { ch: '木', x: 1410, y: 720, size: 80 },
      { ch: '木', x: 1370, y: 800, size: 80 },
      { ch: '木', x: 1450, y: 800, size: 80 },
    ],
    slots: [
      // dashed slots along the path, foreshortened
      { ch: '木', x: 560, y: 760, w: 130, h: 50, skew: 18 },
      { ch: '木', x: 720, y: 790, w: 150, h: 55, skew: 22 },
      { ch: '木', x: 900, y: 820, w: 170, h: 62, skew: 28 },
    ],
    playerStart: { x: 330, y: GROUND_Y },
    exitX: VANISH_X,
    type: 'walkthrough',
  },
  {
    target: '休',
    reading: 'yasu(mu)',
    meaning: 'rest',
    hint: 'Подойди и встань рядом с деревом',
    sub: 'a person beside a tree is at rest',
    components: [
      { ch: '木', x: 1000, y: GROUND_Y - 60, size: 150, fixed: true },
    ],
    slots: [
      { ch: '人', x: 800, y: GROUND_Y - 10, w: 110, h: 45, skew: 0, role: 'player' },
    ],
    playerStart: { x: 300, y: GROUND_Y },
    exitX: null,
    type: 'standOn',
  },
  {
    target: '明',
    reading: 'aka(rui)',
    meaning: 'bright',
    hint: 'Сложи свет: 日 (солнце) и 月 (луна)',
    sub: 'sun + moon = brightness',
    components: [
      { ch: '日', x: 1370, y: 720, size: 90 },
      { ch: '月', x: 1430, y: 800, size: 90 },
    ],
    slots: [
      { ch: '日', x: 700, y: 800, w: 140, h: 65, skew: 12 },
      { ch: '月', x: 880, y: 800, w: 140, h: 65, skew: 12 },
    ],
    playerStart: { x: 320, y: GROUND_Y },
    exitX: null,
    type: 'assemble',
  },
];

// ---------------------------------------------------------------
// State
// ---------------------------------------------------------------
const state = {
  scene: 'title',
  levelIndex: 0,
  player: {
    x: 0, y: 0, fx: 0, fy: 0,
    face: 'neutral', facing: 1, bob: 0, walkT: 0, moving: false,
    intoPortal: 0,
  },
  components: [],
  slots: [],
  dragging: null,
  hoverSlot: null,
  solved: false,
  portal: { open: false, t: 0 },
  materializeT: 0,
  envFlourish: 0,
  introT: 0,
};

const hintEl = document.getElementById('hint');
const goalEl = document.getElementById('goal');
const titleOverlay = document.getElementById('title-overlay');
const startBtn = document.getElementById('start-btn');
const hudEl = document.getElementById('hud');
const inkFadeEl = document.getElementById('ink-fade');

function setHint(text) {
  hintEl.textContent = text;
  hintEl.classList.add('visible');
  clearTimeout(hintEl._t);
  hintEl._t = setTimeout(() => hintEl.classList.remove('visible'), 6000);
}
function setGoal(ch, reading) {
  goalEl.innerHTML = `${ch}<small>${reading}</small>`;
  goalEl.classList.add('visible');
}
function hideGoal() { goalEl.classList.remove('visible'); }
function inkFade(on) { inkFadeEl.classList[on ? 'add' : 'remove']('active'); }

function loadLevel(idx) {
  const lv = LEVELS[idx];
  if (!lv) {
    state.scene = 'epilogue';
    showEpilogue();
    return;
  }
  state.levelIndex = idx;
  state.components = lv.components.map((c, i) => ({
    id: 'c' + i,
    ch: c.ch,
    x: c.x, y: c.y,
    homeX: c.x, homeY: c.y,
    size: c.size,
    snappedTo: null,
    fixed: !!c.fixed,
    opacity: 0,
    spawnT: 0,
    offsetX: 0, offsetY: 0,
  }));
  state.slots = lv.slots.map((s, i) => ({
    id: 's' + i,
    ch: s.ch,
    x: s.x, y: s.y,
    w: s.w, h: s.h, skew: s.skew || 0,
    role: s.role || 'kanji',
    occupiedBy: null,
    opacity: 0,
  }));
  state.player.x = lv.playerStart.x;
  state.player.y = lv.playerStart.y;
  state.player.fx = lv.playerStart.x;
  state.player.fy = lv.playerStart.y;
  state.player.face = 'neutral';
  state.player.facing = 1;
  state.player.intoPortal = 0;
  state.solved = false;
  state.portal = { open: false, t: 0 };
  state.materializeT = 0;
  state.envFlourish = 0;
  state.introT = 0;
  state.scene = 'playing';

  setGoal(lv.target, lv.reading + ' — ' + lv.meaning);
  setTimeout(() => setHint(lv.hint), 400);
}

function checkSolution() {
  if (state.solved) return;
  const lv = LEVELS[state.levelIndex];
  if (lv.type === 'standOn') {
    const playerSlot = state.slots.find(s => s.role === 'player');
    if (!playerSlot) return;
    if (Math.abs(state.player.x - playerSlot.x) < 60) triggerSolve();
    return;
  }
  const filled = state.slots.every(s => {
    if (s.role === 'player') return true;
    if (!s.occupiedBy) return false;
    const c = state.components.find(x => x.id === s.occupiedBy);
    return c && c.ch === s.ch;
  });
  if (filled) triggerSolve();
}

function triggerSolve() {
  state.solved = true;
  state.player.face = 'happy';
  const lv = LEVELS[state.levelIndex];
  for (const s of state.slots) {
    if (s.occupiedBy || s.role === 'player') spawnSplash(s.x, s.y, 16, 1.4);
  }
  setHint(lv.target + ' — ' + lv.reading);

  if (lv.type === 'walkthrough') {
    setTimeout(() => {
      state.portal.open = true;
      state.portal.t = 0;
      setHint('идите вправо → войдите в лес');
    }, 1100);
  } else {
    setTimeout(() => {
      state.scene = 'materialize';
      state.materializeT = 0;
    }, 1100);
  }
}

function nextLevel() {
  inkFade(true);
  setTimeout(() => {
    loadLevel(state.levelIndex + 1);
    setTimeout(() => inkFade(false), 200);
  }, 700);
}

function showEpilogue() {
  hudEl.classList.remove('visible');
  hideGoal();
  setHint('心 — heart of the matter');
}

// ---------------------------------------------------------------
// Input
// ---------------------------------------------------------------
const mouse = { x: 0, y: 0 };
const keys = {};

function getWorldPos(e) {
  let sx, sy;
  if (e.touches && e.touches[0]) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }
  else if (e.changedTouches && e.changedTouches[0]) { sx = e.changedTouches[0].clientX; sy = e.changedTouches[0].clientY; }
  else { sx = e.clientX; sy = e.clientY; }
  return screenToWorld(sx, sy);
}

function hitComponent(wx, wy) {
  for (let i = state.components.length - 1; i >= 0; i--) {
    const c = state.components[i];
    if (c.fixed) continue;
    if (Math.abs(wx - c.x) < c.size * 0.6 && Math.abs(wy - c.y) < c.size * 0.6) return c;
  }
  return null;
}

function onPointerDown(e) {
  if (state.scene !== 'playing') return;
  const p = getWorldPos(e);
  mouse.x = p.x; mouse.y = p.y;
  const hit = hitComponent(p.x, p.y);
  if (hit) {
    for (const s of state.slots) if (s.occupiedBy === hit.id) s.occupiedBy = null;
    hit.snappedTo = null;
    state.dragging = hit;
    hit.offsetX = p.x - hit.x;
    hit.offsetY = p.y - hit.y;
    const idx = state.components.indexOf(hit);
    state.components.splice(idx, 1);
    state.components.push(hit);
    state.player.face = 'thinking';
  }
}

function onPointerMove(e) {
  const p = getWorldPos(e);
  mouse.x = p.x; mouse.y = p.y;
  if (state.dragging) {
    state.dragging.x = p.x - state.dragging.offsetX;
    state.dragging.y = p.y - state.dragging.offsetY;
    let nearest = null, nd = 110;
    for (const s of state.slots) {
      if (s.ch !== state.dragging.ch) continue;
      if (s.occupiedBy && s.occupiedBy !== state.dragging.id) continue;
      const d = dist(p.x, p.y, s.x, s.y);
      if (d < nd) { nd = d; nearest = s; }
    }
    state.hoverSlot = nearest;
  }
}

function onPointerUp() {
  if (state.dragging) {
    if (state.hoverSlot) {
      state.dragging.snappedTo = state.hoverSlot.id;
      state.hoverSlot.occupiedBy = state.dragging.id;
      spawnSplash(state.hoverSlot.x, state.hoverSlot.y, 12, 1);
    }
    state.dragging = null;
    state.hoverSlot = null;
    state.player.face = state.solved ? 'happy' : 'neutral';
    checkSolution();
  }
}

canvas.addEventListener('mousedown', onPointerDown);
window.addEventListener('mousemove', onPointerMove);
window.addEventListener('mouseup', onPointerUp);
canvas.addEventListener('touchstart', (e) => { e.preventDefault(); onPointerDown(e); }, { passive: false });
canvas.addEventListener('touchmove', (e) => { e.preventDefault(); onPointerMove(e); }, { passive: false });
canvas.addEventListener('touchend', (e) => { e.preventDefault(); onPointerUp(); }, { passive: false });

window.addEventListener('keydown', (e) => { keys[e.key.toLowerCase()] = true; });
window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

document.getElementById('reset-btn').addEventListener('click', () => loadLevel(state.levelIndex));
document.getElementById('skip-btn').addEventListener('click', () => {
  if (state.scene === 'playing' || state.scene === 'materialize') nextLevel();
});

startBtn.addEventListener('click', () => {
  titleOverlay.classList.remove('visible');
  hudEl.classList.add('visible');
  loadLevel(0);
});

// ---------------------------------------------------------------
// Update
// ---------------------------------------------------------------
function updatePlayer(dt) {
  if (state.scene !== 'playing') {
    state.player.moving = false;
    state.player.bob *= 0.85;
    return;
  }
  const lv = LEVELS[state.levelIndex];

  // walking-into-portal sequence: auto-walk right
  if (lv.type === 'walkthrough' && state.portal.open && state.player.intoPortal > 0) {
    state.player.x += 0.32 * dt;
    state.player.facing = 1;
    state.player.moving = true;
    state.player.walkT += dt * 0.012;
    state.player.bob = Math.sin(state.player.walkT) * 2;
    state.player.intoPortal = Math.min(1, state.player.intoPortal + dt * 0.0015);
    if (state.player.x > VANISH_X + 40) {
      state.scene = 'transition';
      setTimeout(() => nextLevel(), 500);
    }
    state.player.fx = lerp(state.player.fx, state.player.x, 0.3);
    return;
  }

  // free movement
  let dx = 0;
  if (keys['arrowleft'] || keys['a']) dx -= 1;
  if (keys['arrowright'] || keys['d']) dx += 1;

  if (dx !== 0) {
    state.player.x += dx * 0.32 * dt;
    state.player.facing = dx > 0 ? 1 : -1;
    state.player.moving = true;
    state.player.walkT += dt * 0.012;
    state.player.bob = Math.sin(state.player.walkT) * 2;
  } else {
    state.player.moving = false;
    state.player.bob *= 0.85;
  }

  // bounds — allow walking past the playable area once the portal is open
  const allowExit = lv.type === 'walkthrough' && state.portal.open;
  state.player.x = clamp(state.player.x, 240, allowExit ? 2000 : 1380);

  state.player.fx = lerp(state.player.fx, state.player.x, 0.3);
  state.player.fy = state.player.y;

  if (!state.solved) checkSolution();

  // detect walking into open portal — start auto-walk sequence
  if (allowExit && state.player.x >= VANISH_X - 90 && state.player.intoPortal === 0) {
    state.player.intoPortal = 0.01;
    state.player.face = 'surprised';
  }
}

function update(dt) {
  updateParticles(dt);
  updateSplashes(dt);

  for (const c of state.components) {
    c.spawnT = Math.min(1, c.spawnT + dt * 0.002);
    c.opacity = easeOut(c.spawnT);
    if (c.snappedTo && state.dragging !== c) {
      const slot = state.slots.find(s => s.id === c.snappedTo);
      if (slot) {
        c.x = lerp(c.x, slot.x, 0.22);
        c.y = lerp(c.y, slot.y - slot.h * 0.2, 0.22);
      }
    }
  }
  for (const s of state.slots) s.opacity = Math.min(1, s.opacity + dt * 0.002);

  if (state.scene === 'playing') {
    updatePlayer(dt);
    state.introT = Math.min(1, state.introT + dt * 0.0007);
    if (state.portal.open) state.portal.t = Math.min(1, state.portal.t + dt * 0.0014);
  } else if (state.scene === 'materialize') {
    state.materializeT += dt * 0.0007;
    if (state.materializeT > 1.6) state.envFlourish = Math.min(1, state.envFlourish + dt * 0.001);
    if (state.materializeT > 3.6) nextLevel();
  }
}

// ---------------------------------------------------------------
// Render
// ---------------------------------------------------------------
function drawPortal() {
  if (!state.portal.open) return;
  const t = state.portal.t;
  const cx = VANISH_X, cy = VANISH_Y + 30;

  ctx.save();
  // pulsing radiance
  const pulse = 0.8 + Math.sin(performance.now() * 0.003) * 0.2;
  const radius = 260 * t * pulse;
  const grad = ctx.createRadialGradient(cx, cy, 5, cx, cy, radius);
  grad.addColorStop(0, `rgba(255,250,220,${0.95 * t})`);
  grad.addColorStop(0.4, `rgba(255,245,200,${0.4 * t})`);
  grad.addColorStop(1, 'rgba(255,245,200,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  // 森 kanji "portal"
  drawKanji('森', cx, cy, 170 * t, t * 0.95);

  // ink ring
  ctx.globalAlpha = t * 0.35;
  ctx.strokeStyle = '#0d0d0d';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, 130 * t, 0, Math.PI * 2);
  ctx.stroke();

  // arrow toward portal
  if (t > 0.6) {
    ctx.globalAlpha = (t - 0.6) * 2 * (0.5 + Math.sin(performance.now() * 0.006) * 0.5);
    ctx.fillStyle = '#0d0d0d';
    ctx.font = 'bold 48px serif';
    ctx.textAlign = 'center';
    ctx.fillText('→', cx - 280, cy);
  }
  ctx.restore();
}

function renderMaterialization() {
  const lv = LEVELS[state.levelIndex];
  const t = state.materializeT;
  let cx = 0, cy = 0, n = 0;
  for (const s of state.slots) {
    if (s.role === 'player') {
      cx += s.x; cy += s.y - 90; n++;
    } else {
      cx += s.x; cy += s.y; n++;
    }
  }
  if (n) { cx /= n; cy /= n; } else { cx = REF_W / 2; cy = REF_H / 2; }
  const ease = easeInOut(clamp(t, 0, 1));
  const size = lerp(150, 580, ease);
  const alpha = t < 1 ? ease : Math.max(0, 1 - (t - 1.4) * 1.2);
  drawKanji(lv.target, cx, cy, size, alpha);

  // ring
  ctx.save();
  ctx.globalAlpha = alpha * 0.3;
  ctx.strokeStyle = '#0d0d0d';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.55, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);

  // apply scaling transform — REF_W x REF_H drawing space, centered
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(scl, scl);

  // back-to-front:
  drawForestBackdrop();
  drawMidTrees();
  drawPath();

  if (state.levelIndex === 0) drawDoorway();

  // slots
  for (const s of state.slots) drawSlot(s);

  // foreground grass (covers slot fronts gently)
  drawGrass();

  // components + player (sort by y so closer ones overlap further)
  const renderables = [];
  for (const c of state.components) renderables.push({ type: 'cube', obj: c, y: c.y });
  renderables.push({ type: 'player', y: state.player.fy });
  renderables.sort((a, b) => a.y - b.y);
  for (const r of renderables) {
    if (r.type === 'cube') {
      drawCube(r.obj, state.dragging === r.obj);
    } else {
      drawChibi(state.player.fx, state.player.fy, 1, state.player.face, state.player.facing, state.player.bob);
    }
  }

  // foreground bokeh plants (closest to camera)
  drawSidePlants();

  // portal effect (in front of path, behind UI)
  drawPortal();

  // particles & splashes
  renderParticles();
  renderSplashes();

  if (state.scene === 'materialize') renderMaterialization();

  // intro flavor text at the bottom
  const lv = LEVELS[state.levelIndex];
  if (lv && state.scene === 'playing' && state.introT < 0.95) {
    ctx.save();
    ctx.globalAlpha = 1 - state.introT;
    ctx.font = 'italic 22px "Klee One", serif';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.textAlign = 'center';
    ctx.fillText(lv.sub, REF_W / 2, REF_H - 24);
    ctx.restore();
  }

  ctx.restore();
}

// ---------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------
let lastTime = 0;
function loop(now) {
  const dt = Math.min(50, now - lastTime || 16);
  lastTime = now;
  update(dt);
  render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
for (let i = 0; i < 12; i++) spawnAmbient();

})();
