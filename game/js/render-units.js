/*
 * render-units.js — the little armoured figures who fight the campaign.
 *
 * Each unit is drawn from primitives in its class colours: cape, armoured
 * body, head with helmet/hood/hat, and a signature weapon (sword and
 * shield, bow, staff with a glowing orb, mace, winged lance, twin
 * daggers, axe, or the Warlord's greatsword and crown). Around the figure:
 * a team ring (blue heroes, red Host), an HP bar with numbers, a level
 * badge, and a class icon — everything the player needs at a glance.
 */
(function (AB) {
  "use strict";

  /* Render position in tile coords (animation may offset it from x/y). */
  function renderPos(unit) {
    return {
      x: unit.renderX === undefined ? unit.x : unit.renderX,
      y: unit.renderY === undefined ? unit.y : unit.renderY,
    };
  }

  function roundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
  AB.roundedRect = roundedRect;

  /* Weapon in the figure's right hand, drawn around (hx, hy). */
  function drawWeapon(ctx, weapon, hx, hy, accent, facing) {
    ctx.save();
    ctx.translate(hx, hy);
    ctx.scale(facing, 1);
    ctx.lineCap = "round";
    if (weapon === "sword" || weapon === "greatsword") {
      const len = weapon === "greatsword" ? 34 : 26;
      ctx.strokeStyle = "#e8ecf4";
      ctx.lineWidth = weapon === "greatsword" ? 5 : 4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(len * 0.72, -len * 0.72);
      ctx.stroke();
      ctx.strokeStyle = "#8a6a3a";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-3, 4);
      ctx.lineTo(4, -3);
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(-4, 5, 3.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (weapon === "bow") {
      ctx.strokeStyle = "#7c4a24";
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.arc(4, 0, 17, -1.15, 1.15);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,243,214,0.85)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(4 + Math.cos(-1.15) * 17, Math.sin(-1.15) * 17);
      ctx.lineTo(4 + Math.cos(1.15) * 17, Math.sin(1.15) * 17);
      ctx.stroke();
      ctx.strokeStyle = "#ffd98a";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.lineTo(17, 0);
      ctx.stroke();
      ctx.fillStyle = "#ff7a3c";
      ctx.beginPath();
      ctx.moveTo(17, -3.4);
      ctx.lineTo(23, 0);
      ctx.lineTo(17, 3.4);
      ctx.closePath();
      ctx.fill();
    } else if (weapon === "staff") {
      ctx.strokeStyle = "#6b4a2a";
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(-2, 16);
      ctx.lineTo(7, -24);
      ctx.stroke();
      const glow = ctx.createRadialGradient(8, -27, 1, 8, -27, 13);
      glow.addColorStop(0, "rgba(255,255,255,0.95)");
      glow.addColorStop(0.4, accent);
      glow.addColorStop(1, "rgba(255,140,60,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(8, -27, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff3d6";
      ctx.beginPath();
      ctx.arc(8, -27, 4.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (weapon === "mace") {
      ctx.strokeStyle = "#6b4a2a";
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.lineTo(9, -12);
      ctx.stroke();
      ctx.fillStyle = "#c8ccd8";
      ctx.beginPath();
      ctx.arc(11, -15, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(11, -15, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (weapon === "lance") {
      ctx.strokeStyle = "#a8743a";
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(-12, 14);
      ctx.lineTo(20, -20);
      ctx.stroke();
      ctx.fillStyle = "#e8ecf4";
      ctx.beginPath();
      ctx.moveTo(20, -20);
      ctx.lineTo(30, -28);
      ctx.lineTo(24, -14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(14, -13);
      ctx.lineTo(24, -8);
      ctx.lineTo(12, -4);
      ctx.closePath();
      ctx.fill();
    } else if (weapon === "dagger") {
      ctx.strokeStyle = "#e8ecf4";
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(15, -11);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-16, 6);
      ctx.lineTo(-4, -4);
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(0, 1, 2.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (weapon === "axe") {
      ctx.strokeStyle = "#6b4a2a";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-4, 12);
      ctx.lineTo(10, -16);
      ctx.stroke();
      ctx.fillStyle = "#c8ccd8";
      ctx.beginPath();
      ctx.moveTo(8, -20);
      ctx.quadraticCurveTo(26, -16, 24, 0);
      ctx.quadraticCurveTo(14, -4, 8, -2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /* Shield on the left arm for knights and raiders. */
  function drawShield(ctx, hx, hy, color, accent) {
    ctx.save();
    ctx.translate(hx, hy);
    ctx.fillStyle = color;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-9, -12);
    ctx.lineTo(9, -12);
    ctx.lineTo(9, 4);
    ctx.quadraticCurveTo(9, 13, 0, 17);
    ctx.quadraticCurveTo(-9, 13, -9, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /* Headgear by class: helm plume, hood, wizard hat, crown, circlet. */
  function drawHeadgear(ctx, unit, def, cx, cy, r) {
    ctx.fillStyle = def.color;
    if (unit.boss) {
      ctx.fillStyle = "#e8b45a";
      ctx.beginPath();
      ctx.moveTo(cx - r, cy - r * 0.55);
      ctx.lineTo(cx - r, cy - r * 1.25);
      ctx.lineTo(cx - r * 0.45, cy - r * 0.8);
      ctx.lineTo(cx, cy - r * 1.45);
      ctx.lineTo(cx + r * 0.45, cy - r * 0.8);
      ctx.lineTo(cx + r, cy - r * 1.25);
      ctx.lineTo(cx + r, cy - r * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#c33d2e";
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.78, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (unit.cls === "bannerKnight" || unit.cls === "ashBrute") {
      ctx.beginPath();
      ctx.arc(cx, cy - 1, r + 1.5, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(cx - r - 1.5, cy - 3, (r + 1.5) * 2, 4);
      ctx.fillStyle = def.accent;
      ctx.beginPath();
      ctx.ellipse(cx, cy - r - 4, 4, 8, 0.35, 0, Math.PI * 2);
      ctx.fill();
    } else if (unit.cls === "stormMage" || unit.cls === "hexAcolyte") {
      ctx.beginPath();
      ctx.moveTo(cx - r - 5, cy - r * 0.4);
      ctx.lineTo(cx + 3, cy - r * 2.5);
      ctx.lineTo(cx + r + 4, cy - r * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = def.accent;
      ctx.fillRect(cx - r - 5, cy - r * 0.55, (r + 5) * 2 - 2, 4);
    } else if (unit.cls === "duskRogue" || unit.cls === "emberArcher" ||
               unit.cls === "cinderBowman") {
      ctx.beginPath();
      ctx.arc(cx, cy - 1, r + 2.5, Math.PI * 0.95, Math.PI * 2.05);
      ctx.quadraticCurveTo(cx + r + 3, cy + r * 0.9, cx + r * 0.4, cy + r * 0.55);
      ctx.lineTo(cx - r * 0.4, cy + r * 0.55);
      ctx.quadraticCurveTo(cx - r - 3, cy + r * 0.9, cx - r - 2.5, cy - 1);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.strokeStyle = def.accent;
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.arc(cx, cy - 1, r + 0.5, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      ctx.fillStyle = def.accent;
      ctx.beginPath();
      ctx.arc(cx, cy - r - 1, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /* Wings for the Sky Lancer, flapping gently. */
  function drawWings(ctx, cx, cy, time, accent) {
    const flap = Math.sin(time * 0.008) * 7;
    ctx.fillStyle = "rgba(216,251,255,0.88)";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + side * 6, cy);
      ctx.quadraticCurveTo(cx + side * 30, cy - 22 - flap, cx + side * 38, cy - 6 - flap);
      ctx.quadraticCurveTo(cx + side * 26, cy - 2, cx + side * 30, cy + 8);
      ctx.quadraticCurveTo(cx + side * 16, cy + 8, cx + side * 7, cy + 10);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(cx, cy + 2, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  /*
   * One full figure at pixel centre (cx, groundY). `scale` lets the
   * level-up and victory screens reuse the same art larger.
   */
  AB.drawUnitFigure = function drawUnitFigure(ctx, unit, cx, groundY, scale, time) {
    const def = AB.CLASSES[unit.cls];
    const s = scale || 1;
    const bob = Math.sin(time * 0.004 + unit.id * 1.7) * 1.6 * s;
    ctx.save();
    ctx.translate(cx, groundY + bob);
    ctx.scale(s, s);
    if (unit.flash > 0) ctx.globalAlpha = 1;

    /* Cape behind the body. */
    ctx.fillStyle = def.cape;
    ctx.beginPath();
    ctx.moveTo(-11, -34);
    ctx.quadraticCurveTo(-19, -12, -14, 2);
    ctx.lineTo(14, 2);
    ctx.quadraticCurveTo(19, -12, 11, -34);
    ctx.closePath();
    ctx.fill();

    if (def.fly) drawWings(ctx, 0, -30, time + unit.id * 300, def.accent);

    /* Boots and armoured torso. */
    ctx.fillStyle = "#3a2c20";
    ctx.fillRect(-10, -6, 8, 7);
    ctx.fillRect(3, -6, 8, 7);
    const torso = ctx.createLinearGradient(0, -38, 0, -4);
    torso.addColorStop(0, def.color);
    torso.addColorStop(1, def.cape);
    ctx.fillStyle = torso;
    ctx.beginPath();
    ctx.moveTo(-12, -36);
    ctx.lineTo(12, -36);
    ctx.lineTo(9, -5);
    ctx.lineTo(-9, -5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(255,235,200,0.35)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-12, -27);
    ctx.lineTo(12, -27);
    ctx.moveTo(-11, -18);
    ctx.lineTo(11, -18);
    ctx.stroke();
    /* Belt and class emblem. */
    ctx.fillStyle = "#4a3220";
    ctx.fillRect(-10, -11, 20, 5);
    ctx.fillStyle = def.accent;
    ctx.font = "bold 13px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(def.icon, 0, -24);

    /* Arms. */
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 6.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-10, -32);
    ctx.lineTo(-16, -18);
    ctx.moveTo(10, -32);
    ctx.lineTo(16, -20);
    ctx.stroke();

    if (unit.cls === "bannerKnight" || unit.cls === "ashRaider") {
      drawShield(ctx, -18, -18, def.color, def.accent);
    }
    drawWeapon(ctx, def.weapon, 16, -20, def.accent, unit.team === "player" ? 1 : -1);

    /* Head: skin, eyes, headgear. */
    const headY = -46;
    ctx.fillStyle = unit.team === "player" ? "#f2c9a0" : "#d8a888";
    ctx.beginPath();
    ctx.arc(0, headY, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2a1a12";
    ctx.beginPath();
    ctx.arc(-4, headY + 1, 1.7, 0, Math.PI * 2);
    ctx.arc(4, headY + 1, 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(90,50,30,0.8)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, headY + 4.5, 3.6, 0.25, Math.PI - 0.25);
    ctx.stroke();
    drawHeadgear(ctx, unit, def, 0, headY, 11);

    /* Hit flash: a white silhouette wash. */
    if (unit.flash > 0.05) {
      ctx.globalAlpha = unit.flash * 0.75;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.ellipse(0, -28, 20, 34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  };

  /* HP bar with numbers, level badge, and status pips above a unit. */
  function drawUnitPlate(ctx, unit, cx, groundY) {
    const w = 52;
    const x = cx - w / 2;
    const y = groundY - 76;
    ctx.fillStyle = "rgba(18,10,6,0.78)";
    roundedRect(ctx, x - 2, y - 2, w + 4, 15, 4);
    ctx.fill();
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = "#3a1414";
    ctx.fillRect(x, y + 5, w, 6);
    ctx.fillStyle = frac > 0.5 ? "#58c96a" : frac > 0.25 ? "#e8b45a" : "#e04a3a";
    ctx.fillRect(x, y + 5, w * frac, 6);
    ctx.strokeStyle = "rgba(255,235,200,0.5)";
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 5.5, w - 1, 5);
    ctx.font = "bold 10.5px Georgia, serif";
    ctx.textAlign = "left";
    ctx.fillStyle = "#fff3d6";
    ctx.fillText("Lv" + unit.level, x + 1, y + 4.5);
    ctx.textAlign = "right";
    ctx.fillText(unit.hp + "/" + unit.maxHp, x + w - 1, y + 4.5);
    if (unit.buffAtk > 0) {
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffd98a";
      ctx.font = "bold 11px Georgia, serif";
      ctx.fillText("▲ATK", cx, y - 6);
    }
  }

  /*
   * All units on the board, back row first so figures overlap naturally.
   * The active unit gets a bouncing arrow and a bright ring; units who
   * have already acted this round are dimmed; the dead fade out.
   */
  AB.drawUnits = function drawUnits(ctx, state, time) {
    const sorted = state.units.slice().sort(function (a, b) {
      const pa = renderPos(a);
      const pb = renderPos(b);
      return pa.y - pb.y;
    });
    for (const unit of sorted) {
      if (!unit.alive && unit.deathFade <= 0) continue;
      const pos = renderPos(unit);
      const center = AB.tileCenter(pos.x, pos.y);
      const groundY = center.y + 26;
      const isActive = state.activeUnit === unit && unit.alive;
      const scale = unit.boss ? 1.18 : 1;

      ctx.save();
      if (!unit.alive) ctx.globalAlpha = unit.deathFade;
      else if (unit.acted && !isActive) ctx.globalAlpha = 0.62;

      /* Team ring + soft shadow. */
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.beginPath();
      ctx.ellipse(center.x, groundY + 3, 24 * scale, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = unit.team === "player" ? "#5aa2ff" : "#ff5a4d";
      ctx.lineWidth = isActive ? 4 : 2.6;
      ctx.beginPath();
      ctx.ellipse(center.x, groundY + 3, 25 * scale, 9, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (isActive) {
        ctx.strokeStyle = "rgba(255,217,138," +
          (0.6 + Math.sin(time * 0.007) * 0.35).toFixed(3) + ")";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(center.x, groundY + 3, 30 * scale, 11.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      AB.drawUnitFigure(ctx, unit, center.x, groundY, scale, time);
      if (unit.alive) drawUnitPlate(ctx, unit, center.x, groundY);

      if (isActive) {
        const bounce = Math.sin(time * 0.009) * 4;
        ctx.fillStyle = "#ffd98a";
        ctx.strokeStyle = "#7c4a1c";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(center.x - 10, groundY - 98 + bounce);
        ctx.lineTo(center.x + 10, groundY - 98 + bounce);
        ctx.lineTo(center.x, groundY - 83 + bounce);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  };
})(window.AB = window.AB || {});
