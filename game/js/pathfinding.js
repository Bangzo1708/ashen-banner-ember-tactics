/*
 * pathfinding.js — movement ranges, paths, and attack-range geometry.
 *
 * Movement is Dijkstra over the 11x8 grid with terrain costs:
 *   - forests and hills cost 2, everything else passable costs 1
 *   - rivers and crags are impassable to ground units
 *   - enemies block a tile completely; allies may be passed through
 *     but not stopped upon
 *   - flying units (the Sky Lancer) pay 1 everywhere and may cross
 *     rivers and crags, but still cannot end a move on them
 *
 * Attack range is Manhattan distance, extended by +1 maximum range when
 * a bow or magic unit stands on a hill.
 */
(function (AB) {
  "use strict";

  function key(x, y) {
    return x + "," + y;
  }
  AB.tileKey = key;

  AB.manhattan = function manhattan(ax, ay, bx, by) {
    return Math.abs(ax - bx) + Math.abs(ay - by);
  };

  AB.inBounds = function inBounds(x, y) {
    return x >= 0 && y >= 0 && x < AB.GRID_W && y < AB.GRID_H;
  };

  /* Living unit standing on a tile, or null. */
  AB.unitAt = function unitAt(state, x, y) {
    for (const unit of state.units) {
      if (unit.alive && unit.x === x && unit.y === y) return unit;
    }
    return null;
  };

  /* Can `unit` enter this tile at all (ignoring who stands there)? */
  function terrainEnterable(state, unit, x, y) {
    const terrain = AB.terrainAt(state, x, y);
    if (terrain.passable) return true;
    return Boolean(unit.fly);
  }

  /* Movement points it costs `unit` to step onto a tile. */
  function stepCost(state, unit, x, y) {
    if (unit.fly) return 1;
    return AB.terrainAt(state, x, y).moveCost;
  }

  /* May `unit` finish its move standing here? */
  AB.canStopAt = function canStopAt(state, unit, x, y) {
    if (!AB.inBounds(x, y)) return false;
    if (!AB.terrainAt(state, x, y).passable) return false;
    const occupant = AB.unitAt(state, x, y);
    return !occupant || occupant === unit;
  };

  /*
   * Dijkstra flood from the unit's tile.
   * Returns a Map of "x,y" -> { x, y, cost, prev } for every tile the
   * unit can reach within its MOV, including its starting tile.
   */
  AB.computeMoveRange = function computeMoveRange(state, unit) {
    const reached = new Map();
    const start = { x: unit.x, y: unit.y, cost: 0, prev: null };
    reached.set(key(unit.x, unit.y), start);
    const frontier = [start];
    while (frontier.length > 0) {
      frontier.sort(function (a, b) { return a.cost - b.cost; });
      const node = frontier.shift();
      const neighbours = [
        [node.x + 1, node.y], [node.x - 1, node.y],
        [node.x, node.y + 1], [node.x, node.y - 1],
      ];
      for (const [nx, ny] of neighbours) {
        if (!AB.inBounds(nx, ny)) continue;
        if (!terrainEnterable(state, unit, nx, ny)) continue;
        const occupant = AB.unitAt(state, nx, ny);
        if (occupant && occupant.team !== unit.team) continue; // enemies block
        const cost = node.cost + stepCost(state, unit, nx, ny);
        if (cost > unit.mov) continue;
        const existing = reached.get(key(nx, ny));
        if (existing && existing.cost <= cost) continue;
        const next = { x: nx, y: ny, cost: cost, prev: node };
        reached.set(key(nx, ny), next);
        frontier.push(next);
      }
    }
    return reached;
  };

  /* Reconstruct the tile-by-tile path to a reached node (start..goal). */
  AB.pathToNode = function pathToNode(node) {
    const path = [];
    let cursor = node;
    while (cursor) {
      path.unshift({ x: cursor.x, y: cursor.y });
      cursor = cursor.prev;
    }
    return path;
  };

  /*
   * Effective attack range of a unit standing at (x, y): the class range,
   * plus any upgrades, plus high-ground bonus for bow and magic weapons.
   */
  AB.effectiveRange = function effectiveRange(state, unit, x, y) {
    const atX = x === undefined ? unit.x : x;
    const atY = y === undefined ? unit.y : y;
    let max = unit.rngMax;
    const weapon = AB.CLASSES[unit.cls].weapon;
    if ((weapon === "bow" || weapon === "staff") &&
        AB.terrainAt(state, atX, atY).highGround) {
      max += 1;
    }
    return { min: unit.rngMin, max: max };
  };

  /* Is (tx, ty) inside the unit's attack ring from its current tile? */
  AB.inAttackRange = function inAttackRange(state, unit, tx, ty) {
    const range = AB.effectiveRange(state, unit);
    const dist = AB.manhattan(unit.x, unit.y, tx, ty);
    return dist >= range.min && dist <= range.max;
  };

  /*
   * Every tile the unit could attack from where it stands — the red ring
   * drawn around the active hero. Tiles outside the grid are dropped.
   */
  AB.computeAttackTiles = function computeAttackTiles(state, unit) {
    const range = AB.effectiveRange(state, unit);
    const tiles = [];
    for (let y = 0; y < AB.GRID_H; y += 1) {
      for (let x = 0; x < AB.GRID_W; x += 1) {
        const dist = AB.manhattan(unit.x, unit.y, x, y);
        if (dist >= range.min && dist <= range.max) tiles.push({ x: x, y: y });
      }
    }
    return tiles;
  };

  /*
   * Tiles the unit could attack after moving — used by the enemy AI to
   * decide whether a hero is threatened, and drawn faintly for heroes.
   */
  AB.computeThreatTiles = function computeThreatTiles(state, unit) {
    const moveRange = AB.computeMoveRange(state, unit);
    const threatened = new Map();
    moveRange.forEach(function (node) {
      if (!AB.canStopAt(state, unit, node.x, node.y)) return;
      const range = AB.effectiveRange(state, unit, node.x, node.y);
      for (let y = 0; y < AB.GRID_H; y += 1) {
        for (let x = 0; x < AB.GRID_W; x += 1) {
          const dist = AB.manhattan(node.x, node.y, x, y);
          if (dist >= range.min && dist <= range.max) {
            threatened.set(key(x, y), { x: x, y: y });
          }
        }
      }
    });
    return threatened;
  };

  /* Every in-bounds tile at exactly Manhattan distance `dist` from a point. */
  AB.tilesAtDistance = function tilesAtDistance(cx, cy, dist) {
    const tiles = [];
    for (let dx = -dist; dx <= dist; dx += 1) {
      const dy = dist - Math.abs(dx);
      if (AB.inBounds(cx + dx, cy + dy)) tiles.push({ x: cx + dx, y: cy + dy });
      if (dy !== 0 && AB.inBounds(cx + dx, cy - dy)) {
        tiles.push({ x: cx + dx, y: cy - dy });
      }
    }
    return tiles;
  };

  /* All living units of a team. */
  AB.livingUnits = function livingUnits(state, team) {
    return state.units.filter(function (u) {
      return u.alive && (team === undefined || u.team === team);
    });
  };

  /* Units adjacent (Manhattan distance 1) to a tile, optionally one team. */
  AB.adjacentUnits = function adjacentUnits(state, x, y, team) {
    return AB.livingUnits(state, team).filter(function (u) {
      return AB.manhattan(u.x, u.y, x, y) === 1;
    });
  };
})(window.AB = window.AB || {});
