/*
 * render-board.js — the battlefield itself: sky, tiles, and highlights.
 *
 * Layout of the 1280x720 frame:
 *   top bar     title + turn-order chips            (y 0–104)
 *   board       11x8 grid of 64px tiles             (x 16–720, y 116–628)
 *   side panel  objective, enemy force, unit card,
 *               forecast, actions, battle log       (x 736–1264)
 *   bottom bar  terrain inspector + control hints   (y 640–712)
 *
 * Highlights are the tactical language of the game and must read at a
 * glance: blue tiles are where the active hero can move, red tiles are
 * where they can strike, gold rings mark skill targets, and a dotted
 * path previews the exact route to the hovered tile.
 */
(function (AB) {
  "use strict";

  AB.LAYOUT = {
    width: 1280,
    height: 720,
    tile: 64,
    boardX: 16,
    boardY: 116,
    panelX: 736,
    panelY: 116,
    panelW: 528,
    panelH: 512,
    topBarH: 104,
    bottomY: 640,
  };

  /* Pixel centre of a tile (fractional tile coords allowed for effects). */
  AB.tileCenter = function tileCenter(x, y) {
    const L = AB.LAYOUT;
    return {
      x: L.boardX + (x + 0.5) * L.tile,
      y: L.boardY + (y + 0.5) * L.tile,
    };
  };

  /* Pixel top-left corner of a tile. */
  AB.tileCorner = function tileCorner(x, y) {
    const L = AB.LAYOUT;
    return { x: L.boardX + x * L.tile, y: L.boardY + y * L.tile };
  };

  /* Which tile is under a pixel point, or null outside the board. */
  AB.pixelToTile = function pixelToTile(px, py) {
    const L = AB.LAYOUT;
    const x = Math.floor((px - L.boardX) / L.tile);
    const y = Math.floor((py - L.boardY) / L.tile);
    return AB.inBounds(x, y) ? { x: x, y: y } : null;
  };

  /* Dusk sky, far crags, and a low ember sun behind everything. */
  AB.drawBackdrop = function drawBackdrop(ctx, time) {
    const sky = ctx.createLinearGradient(0, 0, 0, 720);
    sky.addColorStop(0, "#2b1a2e");
    sky.addColorStop(0.38, "#57283a");
    sky.addColorStop(0.68, "#8a4230");
    sky.addColorStop(1, "#2a1810");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 1280, 720);

    const sunX = 1090;
    const sunY = 118;
    const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 210);
    glow.addColorStop(0, "rgba(255,190,110,0.85)");
    glow.addColorStop(0.25, "rgba(255,130,60,0.4)");
    glow.addColorStop(1, "rgba(255,110,50,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 220, sunY - 220, 440, 440);
    ctx.fillStyle = "#ffd9a0";
    ctx.beginPath();
    ctx.arc(sunX, sunY, 30, 0, Math.PI * 2);
    ctx.fill();

    /* Two silhouetted ridge lines. */
    const ridges = [
      { base: 150, amp: 54, color: "rgba(52,28,44,0.85)", seed: 3 },
      { base: 196, amp: 40, color: "rgba(38,20,26,0.95)", seed: 11 },
    ];
    for (const ridge of ridges) {
      ctx.fillStyle = ridge.color;
      ctx.beginPath();
      ctx.moveTo(0, 720);
      for (let x = 0; x <= 1280; x += 32) {
        const n = AB.tileHash(Math.floor(x / 32), ridge.seed, 7);
        ctx.lineTo(x, ridge.base - n * ridge.amp);
      }
      ctx.lineTo(1280, 720);
      ctx.closePath();
      ctx.fill();
    }
    void time;
  };

  function highlightTile(ctx, x, y, fill, stroke) {
    const L = AB.LAYOUT;
    const corner = AB.tileCorner(x, y);
    ctx.fillStyle = fill;
    ctx.fillRect(corner.x + 2, corner.y + 2, L.tile - 4, L.tile - 4);
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.strokeRect(corner.x + 2.5, corner.y + 2.5, L.tile - 5, L.tile - 5);
    }
  }

  /*
   * Movement (blue) and attack (red) overlays for the active hero.
   * Attack tiles that overlap movement tiles keep the red fill, so the
   * strike ring is never hidden by the move range.
   */
  function drawRangeHighlights(ctx, state, time) {
    const unit = state.activeUnit;
    if (!unit || unit.team !== "player" || state.busy) return;
    const pulse = 0.72 + Math.sin(time * 0.005) * 0.16;

    if (state.skillArmed) {
      for (const target of AB.skillTargets(state, unit)) {
        highlightTile(ctx, target.x, target.y,
          "rgba(255,190,70," + (0.34 * pulse + 0.14).toFixed(3) + ")",
          "rgba(255,215,120,0.95)");
      }
      return;
    }

    if (!unit.moved || unit.bonusMove > 0) {
      const moveRange = AB.computeMoveRange(state, unit);
      moveRange.forEach(function (node) {
        if (node.x === unit.x && node.y === unit.y) return;
        if (!AB.canStopAt(state, unit, node.x, node.y)) return;
        highlightTile(ctx, node.x, node.y,
          "rgba(70,140,255," + (0.2 * pulse + 0.07).toFixed(3) + ")",
          "rgba(150,200,255,0.5)");
      });
    }

    for (const tile of AB.computeAttackTiles(state, unit)) {
      const occupant = AB.unitAt(state, tile.x, tile.y);
      const hasEnemy = occupant && occupant.team === "enemy";
      highlightTile(ctx, tile.x, tile.y,
        hasEnemy
          ? "rgba(255,55,40," + (0.5 * pulse + 0.22).toFixed(3) + ")"
          : "rgba(255,70,55," + (0.34 * pulse + 0.12).toFixed(3) + ")",
        hasEnemy ? "rgba(255,190,150,1)" : "rgba(255,130,105,0.75)");
    }
  }

  /* Dotted route preview to the hovered movement tile. */
  function drawPathPreview(ctx, state) {
    const unit = state.activeUnit;
    const hover = state.hoverTile;
    if (!unit || unit.team !== "player" || !hover || state.busy) return;
    if (unit.moved && !unit.bonusMove) return;
    if (state.skillArmed) return;
    const moveRange = AB.computeMoveRange(state, unit);
    const node = moveRange.get(AB.tileKey(hover.x, hover.y));
    if (!node || !AB.canStopAt(state, unit, hover.x, hover.y)) return;
    const path = AB.pathToNode(node);
    if (path.length < 2) return;

    ctx.strokeStyle = "rgba(255,240,200,0.95)";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.setLineDash([1, 11]);
    ctx.beginPath();
    path.forEach(function (step, i) {
      const c = AB.tileCenter(step.x, step.y);
      if (i === 0) ctx.moveTo(c.x, c.y + 16);
      else ctx.lineTo(c.x, c.y + 16);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    const goal = AB.tileCenter(hover.x, hover.y);
    ctx.fillStyle = "#fff3d6";
    ctx.beginPath();
    ctx.arc(goal.x, goal.y + 16, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#7c4a1c";
    ctx.font = "bold 13px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(String(node.cost), goal.x, goal.y + 20.5);
  }

  /* Pulsing objective marker: the fort to seize or the boss to fell. */
  function drawObjectiveMarker(ctx, state, time) {
    let target = null;
    let label = "";
    if (state.map.objectiveType === "seize") {
      target = AB.findFortTile(state.map);
      label = "SEIZE";
    } else if (state.map.objectiveType === "boss") {
      const boss = AB.livingUnits(state, "enemy").find(function (u) { return u.boss; });
      if (boss) { target = { x: boss.x, y: boss.y }; label = "BOSS"; }
    }
    if (!target) return;
    const corner = AB.tileCorner(target.x, target.y);
    const pulse = 0.65 + Math.sin(time * 0.006) * 0.35;
    ctx.strokeStyle = "rgba(255,205,90," + pulse.toFixed(3) + ")";
    ctx.lineWidth = 3;
    ctx.strokeRect(corner.x + 3.5, corner.y + 3.5, AB.LAYOUT.tile - 7, AB.LAYOUT.tile - 7);
    ctx.font = "bold 11px Georgia, serif";
    ctx.textAlign = "center";
    const w = ctx.measureText(label).width + 12;
    ctx.fillStyle = "rgba(90,40,10,0.92)";
    ctx.fillRect(corner.x + AB.LAYOUT.tile / 2 - w / 2, corner.y - 8, w, 16);
    ctx.fillStyle = "#ffd98a";
    ctx.fillText(label, corner.x + AB.LAYOUT.tile / 2, corner.y + 4);
  }

  /* Hover / keyboard cursor frame. */
  function drawCursor(ctx, state, time) {
    const tile = state.cursorTile || state.hoverTile;
    if (!tile) return;
    const corner = AB.tileCorner(tile.x, tile.y);
    const size = AB.LAYOUT.tile;
    const arm = 15;
    ctx.strokeStyle = "rgba(255,243,214," +
      (0.75 + Math.sin(time * 0.008) * 0.25).toFixed(3) + ")";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    const corners = [
      [corner.x + 3, corner.y + 3, 1, 1],
      [corner.x + size - 3, corner.y + 3, -1, 1],
      [corner.x + 3, corner.y + size - 3, 1, -1],
      [corner.x + size - 3, corner.y + size - 3, -1, -1],
    ];
    ctx.beginPath();
    for (const [cx, cy, dx, dy] of corners) {
      ctx.moveTo(cx + dx * arm, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * arm);
    }
    ctx.stroke();
  }

  /* The whole board: frame, tiles, highlights, marker, cursor. */
  AB.drawBoard = function drawBoard(ctx, state, time) {
    const L = AB.LAYOUT;
    ctx.save();
    const shake = AB.fx.shakeOffset(state);
    ctx.translate(shake.x, shake.y);

    /* Wooden frame with a gold inner line. */
    ctx.fillStyle = "#33200f";
    ctx.fillRect(L.boardX - 8, L.boardY - 8, L.tile * AB.GRID_W + 16, L.tile * AB.GRID_H + 16);
    ctx.strokeStyle = "#a8743a";
    ctx.lineWidth = 2;
    ctx.strokeRect(L.boardX - 8.5, L.boardY - 8.5, L.tile * AB.GRID_W + 17, L.tile * AB.GRID_H + 17);
    ctx.strokeStyle = "rgba(232,180,90,0.7)";
    ctx.strokeRect(L.boardX - 3.5, L.boardY - 3.5, L.tile * AB.GRID_W + 7, L.tile * AB.GRID_H + 7);

    for (let y = 0; y < AB.GRID_H; y += 1) {
      for (let x = 0; x < AB.GRID_W; x += 1) {
        const corner = AB.tileCorner(x, y);
        AB.drawTerrainTile(ctx, state, x, y, corner.x, corner.y, L.tile, time);
      }
    }

    drawRangeHighlights(ctx, state, time);
    drawObjectiveMarker(ctx, state, time);
    drawPathPreview(ctx, state);
    AB.drawUnits(ctx, state, time);
    AB.fx.draw(ctx, state);
    drawCursor(ctx, state, time);
    ctx.restore();
  };

  /* Soft vignette to seat the frame. */
  AB.drawVignette = function drawVignette(ctx) {
    const grad = ctx.createRadialGradient(640, 350, 380, 640, 360, 860);
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(1, "rgba(10,4,2,0.5)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1280, 720);
  };
})(window.AB = window.AB || {});
