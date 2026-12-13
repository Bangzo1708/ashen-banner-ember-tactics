/*
 * effects.js — particles, floating numbers, and screen feel.
 *
 * Everything here is cosmetic but load-bearing for readability: damage
 * numbers tell the player what a strike did, the slash arc shows who hit
 * whom, heal sparkles confirm a mend landed, and drifting embers keep
 * the dusk battlefield alive between activations. Effects live in tile
 * coordinates and are converted to pixels at draw time.
 */
(function (AB) {
  "use strict";

  AB.fx = {};

  function ensureFx(state) {
    if (!state.fx) {
      state.fx = { particles: [], numbers: [], arcs: [], shake: 0, embers: [] };
      for (let i = 0; i < 42; i += 1) {
        state.fx.embers.push({
          x: Math.random() * 1280,
          y: Math.random() * 720,
          speed: 6 + Math.random() * 16,
          drift: Math.random() * Math.PI * 2,
          size: 1 + Math.random() * 2.2,
        });
      }
    }
    return state.fx;
  }
  AB.fx.ensure = ensureFx;

  /* Floating combat text above a unit: damage, crits, heals, misses. */
  AB.fx.damageNumber = function damageNumber(state, unit, amount, kind) {
    const fx = ensureFx(state);
    const text = kind === "miss" ? "MISS"
      : kind === "heal" ? "+" + amount
      : kind === "crit" ? amount + "!"
      : String(amount);
    fx.numbers.push({
      x: unit.x, y: unit.y, text: text, kind: kind,
      age: 0, ttl: kind === "crit" ? 1500 : 1150,
      jitter: (Math.random() - 0.5) * 0.4,
    });
  };

  function burst(state, x, y, count, colors, speed, gravity) {
    const fx = ensureFx(state);
    /* Hard cap so a long battle can never grow the particle list forever. */
    if (fx.particles.length > 650) {
      fx.particles.splice(0, fx.particles.length - 650);
    }
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const velocity = speed * (0.35 + Math.random() * 0.85);
      fx.particles.push({
        x: x, y: y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity - speed * 0.35,
        age: 0, ttl: 480 + Math.random() * 620,
        size: 2 + Math.random() * 3.4,
        color: colors[Math.floor(Math.random() * colors.length)],
        gravity: gravity,
      });
    }
  }

  /* A sword-arc slash across the defender, angled from the attacker. */
  AB.fx.slash = function slash(state, attacker, defender, heavy) {
    const fx = ensureFx(state);
    fx.arcs.push({
      x: defender.x, y: defender.y,
      angle: Math.atan2(defender.y - attacker.y, defender.x - attacker.x),
      age: 0, ttl: 340, heavy: Boolean(heavy),
    });
    burst(state, defender.x, defender.y, heavy ? 22 : 12,
      ["#ffd98a", "#ff9a4d", "#fff3d6"], 2.6, 3.2);
    fx.shake = Math.max(fx.shake, heavy ? 7 : 4);
  };

  /* Arrow streaks for a volley, from archer to target tile. */
  AB.fx.volleyArrows = function volleyArrows(state, attacker, target) {
    const fx = ensureFx(state);
    for (let i = 0; i < 14; i += 1) {
      fx.particles.push({
        x: attacker.x + (Math.random() - 0.5) * 0.5,
        y: attacker.y - 0.4,
        vx: (target.x - attacker.x) * 2.4 + (Math.random() - 0.5),
        vy: (target.y - attacker.y) * 2.4 - 1.6,
        age: -i * 36, ttl: 520,
        size: 2.6, color: i % 3 ? "#ffd98a" : "#ff7a3c", gravity: 2.2,
      });
    }
  };

  /* A ring of flame and sparks for Ember Nova. */
  AB.fx.novaBlast = function novaBlast(state, target) {
    burst(state, target.x, target.y, 40,
      ["#ff7a3c", "#ffb347", "#c9a6ff", "#fff3d6"], 3.6, 1.4);
    ensureFx(state).shake = Math.max(ensureFx(state).shake, 8);
  };

  /* The Warlord's wave: a wide fan of cinders around him. */
  AB.fx.pyreWave = function pyreWave(state, unit) {
    burst(state, unit.x, unit.y, 64,
      ["#ff5a2e", "#ff9a4d", "#ffd98a", "#7c1f1f"], 4.4, 0.8);
    ensureFx(state).shake = 11;
  };

  AB.fx.healSparkles = function healSparkles(state, unit) {
    const fx = ensureFx(state);
    for (let i = 0; i < 16; i += 1) {
      fx.particles.push({
        x: unit.x + (Math.random() - 0.5) * 0.8,
        y: unit.y + 0.35,
        vx: (Math.random() - 0.5) * 0.5,
        vy: -1.1 - Math.random() * 0.9,
        age: -i * 42, ttl: 900,
        size: 2.4, color: i % 2 ? "#a8ffc8" : "#eaffea", gravity: -0.4,
      });
    }
  };

  AB.fx.buffSparkles = function buffSparkles(state, unit) {
    burst(state, unit.x, unit.y - 0.2, 12, ["#ffd98a", "#e8b45a"], 1.5, -1.2);
  };

  AB.fx.levelUpBurst = function levelUpBurst(state, unit) {
    burst(state, unit.x, unit.y - 0.3, 30,
      ["#ffd98a", "#fff3d6", "#ffb347"], 2.8, -0.8);
    const fx = ensureFx(state);
    fx.numbers.push({
      x: unit.x, y: unit.y - 0.7, text: "LEVEL UP!", kind: "level",
      age: 0, ttl: 1700, jitter: 0,
    });
  };

  /* Ash and embers where a unit fell. */
  AB.fx.deathBurst = function deathBurst(state, unit) {
    burst(state, unit.x, unit.y, 34,
      ["#8a7a68", "#5c4c3c", "#ff9a4d", "#3a2c20"], 2.8, 2.6);
  };

  /* Dust puffs along a movement path. */
  AB.fx.stepDust = function stepDust(state, x, y) {
    burst(state, x, y + 0.32, 4, ["rgba(220,196,150,0.8)"], 0.8, -0.3);
  };

  /* Advance every effect by dt milliseconds; drop the expired. */
  AB.fx.update = function updateFx(state, dt) {
    const fx = ensureFx(state);
    const seconds = dt / 1000;
    fx.shake = Math.max(0, fx.shake - dt * 0.028);
    fx.particles = fx.particles.filter(function (p) {
      p.age += dt;
      if (p.age > p.ttl) return false;
      if (p.age >= 0) {
        p.x += p.vx * seconds;
        p.y += p.vy * seconds;
        p.vy += (p.gravity || 0) * seconds;
      }
      return true;
    });
    fx.numbers = fx.numbers.filter(function (n) {
      n.age += dt;
      return n.age < n.ttl;
    });
    fx.arcs = fx.arcs.filter(function (a) {
      a.age += dt;
      return a.age < a.ttl;
    });
    for (const ember of fx.embers) {
      ember.y -= ember.speed * seconds;
      ember.drift += seconds * 0.9;
      ember.x += Math.sin(ember.drift) * 9 * seconds;
      if (ember.y < -6) {
        ember.y = 726;
        ember.x = Math.random() * 1280;
      }
    }
    for (const unit of state.units) {
      if (unit.flash > 0) unit.flash = Math.max(0, unit.flash - dt / 260);
      if (!unit.alive && unit.deathFade > 0) {
        unit.deathFade = Math.max(0, unit.deathFade - dt / 900);
      }
    }
  };

  /* Current screen-shake offset for the board transform. */
  AB.fx.shakeOffset = function shakeOffset(state) {
    const fx = ensureFx(state);
    if (fx.shake <= 0.1) return { x: 0, y: 0 };
    return {
      x: (Math.random() - 0.5) * fx.shake,
      y: (Math.random() - 0.5) * fx.shake,
    };
  };

  /* Ambient drifting embers over the whole frame. */
  AB.fx.drawEmbers = function drawEmbers(ctx, state) {
    const fx = ensureFx(state);
    for (const ember of fx.embers) {
      const glow = 0.35 + 0.3 * Math.sin(ember.drift * 2.4);
      ctx.fillStyle = "rgba(255," + Math.round(150 + glow * 60) + ",70," +
        (0.25 + glow * 0.4).toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(ember.x, ember.y, ember.size, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  /* Particles, slash arcs, and floating numbers, in tile space. */
  AB.fx.draw = function drawFx(ctx, state) {
    const fx = ensureFx(state);
    for (const arc of fx.arcs) {
      const t = arc.age / arc.ttl;
      const center = AB.tileCenter(arc.x, arc.y);
      ctx.save();
      ctx.translate(center.x, center.y - 14);
      ctx.rotate(arc.angle + (t - 0.5) * 1.5);
      ctx.strokeStyle = "rgba(255,240,200," + (1 - t).toFixed(3) + ")";
      ctx.lineWidth = arc.heavy ? 7 : 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(0, 0, arc.heavy ? 34 : 27, -0.85, 0.85);
      ctx.stroke();
      ctx.restore();
    }
    for (const p of fx.particles) {
      if (p.age < 0) continue;
      const center = AB.tileCenter(p.x, p.y);
      const fade = 1 - p.age / p.ttl;
      ctx.globalAlpha = Math.max(0, fade);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(center.x, center.y - 12, p.size * (0.6 + fade * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = "center";
    for (const n of fx.numbers) {
      const t = n.age / n.ttl;
      const center = AB.tileCenter(n.x + n.jitter, n.y);
      const rise = t * 44;
      const pop = n.age < 130 ? 0.7 + (n.age / 130) * 0.45 : 1.15 - Math.min(0.15, t * 0.2);
      const size = (n.kind === "crit" ? 34 : n.kind === "level" ? 24 : 26) * pop;
      ctx.font = "bold " + Math.round(size) + "px Georgia, serif";
      ctx.globalAlpha = t > 0.72 ? 1 - (t - 0.72) / 0.28 : 1;
      ctx.lineWidth = 5;
      ctx.strokeStyle = "rgba(24,12,6,0.9)";
      const label = n.kind === "crit" ? "CRIT " + n.text : n.text;
      ctx.strokeText(label, center.x, center.y - 52 - rise);
      ctx.fillStyle = n.kind === "heal" ? "#8affb0"
        : n.kind === "miss" ? "#cfd6e4"
        : n.kind === "level" ? "#ffd98a"
        : n.kind === "crit" ? "#ffb347" : "#fff3d6";
      ctx.fillText(label, center.x, center.y - 52 - rise);
    }
    ctx.globalAlpha = 1;
  };
})(window.AB = window.AB || {});
