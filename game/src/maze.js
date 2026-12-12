// Maze generation and route-finding for Emberdeep.
// A maze is a grid of tiles: 1 = rock wall, 0 = open floor. Locked gates,
// keys, gems, torches and sentries sit on floor tiles.
ED.maze = (() => {
const { makeRng, shuffle } = ED.rng;
const LEVELS = [
  { name: 'Level 1 · Ember Threshold', w: 15, h: 11, gates: 1, sentries: 1, gems: 6 },
  { name: 'Level 2 · Crystal Hollow', w: 19, h: 13, gates: 1, sentries: 2, gems: 9 },
  { name: 'Level 3 · The Lantern Deep', w: 23, h: 15, gates: 2, sentries: 2, gems: 12 },
  { name: 'Level 4 · Sentry Warrens', w: 27, h: 17, gates: 2, sentries: 3, gems: 15 },
  { name: 'Level 5 · Heart of Emberdeep', w: 31, h: 19, gates: 3, sentries: 4, gems: 18 },
];

function levelSpec(index) {
  if (index < LEVELS.length) return LEVELS[index];
  const extra = index - LEVELS.length + 1;
  return {
    name: 'Endless Deep ' + extra,
    w: 31, h: 19,
    gates: Math.min(4, 2 + extra),
    sentries: Math.min(6, 3 + extra),
    gems: 18,
  };
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const keyOf = (x, y) => x + ',' + y;

function carveMaze(w, h, rng) {
  const grid = [];
  for (let y = 0; y < h; y++) grid.push(new Array(w).fill(1));
  const stack = [[1, 1]];
  grid[1][1] = 0;
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const options = [];
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx * 2;
      const ny = cy + dy * 2;
      if (nx > 0 && ny > 0 && nx < w - 1 && ny < h - 1 && grid[ny][nx] === 1) {
        options.push([nx, ny, dx, dy]);
      }
    }
    if (!options.length) { stack.pop(); continue; }
    const [nx, ny, dx, dy] = options[Math.floor(rng() * options.length)];
    grid[cy + dy][cx + dx] = 0;
    grid[ny][nx] = 0;
    stack.push([nx, ny]);
  }
  // Knock out a few extra walls so routes loop and chases can be escaped.
  const loops = Math.floor(w * h / 90);
  for (let i = 0; i < loops; i++) {
    const x = 1 + Math.floor(rng() * (w - 2));
    const y = 1 + Math.floor(rng() * (h - 2));
    if (grid[y][x] === 1 && ((grid[y][x - 1] === 0 && grid[y][x + 1] === 0) ||
        (grid[y - 1][x] === 0 && grid[y + 1][x] === 0))) grid[y][x] = 0;
  }
  return grid;
}

// Breadth-first route over floor tiles. blocked is a Set of "x,y" gate tiles.
function findPath(grid, w, h, sx, sy, tx, ty, blocked) {
  if (sx === tx && sy === ty) return [[sx, sy]];
  const prev = new Map();
  const seen = new Set([keyOf(sx, sy)]);
  const queue = [[sx, sy]];
  while (queue.length) {
    const [x, y] = queue.shift();
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      const k = keyOf(nx, ny);
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (grid[ny][nx] === 1 || seen.has(k)) continue;
      if (blocked && blocked.has(k) && !(nx === tx && ny === ty)) continue;
      seen.add(k);
      prev.set(k, [x, y]);
      if (nx === tx && ny === ty) {
        const path = [[nx, ny]];
        let cur = [x, y];
        while (cur) {
          path.unshift(cur);
          cur = prev.get(keyOf(cur[0], cur[1]));
        }
        return path;
      }
      queue.push([nx, ny]);
    }
  }
  return null;
}

function reachableSet(grid, w, h, sx, sy, blocked) {
  const seen = new Set([keyOf(sx, sy)]);
  const queue = [[sx, sy]];
  while (queue.length) {
    const [x, y] = queue.shift();
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      const k = keyOf(nx, ny);
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (grid[ny][nx] === 1 || seen.has(k)) continue;
      if (blocked && blocked.has(k)) continue;
      seen.add(k);
      queue.push([nx, ny]);
    }
  }
  return seen;
}

function openNeighbours(grid, w, h, x, y) {
  let n = 0;
  for (const [dx, dy] of DIRS) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < w && ny < h && grid[ny][nx] === 0) n++;
  }
  return n;
}

// Build one level: maze plus exit, gates on the true route, a key in a dead
// end before each gate, gems, checkpoint torches and sentry posts.
function buildLevel(index, seed) {
  const spec = levelSpec(index);
  const rng = makeRng(seed);
  const { w, h } = spec;
  const grid = carveMaze(w, h, rng);
  const start = [1, 1];
  const exit = [w - 2, h - 2];
  grid[exit[1]][exit[0]] = 0;
  const route = findPath(grid, w, h, start[0], start[1], exit[0], exit[1], null);

  // Gates sit on the true route, spread along it, never next to start/exit.
  const gates = [];
  for (let i = 0; i < spec.gates; i++) {
    const at = Math.floor(route.length * (i + 1) / (spec.gates + 1));
    let pos = route[Math.max(3, Math.min(route.length - 4, at))];
    let guard = 0;
    while (gates.some((g) => Math.abs(g.x - pos[0]) + Math.abs(g.y - pos[1]) < 4) && guard++ < 40) {
      pos = route[Math.max(3, Math.min(route.length - 4, at + guard))];
    }
    gates.push({ x: pos[0], y: pos[1], open: false });
  }

  // Each key hides in a dead end reachable before its gate (later gates shut).
  const floors = [];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) if (grid[y][x] === 0) floors.push([x, y]);
  }
  const taken = new Set([keyOf(start[0], start[1]), keyOf(exit[0], exit[1])]);
  for (const g of gates) taken.add(keyOf(g.x, g.y));
  const keys = [];
  for (let i = 0; i < gates.length; i++) {
    const shut = new Set(gates.slice(i).map((g) => keyOf(g.x, g.y)));
    const region = reachableSet(grid, w, h, start[0], start[1], shut);
    let pool = floors.filter(([x, y]) =>
      region.has(keyOf(x, y)) && !taken.has(keyOf(x, y)) &&
      openNeighbours(grid, w, h, x, y) === 1 &&
      Math.abs(x - start[0]) + Math.abs(y - start[1]) > 3);
    if (!pool.length) {
      pool = floors.filter(([x, y]) => region.has(keyOf(x, y)) && !taken.has(keyOf(x, y)));
    }
    pool = shuffle(rng, pool);
    const spot = pool[0] || start;
    keys.push({ x: spot[0], y: spot[1], got: false });
    taken.add(keyOf(spot[0], spot[1]));
  }

  // Checkpoint torches at thirds of the true route.
  const torches = [start];
  for (const f of [0.34, 0.67]) {
    const p = route[Math.floor(route.length * f)];
    if (!taken.has(keyOf(p[0], p[1]))) torches.push(p);
  }

  const free = shuffle(rng, floors.filter(([x, y]) => !taken.has(keyOf(x, y))));
  const gems = free.slice(0, spec.gems).map(([x, y], i) => ({ x, y, got: false, hue: i % 3 }));
  const far = free.filter(([x, y]) => Math.abs(x - start[0]) + Math.abs(y - start[1]) > (w + h) / 3);
  const sentries = (far.length >= spec.sentries ? far : free).slice(0, spec.sentries)
    .map(([x, y]) => ({ x: x + 0.5, y: y + 0.5, tx: x, ty: y, path: [], wait: rng() * 0.8, phase: rng() * 6.28 }));

  return {
    spec, grid, w, h, start, exit, route, gates, keys, gems, torches, sentries,
    par: Math.round(route.length * 0.85 + spec.gates * 14),
    floorCount: floors.length,
  };
}
return { LEVELS, levelSpec, keyOf, carveMaze, findPath, reachableSet, buildLevel };
})();
