// Canvas rendering for Emberdeep: lantern-lit cavern, fog of war, side map,
// compass, HUD, title and escape screens. All art is drawn shapes.
ED.render = (() => {
const { keyOf } = ED.maze;
const VIEW_W = 1280;
const VIEW_H = 480;
const MAZE_X = 14;
const MAZE_Y = 50;
const MAZE_W = 886;
const MAZE_H = 382;
const PANEL_X = 912;

function tileHash(x, y) {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = Math.imul(h ^ (h >> 13), 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function mazeLayout(level) {
  const tile = Math.min(MAZE_W / level.w, MAZE_H / level.h);
  return {
    tile,
    ox: MAZE_X + (MAZE_W - tile * level.w) / 2,
    oy: MAZE_Y + (MAZE_H - tile * level.h) / 2,
  };
}

function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBackdrop(ctx) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#171233');
  grad.addColorStop(0.55, '#0d0a24');
  grad.addColorStop(1, '#07051a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Distant crystal sparkles in the cavern dark.
  for (let i = 0; i < 90; i++) {
    const x = tileHash(i, 7) * VIEW_W;
    const y = tileHash(i, 13) * VIEW_H;
    const c = ['#7dd3fc', '#c084fc', '#fbbf24'][i % 3];
    ctx.globalAlpha = 0.12 + tileHash(i, 21) * 0.3;
    ctx.fillStyle = c;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;
}

function drawWallTile(ctx, px, py, tile, x, y) {
  const h = tileHash(x, y);
  const shade = 0.82 + h * 0.36;
  ctx.fillStyle = 'rgb(' + Math.round(96 * shade) + ',' + Math.round(78 * shade) + ',' + Math.round(152 * shade) + ')';
  ctx.fillRect(px, py, tile + 0.5, tile + 0.5);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fillRect(px, py, tile, Math.max(2, tile * 0.14));
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(px, py + tile * 0.82, tile, tile * 0.18);
  // Glowing crystal cluster in some walls.
  if (h > 0.62) {
    const cx = px + tile * (0.3 + h * 0.4);
    const cy = py + tile * 0.62;
    const s = tile * 0.3;
    const colors = ['#38bdf8', '#e879f9', '#34d399'];
    ctx.fillStyle = colors[Math.floor(h * 97) % 3];
    ctx.beginPath();
    ctx.moveTo(cx, cy - s);
    ctx.lineTo(cx + s * 0.42, cy);
    ctx.lineTo(cx, cy + s * 0.5);
    ctx.lineTo(cx - s * 0.42, cy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(cx - 1, cy - s * 0.55, 2, s * 0.5);
  }
}

function drawFloorTile(ctx, px, py, tile, x, y) {
  const h = tileHash(x + 40, y + 9);
  ctx.fillStyle = (x + y) % 2 ? '#37306e' : '#413a82';
  ctx.fillRect(px, py, tile + 0.5, tile + 0.5);
  if (h > 0.8) {
    ctx.fillStyle = 'rgba(251,191,36,0.20)';
    ctx.beginPath();
    ctx.arc(px + tile * h, py + tile * (1 - h), Math.max(1.4, tile * 0.06), 0, 6.29);
    ctx.fill();
  }
}

function drawGem(ctx, cx, cy, s, hue, now) {
  const bob = Math.sin(now / 380 + cx) * s * 0.12;
  const colors = ['#22d3ee', '#f472b6', '#a3e635'];
  ctx.save();
  ctx.shadowColor = colors[hue];
  ctx.shadowBlur = 12;
  ctx.fillStyle = colors[hue];
  ctx.beginPath();
  ctx.moveTo(cx, cy - s + bob);
  ctx.lineTo(cx + s * 0.72, cy + bob);
  ctx.lineTo(cx, cy + s + bob);
  ctx.lineTo(cx - s * 0.72, cy + bob);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillRect(cx - 1.5, cy - s * 0.5 + bob, 3, 3);
}

function drawKey(ctx, cx, cy, s, now) {
  const bob = Math.sin(now / 300 + cy) * s * 0.14;
  ctx.save();
  ctx.shadowColor = '#fbbf24';
  ctx.shadowBlur = 14;
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = Math.max(2.4, s * 0.3);
  ctx.beginPath();
  ctx.arc(cx - s * 0.45, cy + bob, s * 0.52, 0, 6.29);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy + bob);
  ctx.lineTo(cx + s * 1.25, cy + bob);
  ctx.moveTo(cx + s * 0.85, cy + bob);
  ctx.lineTo(cx + s * 0.85, cy + s * 0.55 + bob);
  ctx.moveTo(cx + s * 1.25, cy + bob);
  ctx.lineTo(cx + s * 1.25, cy + s * 0.7 + bob);
  ctx.stroke();
  ctx.restore();
}

function drawGate(ctx, px, py, tile, gate) {
  ctx.fillStyle = gate.open ? 'rgba(120,90,40,0.35)' : '#78350f';
  ctx.fillRect(px + 1, py + 1, tile - 2, tile - 2);
  ctx.strokeStyle = gate.open ? 'rgba(251,191,36,0.35)' : '#f59e0b';
  ctx.lineWidth = Math.max(2, tile * 0.1);
  for (let i = 0; i < 3; i++) {
    const bx = px + tile * (0.24 + i * 0.26);
    ctx.beginPath();
    ctx.moveTo(bx, py + 2);
    ctx.lineTo(bx, py + tile - 2);
    ctx.stroke();
  }
  if (!gate.open) {
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(px + tile / 2, py + tile / 2, tile * 0.17, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = '#78350f';
    ctx.fillRect(px + tile / 2 - 1.5, py + tile / 2 - 1, 3, tile * 0.16);
  }
}

function drawExit(ctx, px, py, tile, now) {
  const pulse = 0.75 + Math.sin(now / 260) * 0.25;
  ctx.save();
  ctx.shadowColor = '#f59e0b';
  ctx.shadowBlur = 22 * pulse;
  ctx.fillStyle = '#f59e0b';
  roundRect(ctx, px - 2, py - tile * 0.28, tile + 4, tile * 1.28, tile * 0.32);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#451a03';
  roundRect(ctx, px + tile * 0.14, py - tile * 0.1, tile * 0.72, tile * 1.1, tile * 0.26);
  ctx.fill();
  ctx.fillStyle = '#fde68a';
  ctx.font = '900 ' + Math.max(9, tile * 0.42) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EXIT', px + tile / 2, py - tile * 0.38);
  // Star beacon above the gate.
  const sx = px + tile / 2;
  const sy = py - tile * 0.78;
  const r = tile * 0.3;
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const ang = -Math.PI / 2 + i * Math.PI / 5;
    const rad = i % 2 ? r * 0.45 : r;
    const vx = sx + Math.cos(ang) * rad;
    const vy = sy + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
  }
  ctx.closePath();
  ctx.fill();
}

function drawTorch(ctx, cx, cy, tile, now, lit) {
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = Math.max(2, tile * 0.12);
  ctx.beginPath();
  ctx.moveTo(cx, cy + tile * 0.34);
  ctx.lineTo(cx, cy - tile * 0.05);
  ctx.stroke();
  const flick = Math.sin(now / 90 + cx) * tile * 0.05;
  ctx.save();
  ctx.shadowColor = '#fb923c';
  ctx.shadowBlur = lit ? 18 : 6;
  ctx.fillStyle = lit ? '#fb923c' : '#78716c';
  ctx.beginPath();
  ctx.moveTo(cx, cy - tile * 0.42 + flick);
  ctx.quadraticCurveTo(cx + tile * 0.2, cy - tile * 0.08, cx, cy + tile * 0.02);
  ctx.quadraticCurveTo(cx - tile * 0.2, cy - tile * 0.08, cx, cy - tile * 0.42 + flick);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.arc(cx, cy - tile * 0.14, tile * 0.07, 0, 6.29);
  ctx.fill();
}

function drawSentry(ctx, cx, cy, tile, now, phase) {
  const hover = Math.sin(now / 240 + phase) * tile * 0.06;
  ctx.save();
  ctx.shadowColor = '#ef4444';
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#1e1b3a';
  ctx.beginPath();
  ctx.arc(cx, cy - tile * 0.08 + hover, tile * 0.34, Math.PI, 0);
  ctx.lineTo(cx + tile * 0.34, cy + tile * 0.36 + hover);
  ctx.lineTo(cx + tile * 0.16, cy + tile * 0.2 + hover);
  ctx.lineTo(cx, cy + tile * 0.36 + hover);
  ctx.lineTo(cx - tile * 0.16, cy + tile * 0.2 + hover);
  ctx.lineTo(cx - tile * 0.34, cy + tile * 0.36 + hover);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#7c3aed';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#f87171';
  ctx.beginPath();
  ctx.arc(cx - tile * 0.13, cy - tile * 0.1 + hover, tile * 0.07, 0, 6.29);
  ctx.arc(cx + tile * 0.13, cy - tile * 0.1 + hover, tile * 0.07, 0, 6.29);
  ctx.fill();
}

function drawPlayer(ctx, cx, cy, tile, now, facing) {
  const bob = Math.sin(now / 160) * tile * 0.03;
  // Lantern glow halo.
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, tile * 2.1);
  glow.addColorStop(0, 'rgba(253,224,171,0.55)');
  glow.addColorStop(1, 'rgba(253,224,171,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, tile * 2.1, 0, 6.29);
  ctx.fill();
  // Cloaked lantern keeper.
  ctx.fillStyle = '#0f766e';
  ctx.beginPath();
  ctx.arc(cx, cy - tile * 0.12 + bob, tile * 0.3, Math.PI, 0);
  ctx.lineTo(cx + tile * 0.3, cy + tile * 0.38 + bob);
  ctx.lineTo(cx - tile * 0.3, cy + tile * 0.38 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fcd9b8';
  ctx.beginPath();
  ctx.arc(cx, cy - tile * 0.16 + bob, tile * 0.17, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = '#134e4a';
  ctx.beginPath();
  ctx.arc(cx, cy - tile * 0.24 + bob, tile * 0.19, Math.PI, 0);
  ctx.fill();
  // Lantern held toward facing.
  const lx = cx + facing[0] * tile * 0.42;
  const ly = cy + tile * 0.08 + bob;
  ctx.save();
  ctx.shadowColor = '#fbbf24';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#fde68a';
  roundRect(ctx, lx - tile * 0.13, ly - tile * 0.16, tile * 0.26, tile * 0.34, 3);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 2;
  ctx.strokeRect(lx - tile * 0.13, ly - tile * 0.16, tile * 0.26, tile * 0.34);
}

// Tall crystal formations filling the cavern margins beside the maze.
function drawMarginCrystals(ctx, ox, oy, tile, level, now) {
  const spots = [
    [MAZE_X + 34, oy + tile * level.h - 6, 120, '#38bdf8'],
    [MAZE_X + 78, oy + tile * level.h - 6, 78, '#e879f9'],
    [MAZE_X + 52, oy + 96, 64, '#34d399'],
    [MAZE_X + MAZE_W - 34, oy + tile * level.h - 6, 132, '#a78bfa'],
    [MAZE_X + MAZE_W - 80, oy + tile * level.h - 6, 84, '#38bdf8'],
    [MAZE_X + MAZE_W - 54, oy + 90, 70, '#fbbf24'],
  ];
  for (const [cx, base, height, color] of spots) {
    if (cx > ox - 26 && cx < ox + tile * level.w + 26) continue;
    const sway = Math.sin(now / 900 + cx) * 2;
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 18;
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(cx + sway, base - height);
    ctx.lineTo(cx + height * 0.22, base);
    ctx.lineTo(cx - height * 0.22, base);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.moveTo(cx + sway, base - height);
    ctx.lineTo(cx + height * 0.07, base);
    ctx.lineTo(cx - height * 0.05, base);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawMaze(ctx, state, now) {
  const { level } = state;
  const { tile, ox, oy } = mazeLayout(level);
  ctx.fillStyle = 'rgba(5,3,18,0.72)';
  roundRect(ctx, MAZE_X - 4, MAZE_Y - 4, MAZE_W + 8, MAZE_H + 8, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(167,139,250,0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();
  drawMarginCrystals(ctx, ox, oy, tile, level, now);

  for (let y = 0; y < level.h; y++) {
    for (let x = 0; x < level.w; x++) {
      const px = ox + x * tile;
      const py = oy + y * tile;
      if (level.grid[y][x] === 1) drawWallTile(ctx, px, py, tile, x, y);
      else drawFloorTile(ctx, px, py, tile, x, y);
    }
  }
  for (const [tx, ty] of level.torches) {
    const lit = state.checkpoint[0] === tx && state.checkpoint[1] === ty;
    drawTorch(ctx, ox + (tx + 0.5) * tile, oy + (ty + 0.5) * tile, tile, now, lit);
  }
  for (const gem of level.gems) {
    if (!gem.got) drawGem(ctx, ox + (gem.x + 0.5) * tile, oy + (gem.y + 0.5) * tile, tile * 0.26, gem.hue, now);
  }
  for (const k of level.keys) {
    if (!k.got) drawKey(ctx, ox + (k.x + 0.5) * tile, oy + (k.y + 0.5) * tile, tile * 0.3, now);
  }
  for (const g of level.gates) drawGate(ctx, ox + g.x * tile, oy + g.y * tile, tile, g);
  drawExit(ctx, ox + level.exit[0] * tile, oy + level.exit[1] * tile, tile, now);

  // Click-to-pathfind route dots.
  if (state.clickPath && state.clickPath.length) {
    ctx.fillStyle = 'rgba(125,211,252,0.95)';
    for (const [x, y] of state.clickPath) {
      ctx.beginPath();
      ctx.arc(ox + (x + 0.5) * tile, oy + (y + 0.5) * tile, Math.max(2.4, tile * 0.1), 0, 6.29);
      ctx.fill();
    }
  }
  for (const s of level.sentries) {
    drawSentry(ctx, ox + s.x * tile, oy + s.y * tile, tile, now, s.phase);
  }
  drawPlayer(ctx, ox + state.player.x * tile, oy + state.player.y * tile, tile, now, state.facing);

  // Fog of war: lantern radius bright, explored memory dim, unknown dark.
  if (!state.revealAll) {
    const flicker = Math.sin(now / 130) * 0.12;
    const radius = 3.7 + flicker;
    for (let y = 0; y < level.h; y++) {
      for (let x = 0; x < level.w; x++) {
        const d = Math.hypot(x + 0.5 - state.player.x, y + 0.5 - state.player.y);
        let alpha;
        if (d <= radius) alpha = Math.max(0, (d / radius - 0.55)) * 0.55;
        else alpha = state.explored.has(keyOf(x, y)) ? 0.34 : 0.8;
        if (alpha > 0.01) {
          ctx.fillStyle = 'rgba(4,2,14,' + alpha.toFixed(3) + ')';
          ctx.fillRect(ox + x * tile - 0.5, oy + y * tile - 0.5, tile + 1, tile + 1);
        }
      }
    }
    // Warm lantern tint over the bright circle.
    const px = ox + state.player.x * tile;
    const py = oy + state.player.y * tile;
    const warm = ctx.createRadialGradient(px, py, tile * 0.4, px, py, tile * radius);
    warm.addColorStop(0, 'rgba(251,191,36,0.16)');
    warm.addColorStop(1, 'rgba(251,191,36,0)');
    ctx.fillStyle = warm;
    ctx.beginPath();
    ctx.arc(px, py, tile * radius, 0, 6.29);
    ctx.fill();
  }
}

function drawHud(ctx, state) {
  ctx.fillStyle = 'rgba(10,6,30,0.88)';
  roundRect(ctx, 10, 6, VIEW_W - 20, 38, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(251,191,36,0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const gemsGot = state.level.gems.filter((g) => g.got).length;
  const items = [
    ['TIME', formatTime(state.time), '#fde68a'],
    ['STEPS', String(state.steps), '#e0e7ff'],
    ['GEMS', gemsGot + '/' + state.level.gems.length, '#67e8f9'],
    ['KEYS', String(state.keysHeld), '#fbbf24'],
    ['PAR', formatTime(state.level.par), '#a7f3d0'],
  ];
  ctx.textAlign = 'left';
  let x = 26;
  for (const [label, value, color] of items) {
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.fillStyle = '#a5b4fc';
    ctx.fillText(label, x, 31);
    const lw = ctx.measureText(label).width;
    ctx.font = '900 22px system-ui, sans-serif';
    ctx.fillStyle = color;
    ctx.fillText(value, x + lw + 8, 32);
    x += lw + ctx.measureText(value).width + 42;
  }
  ctx.textAlign = 'right';
  ctx.font = '900 19px system-ui, sans-serif';
  ctx.fillStyle = '#f5d0fe';
  ctx.fillText(state.level.spec.name.toUpperCase(), VIEW_W - 26, 31);
  ctx.textAlign = 'left';
}

function drawMapPanel(ctx, state, now) {
  const { level } = state;
  const px = PANEL_X;
  const pw = VIEW_W - PANEL_X - 12;
  ctx.fillStyle = 'rgba(12,8,34,0.92)';
  roundRect(ctx, px, MAZE_Y - 4, pw, MAZE_H + 8, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(167,139,250,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#fde68a';
  ctx.font = '900 17px system-ui, sans-serif';
  ctx.fillText('CAVERN MAP', px + 16, MAZE_Y + 22);
  const pct = Math.round(100 * state.exploredFloor / level.floorCount);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#67e8f9';
  ctx.font = '900 20px system-ui, sans-serif';
  ctx.fillText(pct + '% explored', px + pw - 16, MAZE_Y + 22);
  ctx.textAlign = 'left';

  // The map itself: only explored tiles are inked in.
  const mapW = pw - 32;
  const mapH = 196;
  const mt = Math.min(mapW / level.w, mapH / level.h);
  const mx = px + (pw - mt * level.w) / 2;
  const my = MAZE_Y + 34;
  ctx.fillStyle = '#08051c';
  roundRect(ctx, mx - 6, my - 6, mt * level.w + 12, mt * level.h + 12, 8);
  ctx.fill();
  for (let y = 0; y < level.h; y++) {
    for (let x = 0; x < level.w; x++) {
      if (!state.revealAll && !state.explored.has(keyOf(x, y))) continue;
      ctx.fillStyle = level.grid[y][x] === 1 ? '#4c3a8f' : '#c7d2fe';
      ctx.fillRect(mx + x * mt, my + y * mt, mt - 0.6, mt - 0.6);
    }
  }
  for (const g of level.gates) {
    if (state.revealAll || state.explored.has(keyOf(g.x, g.y))) {
      ctx.fillStyle = g.open ? '#86efac' : '#f59e0b';
      ctx.fillRect(mx + g.x * mt - 1, my + g.y * mt - 1, mt + 2, mt + 2);
    }
  }
  for (const k of level.keys) {
    if (!k.got && (state.revealAll || state.explored.has(keyOf(k.x, k.y)))) {
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(mx + (k.x + 0.5) * mt, my + (k.y + 0.5) * mt, Math.max(3, mt * 0.42), 0, 6.29);
      ctx.fill();
    }
  }
  if (state.exitSeen || state.revealAll) {
    const sx = mx + (level.exit[0] + 0.5) * mt;
    const sy = my + (level.exit[1] + 0.5) * mt;
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(6, mt * 0.75), 0, 6.29);
    ctx.fill();
    ctx.fillStyle = '#451a03';
    ctx.font = '900 ' + Math.max(10, mt * 0.95) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('★', sx, sy + Math.max(4, mt * 0.36));
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fbbf24';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.fillText('★ EXIT found', px + 16, my + mt * level.h + 26);
  } else {
    ctx.fillStyle = '#a5b4fc';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.fillText('★ EXIT not seen yet — follow the compass', px + 16, my + mt * level.h + 26);
  }
  // Player dot with white ring.
  ctx.fillStyle = '#2dd4bf';
  ctx.beginPath();
  ctx.arc(mx + state.player.x * mt, my + state.player.y * mt, Math.max(4.5, mt * 0.5), 0, 6.29);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Compass to the exit.
  const cy = MAZE_Y + 292;
  const cx = px + 52;
  ctx.fillStyle = '#1e1b4b';
  ctx.beginPath();
  ctx.arc(cx, cy, 34, 0, 6.29);
  ctx.fill();
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  const dx = level.exit[0] + 0.5 - state.player.x;
  const dy = level.exit[1] + 0.5 - state.player.y;
  const ang = Math.atan2(dy, dx);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(ang);
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.moveTo(26, 0);
  ctx.lineTo(-8, -9);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-8, 9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#fde68a';
  ctx.font = '900 15px system-ui, sans-serif';
  ctx.fillText('EXIT COMPASS', px + 100, cy - 12);
  ctx.fillStyle = '#e0e7ff';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText(Math.round(Math.hypot(dx, dy)) + ' tiles away', px + 100, cy + 10);
  ctx.fillStyle = state.keysHeld > 0 ? '#fbbf24' : '#a5b4fc';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillText(state.keysHeld > 0 ? 'Key in hand — gates will open' : 'Find a gold key for locked gates', px + 100, cy + 30);

  // Sprint stamina.
  const sy2 = cy + 52;
  ctx.fillStyle = '#a5b4fc';
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.fillText('SPRINT (SHIFT)', px + 16, sy2);
  ctx.fillStyle = '#1e1b4b';
  roundRect(ctx, px + 16, sy2 + 6, pw - 32, 12, 6);
  ctx.fill();
  ctx.fillStyle = state.stamina > 0.25 ? '#34d399' : '#f87171';
  roundRect(ctx, px + 16, sy2 + 6, (pw - 32) * Math.max(0, Math.min(1, state.stamina)), 12, 6);
  ctx.fill();

  if (state.message) {
    ctx.fillStyle = '#fef3c7';
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.fillText(state.message, px + 16, sy2 + 40);
  }
}

function drawFooter(ctx, state) {
  ctx.fillStyle = 'rgba(10,6,30,0.9)';
  roundRect(ctx, 10, VIEW_H - 40, VIEW_W - 20, 32, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(167,139,250,0.4)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillStyle = '#e0e7ff';
  ctx.textAlign = 'center';
  ctx.fillText(
    'WASD / Arrows move  ·  Click a tile to pathfind  ·  SHIFT sprint  ·  Gold key opens amber gate  ·  Sentry catch = +10s  ·  M mute  ·  R restart',
    VIEW_W / 2, VIEW_H - 18);
  ctx.textAlign = 'left';
}

function drawTitle(ctx, state, now) {
  ctx.fillStyle = 'rgba(6,3,22,0.38)';
  ctx.fillRect(0, 44, 900, VIEW_H - 84);
  ctx.textAlign = 'center';
  ctx.save();
  ctx.shadowColor = '#f59e0b';
  ctx.shadowBlur = 26;
  ctx.fillStyle = '#fde68a';
  ctx.font = '900 58px Georgia, serif';
  ctx.fillText('EMBERDEEP', 457, 168);
  ctx.restore();
  ctx.fillStyle = '#f5d0fe';
  ctx.font = 'italic 700 27px Georgia, serif';
  ctx.fillText('— The Lantern Maze —', 457, 206);
  ctx.fillStyle = '#e0e7ff';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText('Carry your lantern through the crystal cavern. Find gold keys in dead ends,', 457, 246);
  ctx.fillText('open the amber gates, dodge the sentries, and reach the EXIT gate.', 457, 270);
  ctx.fillStyle = '#67e8f9';
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillText('5 caverns, then the Endless Deep  ·  map fills as you explore  ·  beat par for 3 stars', 457, 300);
  const blink = Math.sin(now / 320) > -0.25;
  if (blink || state.frozen) {
    ctx.fillStyle = '#fbbf24';
    ctx.font = '900 24px system-ui, sans-serif';
    ctx.fillText('▶  PRESS ENTER OR CLICK TO BEGIN', 457, 348);
  }
  ctx.textAlign = 'left';
}

function drawEscaped(ctx, state) {
  ctx.fillStyle = 'rgba(6,3,22,0.45)';
  ctx.fillRect(0, 44, 900, VIEW_H - 84);
  ctx.textAlign = 'center';
  ctx.save();
  ctx.shadowColor = '#34d399';
  ctx.shadowBlur = 24;
  ctx.fillStyle = '#a7f3d0';
  ctx.font = '900 50px Georgia, serif';
  ctx.fillText('YOU ESCAPED!', 457, 140);
  ctx.restore();
  ctx.font = '64px system-ui, sans-serif';
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < state.stars ? '#fde047' : 'rgba(148,163,184,0.4)';
    ctx.fillText('★', 457 + (i - 1) * 84, 212);
  }
  const gemsGot = state.level.gems.filter((g) => g.got).length;
  ctx.font = '900 21px system-ui, sans-serif';
  ctx.fillStyle = '#e0e7ff';
  ctx.fillText(
    'TIME ' + formatTime(state.time) + '  (par ' + formatTime(state.level.par) + ')' +
    '   ·   STEPS ' + state.steps +
    '   ·   GEMS ' + gemsGot + '/' + state.level.gems.length,
    457, 262);
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillStyle = '#67e8f9';
  ctx.fillText(state.level.spec.name + ' cleared' +
    (state.caught ? '  ·  caught ' + state.caught + '× (+10s each)' : '  ·  never caught!'), 457, 294);
  ctx.fillStyle = '#fbbf24';
  ctx.font = '900 23px system-ui, sans-serif';
  ctx.fillText('▶  PRESS ENTER FOR THE NEXT CAVERN', 457, 346);
  ctx.textAlign = 'left';
}

function drawGame(ctx, state, now) {
  drawBackdrop(ctx);
  drawMaze(ctx, state, now);
  drawMapPanel(ctx, state, now);
  drawHud(ctx, state);
  drawFooter(ctx, state);
  if (state.mode === 'title') drawTitle(ctx, state, now);
  if (state.mode === 'escaped') drawEscaped(ctx, state);
}
return { VIEW_W, VIEW_H, mazeLayout, formatTime, drawGame };
})();
