/*
 * terrain.js — what each battlefield tile does, and how it is painted.
 *
 * Terrain is a real tactical choice in ASHEN BANNER:
 *   forest  costs 2 movement, +2 DEF, +15% avoid for whoever stands in it
 *   hill    costs 2 movement, +1 DEF, +10% avoid, +1 range for archers/mages
 *   fort    +3 DEF, +10% avoid, restores 6 HP at the start of an activation
 *   road    cheap to cross, no cover
 *   bridge  the only way over a river (unless you can fly)
 *   river / crag  impassable to ground units
 *
 * Tiles are painted procedurally with a deterministic per-tile hash, so a
 * given tile always looks the same and no image assets are needed.
 */
(function (AB) {
  "use strict";

  AB.TERRAIN = {
    ".": { name: "Ember Grass", moveCost: 1, def: 0, avoid: 0, passable: true },
    F: { name: "Cinder Forest", moveCost: 2, def: 2, avoid: 15, passable: true },
    H: { name: "Ash Hill", moveCost: 2, def: 1, avoid: 10, passable: true, highGround: true },
    "~": { name: "Ember River", moveCost: 99, def: 0, avoid: 0, passable: false },
    "=": { name: "Stone Bridge", moveCost: 1, def: 0, avoid: 0, passable: true },
    ":": { name: "Old Road", moveCost: 1, def: 0, avoid: 0, passable: true },
    "+": { name: "Fort", moveCost: 1, def: 3, avoid: 10, passable: true, heals: 6 },
    "^": { name: "Basalt Crag", moveCost: 99, def: 0, avoid: 0, passable: false },
  };

  /* Terrain definition at a position on the live battlefield. */
  AB.terrainAt = function terrainAt(state, x, y) {
    return AB.TERRAIN[AB.mapCharAt(state.map, x, y)] || AB.TERRAIN["."];
  };

  /* Deterministic 0..1 hash so procedural detail never flickers. */
  function tileHash(x, y, salt) {
    let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
    h = (h ^ (h >> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return ((h ^ (h >> 16)) >>> 0) / 4294967295;
  }
  AB.tileHash = tileHash;

  function fillTile(ctx, px, py, size, color) {
    ctx.fillStyle = color;
    ctx.fillRect(px, py, size, size);
  }

  /* Speckled ember-grass: two-tone base with dry tufts and cinder flecks. */
  function drawGrass(ctx, x, y, px, py, size) {
    const shade = tileHash(x, y, 1);
    fillTile(ctx, px, py, size, shade > 0.5 ? "#66753c" : "#5a6834");
    /* Dry ember-lit patches so open ground is not a flat wash. */
    ctx.fillStyle = "rgba(190,150,80,0.16)";
    ctx.beginPath();
    ctx.ellipse(
      px + size * (0.25 + tileHash(x, y, 5) * 0.5),
      py + size * (0.3 + tileHash(x, y, 6) * 0.45),
      size * 0.3, size * 0.16, tileHash(x, y, 7), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(214,178,106,0.35)";
    for (let i = 0; i < 7; i += 1) {
      const gx = px + 4 + tileHash(x, y, 10 + i) * (size - 8);
      const gy = py + 4 + tileHash(x, y, 30 + i) * (size - 8);
      ctx.fillRect(gx, gy, 2, 5);
      ctx.fillRect(gx - 2, gy + 2, 2, 3);
    }
    ctx.fillStyle = "rgba(255,140,60,0.5)";
    for (let i = 0; i < 3; i += 1) {
      const gx = px + 5 + tileHash(x, y, 50 + i) * (size - 10);
      const gy = py + 5 + tileHash(x, y, 60 + i) * (size - 10);
      ctx.beginPath();
      ctx.arc(gx, gy, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /* One layered pine: trunk plus three stacked triangles. */
  function drawPine(ctx, cx, baseY, height, tone) {
    ctx.fillStyle = "#4a3220";
    ctx.fillRect(cx - 2, baseY - 6, 4, 7);
    const layers = [
      [height * 0.52, height * 0.46],
      [height * 0.4, height * 0.72],
      [height * 0.27, height],
    ];
    ctx.fillStyle = tone;
    for (const [halfW, top] of layers) {
      ctx.beginPath();
      ctx.moveTo(cx - halfW, baseY - top + height * 0.34);
      ctx.lineTo(cx + halfW, baseY - top + height * 0.34);
      ctx.lineTo(cx, baseY - top);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = "rgba(255,170,80,0.55)";
    ctx.beginPath();
    ctx.arc(cx, baseY - height, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawForest(ctx, x, y, px, py, size) {
    drawGrass(ctx, x, y, px, py, size);
    fillTile(ctx, px, py, size, "rgba(24,42,22,0.35)");
    const spots = [
      [0.28, 0.66, 42], [0.7, 0.58, 48], [0.48, 0.92, 36], [0.84, 0.9, 30],
    ];
    spots.forEach(function (spot, i) {
      const jx = (tileHash(x, y, 70 + i) - 0.5) * 8;
      drawPine(ctx, px + size * spot[0] + jx, py + size * spot[1], spot[2],
        i % 2 ? "#2e5230" : "#38603a");
    });
  }

  function drawHill(ctx, x, y, px, py, size) {
    fillTile(ctx, px, py, size, "#77683f");
    ctx.fillStyle = "#8a7a4c";
    ctx.beginPath();
    ctx.ellipse(px + size / 2, py + size * 0.68, size * 0.42, size * 0.3, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = "#9c8a58";
    ctx.beginPath();
    ctx.ellipse(px + size / 2, py + size * 0.6, size * 0.27, size * 0.2, 0, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = "rgba(60,48,26,0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px + size / 2, py + size * 0.72, size * 0.34, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.fillStyle = "rgba(230,205,150,0.8)";
    ctx.fillRect(px + size * 0.46, py + size * 0.3, 5, 4);
    ctx.fillRect(px + size * 0.6, py + size * 0.42, 4, 3);
  }

  /* Animated river: deep base, drifting light bands, foam flecks. */
  function drawRiver(ctx, x, y, px, py, size, time) {
    const grad = ctx.createLinearGradient(px, py, px + size, py + size);
    grad.addColorStop(0, "#1d4e63");
    grad.addColorStop(0.55, "#276a80");
    grad.addColorStop(1, "#173f54");
    fillTile(ctx, px, py, size, grad);
    ctx.strokeStyle = "rgba(190,235,255,0.5)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      const waveY = py + ((i * 21 + time * 0.018 + tileHash(x, y, 80 + i) * 10) % size);
      ctx.beginPath();
      for (let s = 0; s <= 4; s += 1) {
        const wx = px + (size / 4) * s;
        const wy = waveY + Math.sin(time * 0.004 + s * 1.7 + x) * 2.4;
        if (s === 0) ctx.moveTo(wx, wy); else ctx.lineTo(wx, wy);
      }
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(255,190,110,0.35)";
    const sparkX = px + 6 + tileHash(x, y, 90) * (size - 12);
    const sparkY = py + ((time * 0.03 + tileHash(x, y, 91) * size) % size);
    ctx.fillRect(sparkX, sparkY, 7, 2);
  }

  function drawBridge(ctx, x, y, px, py, size, time) {
    drawRiver(ctx, x, y, px, py, size, time);
    ctx.fillStyle = "#8a6a45";
    ctx.fillRect(px + 3, py, size - 6, size);
    ctx.fillStyle = "#77572f";
    for (let i = 0; i < 5; i += 1) {
      ctx.fillRect(px + 3, py + 4 + i * ((size - 6) / 5), size - 6, 3);
    }
    ctx.fillStyle = "#5e4326";
    ctx.fillRect(px + 3, py, 5, size);
    ctx.fillRect(px + size - 8, py, 5, size);
    ctx.fillStyle = "#c9a86a";
    [0.12, 0.5, 0.88].forEach(function (f) {
      ctx.beginPath();
      ctx.arc(px + 5.5, py + size * f, 2, 0, Math.PI * 2);
      ctx.arc(px + size - 5.5, py + size * f, 2, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawRoad(ctx, x, y, px, py, size) {
    fillTile(ctx, px, py, size, "#8a7350");
    ctx.fillStyle = "rgba(70,54,34,0.5)";
    ctx.fillRect(px, py + size * 0.16, size, 3);
    ctx.fillRect(px, py + size * 0.8, size, 3);
    ctx.fillStyle = "rgba(220,196,150,0.55)";
    for (let i = 0; i < 6; i += 1) {
      const sx = px + 4 + tileHash(x, y, 100 + i) * (size - 12);
      const sy = py + 6 + tileHash(x, y, 120 + i) * (size - 12);
      ctx.beginPath();
      ctx.ellipse(sx, sy, 5, 3, tileHash(x, y, 140 + i), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /* The fort: stone keep with battlements, a gate, and a banner. */
  function drawFort(ctx, x, y, px, py, size) {
    drawGrass(ctx, x, y, px, py, size);
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.beginPath();
    ctx.ellipse(px + size / 2, py + size * 0.88, size * 0.4, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#9a8d7c";
    ctx.fillRect(px + 8, py + 16, size - 16, size - 24);
    ctx.fillStyle = "#7d7060";
    ctx.fillRect(px + 8, py + size - 18, size - 16, 10);
    ctx.fillStyle = "#b3a48f";
    for (let i = 0; i < 4; i += 1) {
      ctx.fillRect(px + 8 + i * ((size - 16) / 4), py + 8, (size - 16) / 4 - 4, 10);
    }
    ctx.fillStyle = "#4a3826";
    ctx.beginPath();
    ctx.moveTo(px + size / 2 - 8, py + size - 8);
    ctx.lineTo(px + size / 2 - 8, py + size - 26);
    ctx.quadraticCurveTo(px + size / 2, py + size - 34, px + size / 2 + 8, py + size - 26);
    ctx.lineTo(px + size / 2 + 8, py + size - 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#3a2c1c";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px + size / 2, py + 16);
    ctx.lineTo(px + size / 2, py - 2);
    ctx.stroke();
    ctx.fillStyle = "#c33d2e";
    ctx.beginPath();
    ctx.moveTo(px + size / 2, py - 2);
    ctx.lineTo(px + size / 2 + 16, py + 3);
    ctx.lineTo(px + size / 2, py + 9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ffd98a";
    ctx.beginPath();
    ctx.arc(px + size / 2 + 6, py + 3.5, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCrag(ctx, x, y, px, py, size) {
    fillTile(ctx, px, py, size, "#4c4238");
    const peaks = [[0.28, 0.85, 0.5], [0.55, 0.92, 0.78], [0.8, 0.85, 0.55]];
    peaks.forEach(function (peak, i) {
      const cx = px + size * peak[0];
      const base = py + size * peak[1];
      const h = size * peak[2];
      ctx.fillStyle = i === 1 ? "#6a5c4c" : "#594c3e";
      ctx.beginPath();
      ctx.moveTo(cx - size * 0.24, base);
      ctx.lineTo(cx, base - h);
      ctx.lineTo(cx + size * 0.24, base);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "rgba(255,190,120,0.75)";
      ctx.beginPath();
      ctx.moveTo(cx - 5, base - h + 9);
      ctx.lineTo(cx, base - h);
      ctx.lineTo(cx + 5, base - h + 9);
      ctx.closePath();
      ctx.fill();
    });
  }

  /* Paint one tile of the live map at pixel position (px, py). */
  AB.drawTerrainTile = function drawTerrainTile(ctx, state, x, y, px, py, size, time) {
    const ch = AB.mapCharAt(state.map, x, y);
    if (ch === "F") drawForest(ctx, x, y, px, py, size);
    else if (ch === "H") drawHill(ctx, x, y, px, py, size);
    else if (ch === "~") drawRiver(ctx, x, y, px, py, size, time);
    else if (ch === "=") drawBridge(ctx, x, y, px, py, size, time);
    else if (ch === ":") drawRoad(ctx, x, y, px, py, size);
    else if (ch === "+") drawFort(ctx, x, y, px, py, size);
    else if (ch === "^") drawCrag(ctx, x, y, px, py, size);
    else drawGrass(ctx, x, y, px, py, size);
    /* Checkerboard warmth so the grid reads even under highlights. */
    if ((x + y) % 2 === 0) fillTile(ctx, px, py, size, "rgba(255,220,160,0.05)");
    ctx.strokeStyle = "rgba(30,20,12,0.35)";
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, size - 1, size - 1);
  };

  /* One-line terrain summary for the inspector line, e.g. "Cinder Forest · +2 DEF · 15% avoid". */
  AB.terrainSummary = function terrainSummary(state, x, y) {
    const t = AB.terrainAt(state, x, y);
    const parts = [t.name];
    if (!t.passable) parts.push("impassable");
    else if (t.moveCost > 1) parts.push("move cost " + t.moveCost);
    if (t.def) parts.push("+" + t.def + " DEF");
    if (t.avoid) parts.push(t.avoid + "% avoid");
    if (t.highGround) parts.push("+1 range for bow/magic");
    if (t.heals) parts.push("heals " + t.heals + " HP");
    return parts.join(" · ");
  };
})(window.AB = window.AB || {});
