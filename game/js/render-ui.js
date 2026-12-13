/*
 * render-ui.js — every panel, bar, card, and button around the board.
 *
 * The interface answers four questions at all times, without clicks:
 *   Who acts next?        the turn-order bar across the top
 *   What must I do?       map name, objective, and enemy force (panel top)
 *   Who am I commanding?  the active unit card with full stats and skill
 *   What will happen?     the attack forecast when hovering an enemy
 * Buttons drawn here register themselves in state.buttons so input.js
 * can hit-test clicks against exactly what was painted.
 */
(function (AB) {
  "use strict";

  const INK = "#f3e5cf";
  const DIM = "#c9a877";
  const GOLD = "#e8b45a";

  /* Dark wood-and-parchment panel with a gold edge. */
  function panel(ctx, x, y, w, h) {
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, "rgba(46,30,18,0.96)");
    grad.addColorStop(1, "rgba(30,19,12,0.96)");
    ctx.fillStyle = grad;
    AB.roundedRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = "#a8743a";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = "rgba(232,180,90,0.35)";
    ctx.lineWidth = 1;
    AB.roundedRect(ctx, x + 4, y + 4, w - 8, h - 8, 7);
    ctx.stroke();
  }
  AB.uiPanel = panel;

  /* Word-wrap text into lines that fit maxWidth at the current font. */
  function wrapText(ctx, text, maxWidth) {
    const words = String(text).split(/\s+/);
    const lines = [];
    let line = "";
    for (const word of words) {
      const trial = line ? line + " " + word : word;
      if (ctx.measureText(trial).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = trial;
      }
    }
    if (line) lines.push(line);
    return lines;
  }
  AB.wrapText = wrapText;

  function drawWrapped(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    const lines = wrapText(ctx, text, maxWidth).slice(0, maxLines || 4);
    lines.forEach(function (line, i) {
      ctx.fillText(line, x, y + i * lineHeight);
    });
    return y + lines.length * lineHeight;
  }

  /*
   * A clickable button. Registers { id, x, y, w, h, disabled } in
   * state.buttons; input.js dispatches clicks by id.
   */
  AB.uiButton = function uiButton(ctx, state, id, x, y, w, h, label, opts) {
    const options = opts || {};
    const hovered = state.mouse &&
      state.mouse.x >= x && state.mouse.x <= x + w &&
      state.mouse.y >= y && state.mouse.y <= y + h;
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    if (options.disabled) {
      grad.addColorStop(0, "#4a3a2c");
      grad.addColorStop(1, "#382a1e");
    } else if (options.primary) {
      grad.addColorStop(0, hovered ? "#c96a2e" : "#a8542c");
      grad.addColorStop(1, hovered ? "#9a4a20" : "#7c3f1c");
    } else {
      grad.addColorStop(0, hovered ? "#6b4a2c" : "#553a22");
      grad.addColorStop(1, hovered ? "#4e341e" : "#3e2a18");
    }
    ctx.fillStyle = grad;
    AB.roundedRect(ctx, x, y, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = options.disabled ? "#6b563e" : GOLD;
    ctx.lineWidth = hovered && !options.disabled ? 2.6 : 1.8;
    ctx.stroke();
    ctx.font = "bold " + (options.fontSize || 16) + "px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillStyle = options.disabled ? "#9a8668" : "#fff3d6";
    ctx.fillText(label, x + w / 2, y + h / 2 + (options.fontSize || 16) * 0.36);
    state.buttons.push({ id: id, x: x, y: y, w: w, h: h, disabled: Boolean(options.disabled) });
  };

  /* ---------------- Top bar: title + turn order ---------------- */

  function drawTurnOrderChip(ctx, entry, x, y, time) {
    const unit = entry.unit;
    const def = AB.CLASSES[unit.cls];
    const w = 66;
    const h = 76;
    ctx.save();
    if (entry.nextRound) ctx.globalAlpha = 0.45;
    ctx.fillStyle = entry.active ? "rgba(122,74,28,0.97)" : "rgba(38,24,15,0.94)";
    AB.roundedRect(ctx, x, y, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = entry.active ? "#ffd98a"
      : unit.team === "player" ? "#5aa2ff" : "#ff5a4d";
    ctx.lineWidth = entry.active ? 3.2 : 2;
    ctx.stroke();
    if (entry.active) {
      ctx.strokeStyle = "rgba(255,217,138," +
        (0.5 + Math.sin(time * 0.008) * 0.4).toFixed(3) + ")";
      ctx.lineWidth = 1.6;
      AB.roundedRect(ctx, x - 3, y - 3, w + 6, h + 6, 10);
      ctx.stroke();
    }
    AB.drawUnitFigure(ctx, unit, x + w / 2, y + 52, 0.66, time);
    /* HP sliver */
    ctx.fillStyle = "#3a1414";
    ctx.fillRect(x + 7, y + 56, w - 14, 5);
    ctx.fillStyle = unit.hp / unit.maxHp > 0.35 ? "#58c96a" : "#e04a3a";
    ctx.fillRect(x + 7, y + 56, (w - 14) * Math.max(0, unit.hp / unit.maxHp), 5);
    ctx.font = "bold 10.5px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillStyle = INK;
    const shortName = unit.name.split(" ").slice(-1)[0];
    ctx.fillText(shortName, x + w / 2, y + 73);
    ctx.textAlign = "left";
    ctx.fillStyle = def.accent;
    ctx.font = "bold 12px Georgia, serif";
    ctx.fillText(def.icon, x + 5, y + 15);
    ctx.textAlign = "right";
    ctx.fillStyle = DIM;
    ctx.font = "bold 10px Georgia, serif";
    ctx.fillText("SPD " + unit.spd, x + w - 5, y + 14);
    ctx.restore();
  }

  AB.drawTopBar = function drawTopBar(ctx, state, time) {
    ctx.fillStyle = "rgba(24,14,9,0.88)";
    ctx.fillRect(0, 0, 1280, AB.LAYOUT.topBarH);
    ctx.fillStyle = "#a8743a";
    ctx.fillRect(0, AB.LAYOUT.topBarH - 2, 1280, 2);

    ctx.textAlign = "left";
    ctx.fillStyle = GOLD;
    ctx.font = "bold 31px Georgia, serif";
    ctx.fillText("⚑ ASHEN BANNER", 18, 42);
    ctx.fillStyle = INK;
    ctx.font = "bold 15px Georgia, serif";
    ctx.fillText("EMBER TACTICS", 20, 66);
    ctx.fillStyle = DIM;
    ctx.font = "14px Georgia, serif";
    ctx.fillText(
      "Map " + (state.mapIndex + 1) + "/3 · Round " + Math.max(1, state.round) +
      " · Heroes " + AB.livingUnits(state, "player").length +
      " vs Host " + AB.livingUnits(state, "enemy").length,
      20, 90);

    ctx.fillStyle = GOLD;
    ctx.font = "bold 13px Georgia, serif";
    ctx.fillText("TURN ORDER ▸", 348, 16);
    ctx.fillStyle = DIM;
    ctx.font = "12px Georgia, serif";
    ctx.fillText("fastest acts first · blue = heroes · red = Ashen Host", 452, 16);

    const upcoming = AB.upcomingOrder(state, 12);
    upcoming.forEach(function (entry, i) {
      drawTurnOrderChip(ctx, entry, 348 + i * 76, 21, time);
    });
  };

  /* ---------------- Side panel ---------------- */

  function drawObjectiveBlock(ctx, state, x, y, w) {
    ctx.textAlign = "left";
    ctx.fillStyle = GOLD;
    ctx.font = "bold 23px Georgia, serif";
    ctx.fillText(state.map.name, x, y + 22);
    ctx.fillStyle = INK;
    ctx.font = "italic 14.5px Georgia, serif";
    let cursor = drawWrapped(ctx, state.map.subtitle, x, y + 44, w, 19, 2);
    ctx.fillStyle = "#ffd98a";
    ctx.font = "bold 15.5px Georgia, serif";
    cursor = drawWrapped(ctx, "⚑ " + state.map.objective, x, cursor + 4, w, 20, 2);
    ctx.fillStyle = "#ffb3a0";
    ctx.font = "bold 14px Georgia, serif";
    drawWrapped(ctx, "Enemy force: " + AB.describeEnemyForce(state), x, cursor + 4, w, 18, 2);
    return y + 112;
  }

  /* The active (or inspected) unit's full card. */
  function drawUnitCard(ctx, state, unit, x, y, w, time) {
    const def = AB.CLASSES[unit.cls];
    panel(ctx, x, y, w, 126);
    /* Portrait medallion */
    ctx.fillStyle = unit.team === "player" ? "rgba(38,66,110,0.9)" : "rgba(110,38,32,0.9)";
    ctx.beginPath();
    ctx.arc(x + 52, y + 62, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = unit.team === "player" ? "#5aa2ff" : "#ff5a4d";
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.arc(x + 52, y + 62, 43, 0, Math.PI * 2);
    ctx.clip();
    AB.drawUnitFigure(ctx, unit, x + 52, y + 104, 1.05, time);
    ctx.restore();

    const tx = x + 108;
    ctx.textAlign = "left";
    ctx.fillStyle = INK;
    ctx.font = "bold 21px Georgia, serif";
    ctx.fillText(unit.name, tx, y + 28);
    ctx.fillStyle = def.accent;
    ctx.font = "bold 15px Georgia, serif";
    ctx.fillText(def.icon + " " + def.title + " · Level " + unit.level +
      (unit.boss ? " · BOSS" : ""), tx, y + 49);

    /* HP bar */
    const barW = w - 108 - 18;
    ctx.fillStyle = "#3a1414";
    AB.roundedRect(ctx, tx, y + 58, barW, 16, 5);
    ctx.fill();
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = frac > 0.5 ? "#58c96a" : frac > 0.25 ? "#e8b45a" : "#e04a3a";
    if (frac > 0) {
      AB.roundedRect(ctx, tx, y + 58, Math.max(10, barW * frac), 16, 5);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(255,235,200,0.55)";
    ctx.lineWidth = 1.2;
    AB.roundedRect(ctx, tx, y + 58, barW, 16, 5);
    ctx.stroke();
    ctx.font = "bold 13px Georgia, serif";
    ctx.fillStyle = "#fff3d6";
    ctx.fillText("HP " + unit.hp + " / " + unit.maxHp, tx + 8, y + 70.5);
    if (unit.team === "player") {
      ctx.textAlign = "right";
      ctx.fillStyle = DIM;
      ctx.fillText("XP " + unit.xp + "/" + AB.xpForNextLevel(unit.level), tx + barW - 8, y + 70.5);
      ctx.textAlign = "left";
    }

    /* Stat line */
    const range = AB.effectiveRange(state, unit);
    const rangeText = range.min === range.max ? String(range.max)
      : range.min + "–" + range.max;
    ctx.font = "bold 15.5px Georgia, serif";
    ctx.fillStyle = INK;
    const stats = "ATK " + AB.effectiveAtk(unit) +
      (unit.buffAtk ? " (+" + unit.buffAtk + ")" : "") +
      "   DEF " + unit.def +
      "   MOV " + unit.mov +
      "   RNG " + rangeText +
      "   SPD " + unit.spd +
      "   CRIT " + unit.crit + "%";
    ctx.fillText(stats, tx, y + 96);

    /* Skill line */
    ctx.font = "13.5px Georgia, serif";
    ctx.fillStyle = AB.skillReady(unit) ? "#ffd98a" : DIM;
    const skillText = "✦ " + def.skill.name +
      (AB.skillReady(unit) ? " — ready" : " — ready in " + unit.skillCd + " round(s)") +
      (def.skill.desc ? ": " + def.skill.desc : "");
    drawWrapped(ctx, skillText, tx, y + 117, w - 108 - 14, 17, 1);
  }

  /* Forecast card when an enemy (or skill target) is hovered. */
  function drawForecast(ctx, state, x, y, w) {
    const unit = state.activeUnit;
    const hover = state.hoverTile;
    let target = hover ? AB.unitAt(state, hover.x, hover.y) : null;
    if (state.forecastTarget && state.forecastTarget.alive) {
      target = state.forecastTarget;
    }
    panel(ctx, x, y, w, 90);
    ctx.textAlign = "left";
    if (!unit || unit.team !== "player") {
      ctx.fillStyle = GOLD;
      ctx.font = "bold 16px Georgia, serif";
      ctx.fillText("The Ashen Host is moving…", x + 16, y + 34);
      ctx.fillStyle = DIM;
      ctx.font = "14.5px Georgia, serif";
      drawWrapped(ctx,
        "Watch the turn-order bar: your next hero acts when their chip reaches the front.",
        x + 16, y + 58, w - 32, 19, 2);
      return;
    }
    if (target && target.team === "enemy" &&
        (AB.inAttackRange(state, unit, target.x, target.y) || state.skillArmed)) {
      const forecast = AB.forecastAttack(state, unit, target,
        state.skillArmed ? { noCounter: true } : {});
      ctx.fillStyle = GOLD;
      ctx.font = "bold 16.5px Georgia, serif";
      ctx.fillText("⚔ " + unit.name + "  →  " + target.name, x + 16, y + 27);
      ctx.font = "bold 19px Georgia, serif";
      ctx.fillStyle = INK;
      ctx.fillText(
        "Damage " + forecast.damage +
        "   Hit " + forecast.hit + "%" +
        "   Crit " + forecast.crit + "% (" + forecast.critDamage + ")",
        x + 16, y + 56);
      ctx.font = "15px Georgia, serif";
      if (forecast.lethal) {
        ctx.fillStyle = "#8affb0";
        ctx.fillText("☠ This blow would slay " + target.name + "!", x + 16, y + 81);
      } else if (forecast.counter) {
        ctx.fillStyle = "#ffb3a0";
        ctx.fillText("Counter: " + forecast.counter.damage + " damage · " +
          forecast.counter.hit + "% hit · " + forecast.counter.crit + "% crit",
          x + 16, y + 81);
      } else {
        ctx.fillStyle = "#8affb0";
        ctx.fillText("No counterattack — they cannot reach you.", x + 16, y + 81);
      }
      return;
    }
    /* Guidance when nothing is targeted. */
    ctx.fillStyle = GOLD;
    ctx.font = "bold 16px Georgia, serif";
    ctx.fillText(state.skillArmed
      ? "✦ Choose a glowing target for " + AB.CLASSES[unit.cls].skill.name
      : "⚑ " + unit.name + " to act", x + 16, y + 30);
    ctx.fillStyle = INK;
    ctx.font = "15px Georgia, serif";
    const hint = state.skillArmed
      ? "Click a gold-ringed unit to unleash the skill. Esc cancels."
      : unit.moved
        ? "Click a red-ringed enemy to attack, use the skill, or Wait to end the activation."
        : "Blue tiles: move. Red tiles: attack range. Hover an enemy for the forecast, then click to strike.";
    drawWrapped(ctx, hint, x + 16, y + 56, w - 32, 20, 2);
  }

  function drawActionButtons(ctx, state, x, y, w) {
    const unit = state.activeUnit;
    const isPlayerTurn = unit && unit.team === "player" && !state.busy &&
      state.screen === "battle";
    const skill = unit ? AB.CLASSES[unit.cls].skill : null;
    const gap = 10;
    const bw = (w - gap * 2) / 3;
    AB.uiButton(ctx, state, "skill", x, y, bw, 46,
      skill ? "✦ " + skill.name : "✦ Skill",
      {
        disabled: !isPlayerTurn || !AB.skillReady(unit),
        primary: state.skillArmed,
        fontSize: skill && skill.name.length > 14 ? 14 : 16,
      });
    AB.uiButton(ctx, state, "undo", x + bw + gap, y, bw, 46, "↩ Undo Move",
      { disabled: !isPlayerTurn || !state.undoSnapshot });
    AB.uiButton(ctx, state, "wait", x + (bw + gap) * 2, y, bw, 46, "⏭ Wait",
      { disabled: !isPlayerTurn, primary: true });
  }

  function drawBattleLog(ctx, state, x, y, w, h) {
    panel(ctx, x, y, w, h);
    ctx.textAlign = "left";
    ctx.fillStyle = GOLD;
    ctx.font = "bold 14px Georgia, serif";
    ctx.fillText("BATTLE LOG", x + 14, y + 21);
    const lines = state.log.slice(-5);
    ctx.font = "14px Georgia, serif";
    lines.forEach(function (entry, i) {
      ctx.fillStyle = entry.kind === "good" ? "#a8e6b0"
        : entry.kind === "bad" ? "#ffb3a0"
        : entry.kind === "round" ? GOLD : INK;
      const text = entry.text.length > 62
        ? entry.text.slice(0, 61) + "…" : entry.text;
      ctx.fillText(text, x + 14, y + 36 + i * 15);
    });
  }

  AB.drawSidePanel = function drawSidePanel(ctx, state, time) {
    const L = AB.LAYOUT;
    const x = L.panelX;
    const y = L.panelY;
    const w = L.panelW;
    panel(ctx, x, y, w, L.panelH);
    const innerX = x + 18;
    const innerW = w - 36;
    let cursor = drawObjectiveBlock(ctx, state, innerX, y + 6, innerW);
    const cardUnit = state.inspectUnit && state.inspectUnit.alive
      ? state.inspectUnit : state.activeUnit;
    if (cardUnit) drawUnitCard(ctx, state, cardUnit, innerX, cursor + 2, innerW, time);
    cursor += 132;
    drawForecast(ctx, state, innerX, cursor, innerW);
    cursor += 96;
    drawActionButtons(ctx, state, innerX, cursor, innerW);
    cursor += 52;
    drawBattleLog(ctx, state, innerX, cursor, innerW, y + L.panelH - cursor - 14);
  };

  /* ---------------- Bottom bar ---------------- */

  AB.drawBottomBar = function drawBottomBar(ctx, state) {
    const y = AB.LAYOUT.bottomY;
    ctx.fillStyle = "rgba(24,14,9,0.88)";
    ctx.fillRect(0, y, 1280, 720 - y);
    ctx.fillStyle = "#a8743a";
    ctx.fillRect(0, y, 1280, 2);

    ctx.textAlign = "left";
    const hover = state.hoverTile;
    ctx.font = "bold 15px Georgia, serif";
    ctx.fillStyle = GOLD;
    let inspector = "Hover a tile to inspect its terrain.";
    if (hover) {
      inspector = AB.terrainSummary(state, hover.x, hover.y);
      const occupant = AB.unitAt(state, hover.x, hover.y);
      if (occupant) {
        inspector += "  ·  " + occupant.name + " (" +
          AB.CLASSES[occupant.cls].title + ", HP " +
          occupant.hp + "/" + occupant.maxHp + ")";
      }
    }
    ctx.fillText(inspector, 18, y + 30);
    ctx.fillStyle = DIM;
    ctx.font = "13.5px Georgia, serif";
    ctx.fillText(
      "Mouse: move / attack / skill   ·   Arrows or WASD: cursor   ·   Enter: confirm   ·   " +
      "Esc: cancel   ·   E: wait   ·   R: restart map   ·   M: mute",
      18, y + 56);

    AB.uiButton(ctx, state, "mute", 1052, y + 14, 96, 44,
      AB.audio.muted ? "🔇 Muted" : "🔊 Sound", { fontSize: 15 });
    AB.uiButton(ctx, state, "restart", 1158, y + 14, 106, 44, "↻ Restart",
      { fontSize: 15 });
  };

  /* Centre banner for map intros and victory/defeat beats. */
  AB.drawBanner = function drawBanner(ctx, state, time) {
    const banner = state.banner;
    if (!banner || time > banner.until) return;
    const remaining = banner.until - time;
    const alpha = Math.min(1, remaining / 500, (banner.until - banner.from) / 400);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.fillStyle = "rgba(16,8,5,0.78)";
    ctx.fillRect(0, 268, 1280, 150);
    ctx.fillStyle = GOLD;
    ctx.fillRect(0, 268, 1280, 2);
    ctx.fillRect(0, 416, 1280, 2);
    ctx.textAlign = "center";
    ctx.font = "bold 46px Georgia, serif";
    ctx.fillStyle = "#ffd98a";
    ctx.fillText(banner.title, 640, 336);
    ctx.font = "italic 20px Georgia, serif";
    ctx.fillStyle = INK;
    ctx.fillText(banner.sub || "", 640, 374);
    ctx.restore();
  };

  /* ---------------- Between-mission level-up ---------------- */

  AB.drawLevelUpScreen = function drawLevelUpScreen(ctx, state, time) {
    const choice = state.levelUpChoice;
    ctx.textAlign = "center";
    ctx.fillStyle = GOLD;
    ctx.font = "bold 44px Georgia, serif";
    ctx.fillText("⚑ VICTORY — THE BANNER ADVANCES", 640, 84);
    ctx.fillStyle = INK;
    ctx.font = "italic 19px Georgia, serif";
    ctx.fillText(state.map.name + " is won. The company rests, mends, and grows stronger.",
      640, 118);

    if (!choice) return;
    const unit = choice.unit;
    const def = AB.CLASSES[unit.cls];
    ctx.fillStyle = "#ffd98a";
    ctx.font = "bold 27px Georgia, serif";
    ctx.fillText(unit.name + " reached Level " + unit.level + " — choose an upgrade",
      640, 168);
    ctx.fillStyle = DIM;
    ctx.font = "15px Georgia, serif";
    ctx.fillText(def.icon + " " + def.title + " · HP " + unit.hp + "/" + unit.maxHp +
      " · ATK " + unit.atk + " · DEF " + unit.def + " · MOV " + unit.mov +
      " · SPD " + unit.spd + " · CRIT " + unit.crit + "%" +
      (state.pendingLevelUps.length
        ? "   ·   " + state.pendingLevelUps.length + " more hero(es) to reward"
        : ""),
      640, 194);

    AB.drawUnitFigure(ctx, unit, 640, 300, 1.5, time);

    const cardW = 330;
    const cardH = 196;
    const startX = 640 - (cardW * 3 + 28 * 2) / 2;
    choice.options.forEach(function (upgrade, i) {
      const x = startX + i * (cardW + 28);
      const y = 330;
      const hovered = state.mouse && state.mouse.x >= x && state.mouse.x <= x + cardW &&
        state.mouse.y >= y && state.mouse.y <= y + cardH;
      panel(ctx, x, y, cardW, cardH);
      if (hovered) {
        ctx.strokeStyle = "#ffd98a";
        ctx.lineWidth = 3.4;
        AB.roundedRect(ctx, x, y, cardW, cardH, 10);
        ctx.stroke();
      }
      ctx.font = "44px Georgia, serif";
      ctx.fillStyle = GOLD;
      ctx.fillText(upgrade.icon, x + cardW / 2, y + 62);
      ctx.font = "bold 24px Georgia, serif";
      ctx.fillStyle = INK;
      ctx.fillText(upgrade.name, x + cardW / 2, y + 104);
      ctx.font = "16.5px Georgia, serif";
      ctx.fillStyle = DIM;
      const lines = wrapText(ctx, upgrade.detail, cardW - 44);
      lines.forEach(function (line, li) {
        ctx.fillText(line, x + cardW / 2, y + 134 + li * 22);
      });
      ctx.font = "bold 14px Georgia, serif";
      ctx.fillStyle = "#ffd98a";
      ctx.fillText("Click to choose  ·  key " + (i + 1), x + cardW / 2, y + cardH - 18);
      state.buttons.push({ id: "upgrade" + i, x: x, y: y, w: cardW, h: cardH, disabled: false });
    });

    /* Squad strip along the bottom. */
    const heroes = state.units.filter(function (u) { return u.team === "player"; });
    heroes.forEach(function (hero, i) {
      const x = 190 + i * 152;
      ctx.save();
      if (!hero.alive) ctx.globalAlpha = 0.35;
      AB.drawUnitFigure(ctx, hero, x, 648, 0.95, time);
      ctx.font = "bold 13px Georgia, serif";
      ctx.fillStyle = hero === unit ? "#ffd98a" : INK;
      ctx.fillText(hero.name.split(" ").slice(-1)[0] + " · Lv" + hero.level, x, 672);
      ctx.fillStyle = DIM;
      ctx.font = "12.5px Georgia, serif";
      ctx.fillText(hero.alive ? "HP " + hero.hp + "/" + hero.maxHp : "fallen", x, 690);
      ctx.restore();
    });
  };

  /* ---------------- Campaign victory / defeat ---------------- */

  AB.campaignRank = function campaignRank(state) {
    const score = 100 - state.stats.unitsLost * 18 -
      Math.max(0, state.stats.totalRounds - 18) * 2;
    if (score >= 88) return "S";
    if (score >= 72) return "A";
    if (score >= 52) return "B";
    return "C";
  };

  AB.drawEndScreen = function drawEndScreen(ctx, state, time) {
    const won = state.screen === "victory";
    ctx.textAlign = "center";
    ctx.fillStyle = won ? "#ffd98a" : "#ff9a8a";
    ctx.font = "bold 52px Georgia, serif";
    ctx.fillText(won ? "⚑ THE BANNER RISES AGAIN" : "☠ THE BANNER HAS FALLEN", 640, 104);
    ctx.fillStyle = INK;
    ctx.font = "italic 20px Georgia, serif";
    ctx.fillText(won
      ? "Vargo's reign ends in cinders. The Ford, the Causeway, and the Throne are free."
      : "The company breaks on " + state.map.name + ". The embers remember, and so will you.",
      640, 140);

    const heroes = state.units.filter(function (u) { return u.team === "player"; });
    const mvp = heroes.slice().sort(function (a, b) {
      return ((b.damageDealt || 0) + (b.healingDone || 0)) -
        ((a.damageDealt || 0) + (a.healingDone || 0));
    })[0];

    panel(ctx, 300, 176, 680, 300);
    ctx.textAlign = "left";
    ctx.font = "bold 21px Georgia, serif";
    ctx.fillStyle = GOLD;
    ctx.fillText("CAMPAIGN RECORD", 340, 216);
    const rows = [
      ["Maps conquered", won ? "3 / 3" : state.mapIndex + " / 3"],
      ["Rounds fought", String(state.stats.totalRounds)],
      ["Enemies defeated", String(state.stats.kills)],
      ["Heroes lost", String(state.stats.unitsLost)],
      ["Most valuable hero", mvp ? mvp.name + " (" +
        AB.CLASSES[mvp.cls].title + ")" : "—"],
      ["Damage dealt by MVP", String(mvp ? mvp.damageDealt || 0 : 0)],
    ];
    ctx.font = "18px Georgia, serif";
    rows.forEach(function (row, i) {
      const y = 254 + i * 36;
      ctx.fillStyle = DIM;
      ctx.fillText(row[0], 340, y);
      ctx.fillStyle = INK;
      ctx.textAlign = "right";
      ctx.fillText(row[1], 800, y);
      ctx.textAlign = "left";
    });
    if (mvp) AB.drawUnitFigure(ctx, mvp, 880, 420, 1.6, time);

    if (won) {
      ctx.textAlign = "center";
      ctx.font = "bold 20px Georgia, serif";
      ctx.fillStyle = DIM;
      ctx.fillText("TACTICIAN RANK", 640, 528);
      ctx.font = "bold 92px Georgia, serif";
      ctx.fillStyle = GOLD;
      ctx.fillText(AB.campaignRank(state), 640, 618);
    }

    AB.uiButton(ctx, state, "playAgain", 470, 636, 340, 52,
      won ? "⚑ Play the Campaign Again" : "↻ Retry This Map",
      { primary: true, fontSize: 19 });
    if (!won) {
      AB.uiButton(ctx, state, "restartCampaign", 830, 636, 300, 52,
        "Restart Campaign", { fontSize: 17 });
    }
  };
})(window.AB = window.AB || {});
