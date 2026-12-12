// Emberdeep — The Lantern Maze: game state, input, sentries, and the loop.
// Keyboard (WASD/arrows, Shift sprint) and mouse (click-to-pathfind) play.
const { buildLevel, findPath, reachableSet, keyOf } = ED.maze;
const { drawGame, mazeLayout, VIEW_W, VIEW_H } = ED.render;
const { sfx, setMuted, isMuted } = ED.audio;
const { hashSeed } = ED.rng;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(location.search);
const baseSeed = params.has('seed') ? hashSeed(params.get('seed')) : (Date.now() % 1000000007);

const state = {
  mode: 'title',
  levelIndex: 0,
  level: null,
  player: { x: 1.5, y: 1.5 },
  facing: [1, 0],
  checkpoint: [1, 1],
  explored: new Set(),
  exploredFloor: 0,
  exitSeen: false,
  revealAll: false,
  frozen: false,
  time: 0,
  steps: 0,
  keysHeld: 0,
  caught: 0,
  stars: 0,
  stamina: 1,
  message: '',
  messageUntil: 0,
  clickPath: [],
};

const keysDown = new Set();
let lastTile = '';
let stepSoundAt = 0;
let lockedSoundAt = 0;

function say(text, now) {
  state.message = text;
  state.messageUntil = now + 3400;
}

function markExplored(cx, cy, radius) {
  const { level } = state;
  for (let y = Math.floor(cy - radius); y <= cy + radius; y++) {
    for (let x = Math.floor(cx - radius); x <= cx + radius; x++) {
      if (x < 0 || y < 0 || x >= level.w || y >= level.h) continue;
      if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= radius + 0.4) {
        const k = keyOf(x, y);
        if (!state.explored.has(k)) {
          state.explored.add(k);
          if (level.grid[y][x] === 0) state.exploredFloor++;
        }
      }
    }
  }
  if (Math.hypot(level.exit[0] + 0.5 - cx, level.exit[1] + 0.5 - cy) <= radius + 0.6) {
    state.exitSeen = true;
  }
}

function startLevel(index) {
  state.levelIndex = index;
  state.level = buildLevel(index, baseSeed + index * 7919);
  state.player = { x: state.level.start[0] + 0.5, y: state.level.start[1] + 0.5 };
  state.facing = [1, 0];
  state.checkpoint = state.level.start.slice();
  state.explored = new Set();
  state.exploredFloor = 0;
  state.exitSeen = false;
  state.revealAll = false;
  state.time = 0;
  state.steps = 0;
  state.keysHeld = 0;
  state.caught = 0;
  state.stars = 0;
  state.stamina = 1;
  state.clickPath = [];
  lastTile = keyOf(state.level.start[0], state.level.start[1]);
  markExplored(state.player.x, state.player.y, 3.7);
}

function gateAt(x, y) {
  return state.level.gates.find((g) => g.x === x && g.y === y && !g.open);
}

function solidAt(x, y) {
  const { level } = state;
  if (x < 0 || y < 0 || x >= level.w || y >= level.h) return true;
  if (level.grid[y][x] === 1) return true;
  return Boolean(gateAt(x, y));
}

function tryMove(dx, dy, now) {
  const r = 0.31;
  const nx = state.player.x + dx;
  const ny = state.player.y + dy;
  const corners = [
    [nx - r, ny - r], [nx + r, ny - r], [nx - r, ny + r], [nx + r, ny + r],
  ];
  for (const [cx, cy] of corners) {
    const tx = Math.floor(cx);
    const ty = Math.floor(cy);
    const gate = gateAt(tx, ty);
    if (gate) {
      if (state.keysHeld > 0) {
        gate.open = true;
        state.keysHeld--;
        sfx.gate();
        say('Amber gate opened with your gold key!', now);
      } else {
        if (now - lockedSoundAt > 700) {
          lockedSoundAt = now;
          sfx.locked();
          say('Locked amber gate — a gold key hides in a dead end.', now);
        }
        return false;
      }
    } else if (solidAt(tx, ty)) {
      return false;
    }
  }
  state.player.x = nx;
  state.player.y = ny;
  return true;
}

function updatePlayer(dt, now) {
  let vx = 0;
  let vy = 0;
  if (keysDown.has('left')) vx -= 1;
  if (keysDown.has('right')) vx += 1;
  if (keysDown.has('up')) vy -= 1;
  if (keysDown.has('down')) vy += 1;
  if (vx || vy) state.clickPath = [];

  const sprinting = (keysDown.has('shift')) && state.stamina > 0.02 && (vx || vy || state.clickPath.length);
  if (sprinting) state.stamina = Math.max(0, state.stamina - dt * 0.34);
  else state.stamina = Math.min(1, state.stamina + dt * 0.22);
  const speed = sprinting ? 5.6 : 3.5;

  if (!vx && !vy && state.clickPath.length) {
    const [tx, ty] = state.clickPath[0];
    const dx = tx + 0.5 - state.player.x;
    const dy = ty + 0.5 - state.player.y;
    if (Math.hypot(dx, dy) < 0.09) state.clickPath.shift();
    else { vx = dx; vy = dy; }
  }
  if (!vx && !vy) return;
  const len = Math.hypot(vx, vy);
  vx = vx / len * speed * dt;
  vy = vy / len * speed * dt;
  if (Math.abs(vx) > Math.abs(vy)) state.facing = [Math.sign(vx), 0];
  else if (vy) state.facing = [0, Math.sign(vy)];
  const moved = tryMove(vx, 0, now) || tryMove(0, vy, now);
  if (moved && now - stepSoundAt > (sprinting ? 190 : 270)) {
    stepSoundAt = now;
    sfx.step();
  }
}

function updatePickups(now) {
  const { level, player } = state;
  const tx = Math.floor(player.x);
  const ty = Math.floor(player.y);
  const here = keyOf(tx, ty);
  if (here !== lastTile) {
    lastTile = here;
    state.steps++;
  }
  markExplored(player.x, player.y, 3.7);
  for (const gem of level.gems) {
    if (!gem.got && Math.hypot(gem.x + 0.5 - player.x, gem.y + 0.5 - player.y) < 0.55) {
      gem.got = true;
      sfx.gem();
      say('Crystal gem collected!', now);
    }
  }
  for (const k of level.keys) {
    if (!k.got && Math.hypot(k.x + 0.5 - player.x, k.y + 0.5 - player.y) < 0.6) {
      k.got = true;
      state.keysHeld++;
      sfx.key();
      say('Gold key found! Take it to an amber gate.', now);
    }
  }
  for (const [tx2, ty2] of level.torches) {
    if (tx === tx2 && ty === ty2 && (state.checkpoint[0] !== tx2 || state.checkpoint[1] !== ty2)) {
      state.checkpoint = [tx2, ty2];
      sfx.torch();
      say('Checkpoint torch lit.', now);
    }
  }
  if (tx === level.exit[0] && ty === level.exit[1] && state.mode === 'play') {
    state.mode = 'escaped';
    const gemsGot = level.gems.filter((g) => g.got).length;
    state.stars = 1;
    if (state.time <= level.par * 1.6) state.stars = 2;
    if (state.time <= level.par && gemsGot >= Math.ceil(level.gems.length / 3)) state.stars = 3;
    sfx.escape();
  }
}

function updateSentries(dt, now) {
  const { level, player } = state;
  const shut = new Set(level.gates.filter((g) => !g.open).map((g) => keyOf(g.x, g.y)));
  for (const s of level.sentries) {
    s.wait -= dt;
    const dist = Math.hypot(s.x - player.x, s.y - player.y);
    if (dist < 0.55 && state.mode === 'play') {
      state.caught++;
      state.time += 10;
      state.player = { x: state.checkpoint[0] + 0.5, y: state.checkpoint[1] + 0.5 };
      state.clickPath = [];
      for (const other of level.sentries) other.wait = Math.max(other.wait, 1.6);
      sfx.caught();
      say('Sentry caught you! +10s — back to the checkpoint torch.', now);
      return;
    }
    if (s.wait > 0) continue;
    // Glide toward the current target tile centre.
    const dx = s.tx + 0.5 - s.x;
    const dy = s.ty + 0.5 - s.y;
    if (Math.hypot(dx, dy) > 0.05) {
      const step = Math.min(Math.hypot(dx, dy), dt * 2.15);
      s.x += dx / Math.hypot(dx, dy) * step;
      s.y += dy / Math.hypot(dx, dy) * step;
      continue;
    }
    // Pick the next tile: hunt the player when near, else patrol.
    let next = null;
    if (dist < 7.5) {
      const path = findPath(level.grid, level.w, level.h, s.tx, s.ty,
        Math.floor(player.x), Math.floor(player.y), shut);
      if (path && path.length > 1) next = path[1];
    }
    if (!next) {
      const options = [[1, 0], [-1, 0], [0, 1], [0, -1]]
        .map(([ox, oy]) => [s.tx + ox, s.ty + oy])
        .filter(([x, y]) => !solidAt(x, y));
      if (options.length) next = options[Math.floor(Math.random() * options.length)];
    }
    if (next) { s.tx = next[0]; s.ty = next[1]; }
    if (dist < 3.2 && Math.random() < dt * 0.8) sfx.alarm();
  }
}

function beginPlay() {
  if (state.mode === 'title') {
    state.mode = 'play';
    sfx.click();
  } else if (state.mode === 'escaped') {
    startLevel(state.levelIndex + 1);
    state.mode = 'play';
    sfx.click();
  }
}

const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ShiftLeft: 'shift', ShiftRight: 'shift',
};
window.addEventListener('keydown', (event) => {
  if (KEYMAP[event.code]) {
    keysDown.add(KEYMAP[event.code]);
    event.preventDefault();
  }
  if (event.code === 'Enter' || event.code === 'Space') beginPlay();
  if (event.code === 'KeyM') {
    setMuted(!isMuted());
    say(isMuted() ? 'Sound muted.' : 'Sound on.', performance.now());
  }
  if (event.code === 'KeyR' && state.mode === 'play') {
    startLevel(state.levelIndex);
    say('Cavern restarted.', performance.now());
  }
});
window.addEventListener('keyup', (event) => {
  if (KEYMAP[event.code]) keysDown.delete(KEYMAP[event.code]);
});

canvas.addEventListener('pointerdown', (event) => {
  if (state.mode !== 'play') { beginPlay(); return; }
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * VIEW_W / rect.width;
  const py = (event.clientY - rect.top) * VIEW_H / rect.height;
  const { tile, ox, oy } = mazeLayout(state.level);
  const tx = Math.floor((px - ox) / tile);
  const ty = Math.floor((py - oy) / tile);
  if (tx < 0 || ty < 0 || tx >= state.level.w || ty >= state.level.h) return;
  if (state.level.grid[ty][tx] === 1) return;
  const shut = new Set(state.level.gates.filter((g) => !g.open).map((g) => keyOf(g.x, g.y)));
  if (state.keysHeld > 0) shut.clear();
  const path = findPath(state.level.grid, state.level.w, state.level.h,
    Math.floor(state.player.x), Math.floor(state.player.y), tx, ty, shut);
  if (path && path.length > 1) {
    state.clickPath = path.slice(1);
    sfx.click();
  } else {
    say('No open route there yet — a gate may block the way.', performance.now());
  }
});

// ---- Deterministic screenshot staging (?shot=cover|play|exit|escaped) ----
function exploreAlongRoute(fraction, radius) {
  const route = state.level.route;
  const upto = Math.floor(route.length * fraction);
  for (let i = 0; i <= upto; i += 2) {
    markExplored(route[i][0] + 0.5, route[i][1] + 0.5, radius);
  }
}

function stageShot(name) {
  state.frozen = true;
  if (name === 'cover') {
    startLevel(1);
    state.mode = 'title';
    state.revealAll = true;
    exploreAlongRoute(1, 99);
    const p = state.level.route[Math.floor(state.level.route.length * 0.42)];
    state.player = { x: p[0] + 0.5, y: p[1] + 0.5 };
    state.time = 0;
    state.steps = 0;
    say('Find the amber EXIT gate!', performance.now());
  } else if (name === 'play') {
    startLevel(2);
    state.mode = 'play';
    exploreAlongRoute(0.58, 3.7);
    const p = state.level.route[Math.floor(state.level.route.length * 0.55)];
    state.player = { x: p[0] + 0.5, y: p[1] + 0.5 };
    markExplored(state.player.x, state.player.y, 3.7);
    state.time = 84;
    state.steps = 137;
    state.keysHeld = 1;
    state.stamina = 0.68;
    state.level.gems.forEach((g, i) => { if (i < 5) g.got = true; });
    state.level.keys[0].got = true;
    // Park a sentry a few tiles ahead on the route, inside the lantern light.
    const ahead = state.level.route[Math.min(state.level.route.length - 1,
      Math.floor(state.level.route.length * 0.55) + 4)];
    const s = state.level.sentries[0];
    s.x = ahead[0] + 0.5; s.y = ahead[1] + 0.5; s.tx = ahead[0]; s.ty = ahead[1];
    say('A sentry guards the way — sprint past or detour!', performance.now());
  } else if (name === 'exit') {
    startLevel(1);
    state.mode = 'play';
    exploreAlongRoute(0.97, 3.7);
    const route = state.level.route;
    const p = route[route.length - 4];
    state.player = { x: p[0] + 0.5, y: p[1] + 0.5 };
    markExplored(state.player.x, state.player.y, 4.2);
    state.exitSeen = true;
    state.time = 112;
    state.steps = 164;
    state.keysHeld = 0;
    state.stamina = 0.82;
    state.level.gates.forEach((g) => { g.open = true; });
    state.level.keys.forEach((k) => { k.got = true; });
    state.level.gems.forEach((g, i) => { if (i < 7) g.got = true; });
    say('The amber EXIT gate — almost out!', performance.now());
  } else if (name === 'escaped') {
    startLevel(2);
    state.mode = 'escaped';
    exploreAlongRoute(1, 3.7);
    state.player = { x: state.level.exit[0] + 0.5, y: state.level.exit[1] + 0.5 };
    state.exitSeen = true;
    state.time = Math.max(40, state.level.par - 18);
    state.steps = 188;
    state.stars = 3;
    state.caught = 0;
    state.level.gates.forEach((g) => { g.open = true; });
    state.level.keys.forEach((k) => { k.got = true; });
    state.level.gems.forEach((g, i) => { if (i < 9) g.got = true; });
    say('Escaped under par — three stars!', performance.now());
  }
}

// ---- Self-test (?test=1): every level solvable, keys before gates, HUD drawn.
function runSelfTest() {
  const problems = [];
  for (let i = 0; i < 5; i++) {
    const level = buildLevel(i, 4242 + i * 7919);
    if (!level.route || level.route.length < 10) problems.push('level ' + i + ' has no route');
    for (let g = 0; g < level.gates.length; g++) {
      const shut = new Set(level.gates.slice(g).map((gate) => keyOf(gate.x, gate.y)));
      const region = reachableSet(level.grid, level.w, level.h,
        level.start[0], level.start[1], shut);
      const key = level.keys[g];
      if (!region.has(keyOf(key.x, key.y))) problems.push('level ' + i + ' key ' + g + ' unreachable');
    }
    const open = findPath(level.grid, level.w, level.h,
      level.start[0], level.start[1], level.exit[0], level.exit[1], new Set());
    if (!open) problems.push('level ' + i + ' exit unreachable with gates open');
  }
  startLevel(0);
  state.mode = 'play';
  drawGame(ctx, state, 1000);
  const pixels = ctx.getImageData(0, 0, VIEW_W, VIEW_H).data;
  let lit = 0;
  for (let i = 0; i < pixels.length; i += 401) if (pixels[i] > 40) lit++;
  if (lit < 200) problems.push('canvas looks blank');
  document.title = problems.length ? 'TEST FAIL: ' + problems.join('; ') : 'TEST PASS';
  const status = document.getElementById('status');
  if (status) status.textContent = document.title;
}

if (params.has('shot')) stageShot(params.get('shot'));
else startLevel(0);
if (params.has('test')) runSelfTest();

let lastNow = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastNow) / 1000);
  lastNow = now;
  if (!state.frozen && state.mode === 'play') {
    state.time += dt;
    updatePlayer(dt, now);
    updatePickups(now);
    updateSentries(dt, now);
  }
  if (state.message && now > state.messageUntil && !state.frozen) state.message = '';
  drawGame(ctx, state, state.frozen ? 2600 : now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
