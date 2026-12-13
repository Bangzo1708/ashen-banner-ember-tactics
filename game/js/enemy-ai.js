/*
 * enemy-ai.js — how the Ashen Host thinks.
 *
 * For each activation the AI enumerates every tile the unit can stop on
 * and every hero it could strike from there, then scores the options:
 *   + expected damage dealt (forecast damage x hit chance)
 *   + a large bonus for a killing blow, weighted toward wounded heroes
 *   + a preference for finishing the weakest reachable hero
 *   - expected counterattack damage taken
 *   + terrain defence of the stopping tile
 *   - a small pull toward the nearest hero when nobody is in reach,
 *     so the Host advances instead of camping its spawn
 * War Medics instead seek the most wounded ally they can mend, and the
 * Pyre Warlord unleashes his Pyre Wave whenever two heroes stand close.
 */
(function (AB) {
  "use strict";

  /* Expected value of a forecast strike, crits folded in. */
  function expectedDamage(forecast) {
    const critShare = forecast.crit / 100;
    const blended = forecast.damage * (1 - critShare) +
      forecast.critDamage * critShare;
    return blended * (forecast.hit / 100);
  }

  /* Score striking `target` from tile (x, y); higher is better for the AI. */
  function scoreAttackFrom(state, unit, x, y, target) {
    const ghost = Object.assign({}, unit, { x: x, y: y });
    const forecast = AB.forecastAttack(state, ghost, target, {});
    let score = expectedDamage(forecast) * 10;
    if (forecast.damage >= target.hp) score += 260;          // secure the kill
    score += (1 - target.hp / target.maxHp) * 90;             // focus the wounded
    if (target.cls === "fieldMedic") score += 35;             // kill the healer
    if (target.cls === "stormMage" || target.cls === "emberArcher") score += 18;
    if (forecast.counter) {
      score -= forecast.counter.damage * (forecast.counter.hit / 100) * 7;
      if (forecast.counter.damage >= unit.hp) score -= 200;   // suicidal trade
    }
    score += AB.terrainAt(state, x, y).def * 9;               // stand in cover
    score -= AB.manhattan(x, y, target.x, target.y) * 1.5;    // mild aggression
    /* Do not end the activation gift-wrapped beside the Dusk Rogue. */
    for (const hero of AB.livingUnits(state, "player")) {
      if (hero.cls === "duskRogue" && AB.manhattan(x, y, hero.x, hero.y) === 1) {
        score -= 30;
      }
    }
    return score;
  }

  /* Best (tile, target) attack available to this unit, or null. */
  function bestAttackPlan(state, unit, moveRange) {
    const heroes = AB.livingUnits(state, "player");
    let best = null;
    moveRange.forEach(function (node) {
      if (!AB.canStopAt(state, unit, node.x, node.y)) return;
      const range = AB.effectiveRange(state, unit, node.x, node.y);
      for (const hero of heroes) {
        const dist = AB.manhattan(node.x, node.y, hero.x, hero.y);
        if (dist < range.min || dist > range.max) continue;
        const score = scoreAttackFrom(state, unit, node.x, node.y, hero);
        if (!best || score > best.score) {
          best = { node: node, target: hero, score: score };
        }
      }
    });
    return best;
  }

  /* War Medic plan: move beside the most wounded ally and mend them. */
  function bestHealPlan(state, unit, moveRange) {
    const wounded = AB.livingUnits(state, "enemy").filter(function (u) {
      return u.hp < u.maxHp * 0.75;
    });
    if (wounded.length === 0) return null;
    let best = null;
    moveRange.forEach(function (node) {
      if (!AB.canStopAt(state, unit, node.x, node.y)) return;
      for (const ally of wounded) {
        const dist = AB.manhattan(node.x, node.y, ally.x, ally.y);
        if (dist > 2) continue;
        const missing = ally.maxHp - ally.hp;
        const score = missing * 10 - node.cost;
        if (!best || score > best.score) {
          best = { node: node, target: ally, score: score };
        }
      }
    });
    return best;
  }

  /*
   * Advance plan when nobody can be struck: stop on the reachable tile
   * that minimises distance to the nearest hero, preferring cover and
   * avoiding tiles where three heroes could all hit back.
   */
  function bestAdvancePlan(state, unit, moveRange) {
    const heroes = AB.livingUnits(state, "player");
    let best = null;
    moveRange.forEach(function (node) {
      if (!AB.canStopAt(state, unit, node.x, node.y)) return;
      let nearest = 99;
      let threatenedBy = 0;
      for (const hero of heroes) {
        const dist = AB.manhattan(node.x, node.y, hero.x, hero.y);
        nearest = Math.min(nearest, dist);
        const heroRange = AB.effectiveRange(state, hero);
        if (dist <= hero.mov + heroRange.max) threatenedBy += 1;
      }
      const terrain = AB.terrainAt(state, node.x, node.y);
      let score = -nearest * 22 + terrain.def * 8 + terrain.avoid * 0.4;
      if (threatenedBy >= 3) score -= 45;
      if (unit.hp < unit.maxHp * 0.35) score -= threatenedBy * 26; // fall back hurt
      if (!best || score > best.score) best = { node: node, score: score };
    });
    return best;
  }

  /* Heroes the Pyre Warlord's wave would catch from a tile. */
  function pyreVictimsFrom(state, x, y) {
    return AB.livingUnits(state, "player").filter(function (u) {
      return AB.manhattan(x, y, u.x, u.y) <= 2;
    });
  }

  /*
   * Plan one enemy activation.
   * Returns { path, action } where action is one of:
   *   { type: "attack", target }  { type: "heal", target }
   *   { type: "skill" }           { type: "wait" }
   * The caller animates the path, then performs the action.
   */
  AB.planEnemyActivation = function planEnemyActivation(state, unit) {
    const moveRange = AB.computeMoveRange(state, unit);
    const skill = AB.CLASSES[unit.cls].skill;

    /* The Warlord's wave outranks a single sword swing. */
    if (skill.kind === "pyre" && AB.skillReady(unit)) {
      let bestWave = null;
      moveRange.forEach(function (node) {
        if (!AB.canStopAt(state, unit, node.x, node.y)) return;
        const victims = pyreVictimsFrom(state, node.x, node.y);
        if (victims.length >= 2 && (!bestWave || victims.length > bestWave.count)) {
          bestWave = { node: node, count: victims.length };
        }
      });
      if (bestWave) {
        return { path: AB.pathToNode(bestWave.node), action: { type: "skill" } };
      }
    }

    /* Medics mend first, fight only when nobody needs them. */
    if (skill.kind === "heal") {
      const healPlan = bestHealPlan(state, unit, moveRange);
      if (healPlan) {
        return {
          path: AB.pathToNode(healPlan.node),
          action: { type: "heal", target: healPlan.target },
        };
      }
    }

    const attackPlan = bestAttackPlan(state, unit, moveRange);
    if (attackPlan) {
      return {
        path: AB.pathToNode(attackPlan.node),
        action: { type: "attack", target: attackPlan.target },
      };
    }

    const advance = bestAdvancePlan(state, unit, moveRange);
    if (advance) {
      return { path: AB.pathToNode(advance.node), action: { type: "wait" } };
    }
    return { path: [{ x: unit.x, y: unit.y }], action: { type: "wait" } };
  };

  /*
   * A one-line read of the enemy force for the side panel, e.g.
   * "7 hostiles · 1 brute · boss present". Helps the player plan.
   */
  AB.describeEnemyForce = function describeEnemyForce(state) {
    const enemies = AB.livingUnits(state, "enemy");
    const counts = {};
    for (const enemy of enemies) {
      const title = AB.CLASSES[enemy.cls].title;
      counts[title] = (counts[title] || 0) + 1;
    }
    const parts = Object.keys(counts).sort().map(function (title) {
      return counts[title] + "× " + title;
    });
    return enemies.length + " hostiles — " + parts.join(", ");
  };
})(window.AB = window.AB || {});
