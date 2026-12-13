/*
 * turn-order.js — initiative: who acts, in what order, round after round.
 *
 * ASHEN BANNER is not "all heroes, then all enemies". Every unit has a
 * SPD stat and the whole battlefield shares one queue, fastest first,
 * heroes winning ties. The queue is drawn as the turn-order bar across
 * the top of the screen, so the player can always see whose activation
 * is coming and plan around a fast rogue or a slow brute.
 *
 * A round ends when the queue empties; then cooldowns tick down, rally
 * bonuses fade, regeneration applies, and a fresh queue is dealt.
 */
(function (AB) {
  "use strict";

  /* Sort living units into initiative order: SPD desc, heroes first on ties. */
  AB.initiativeOrder = function initiativeOrder(state) {
    return AB.livingUnits(state).slice().sort(function (a, b) {
      if (b.spd !== a.spd) return b.spd - a.spd;
      if (a.team !== b.team) return a.team === "player" ? -1 : 1;
      return a.id - b.id;
    });
  };

  /* Deal a fresh queue for a new round and announce it. */
  AB.startRound = function startRound(state) {
    state.round += 1;
    state.queue = AB.initiativeOrder(state).map(function (u) { return u.id; });
    for (const unit of AB.livingUnits(state)) {
      unit.acted = false;
      unit.moved = false;
      unit.bonusMove = 0;
      if (unit.skillCd > 0) unit.skillCd -= 1;
      unit.buffAtk = 0;
      if (unit.regen && unit.hp < unit.maxHp) {
        AB.healUnit(state, unit, unit.regen, null);
      }
    }
    AB.log(state, "— Round " + state.round + " —", "round");
  };

  /* Find a unit by id (dead or alive), or null. */
  AB.unitById = function unitById(state, id) {
    for (const unit of state.units) {
      if (unit.id === id) return unit;
    }
    return null;
  };

  /*
   * The order units will act in from now: the active unit first, then
   * the rest of this round's queue, then next round's projected order
   * (dimmed in the UI) so the bar never runs dry.
   */
  AB.upcomingOrder = function upcomingOrder(state, count) {
    const result = [];
    if (state.activeUnit && state.activeUnit.alive) {
      result.push({ unit: state.activeUnit, active: true, nextRound: false });
    }
    for (const id of state.queue) {
      const unit = AB.unitById(state, id);
      if (unit && unit.alive) {
        result.push({ unit: unit, active: false, nextRound: false });
      }
    }
    if (result.length < count) {
      for (const unit of AB.initiativeOrder(state)) {
        if (result.length >= count) break;
        result.push({ unit: unit, active: false, nextRound: true });
      }
    }
    return result.slice(0, count);
  };

  /*
   * Advance to the next activation. Skips the dead, deals a new round
   * when the queue empties, applies start-of-activation effects (fort
   * healing), and returns the unit whose turn it now is — or null when
   * the battle is already decided.
   */
  AB.advanceTurn = function advanceTurn(state) {
    if (state.screen !== "battle") return null;
    let next = null;
    while (!next) {
      if (state.queue.length === 0) {
        if (AB.livingUnits(state, "player").length === 0 ||
            AB.livingUnits(state, "enemy").length === 0) {
          return null;
        }
        AB.startRound(state);
      }
      const id = state.queue.shift();
      const candidate = AB.unitById(state, id);
      if (candidate && candidate.alive) next = candidate;
    }

    state.activeUnit = next;
    next.moved = false;
    next.bonusMove = 0;
    state.mode = "idle";
    state.skillArmed = false;
    state.undoSnapshot = null;

    const terrain = AB.terrainAt(state, next.x, next.y);
    if (terrain.heals && next.hp < next.maxHp) {
      const healed = AB.healUnit(state, next, terrain.heals, null);
      if (healed > 0) {
        AB.log(state, next.name + " rests in the fort (+" + healed + " HP).", "info");
      }
    }
    return next;
  };

  /*
   * Has the battle been decided? Returns "victory", "defeat", or null.
   * Checked after every action: rout needs an empty enemy side, boss
   * needs the Warlord dead, seize is tested separately when a hero
   * ends an activation on the fort.
   */
  AB.checkBattleEnd = function checkBattleEnd(state) {
    if (AB.livingUnits(state, "player").length === 0) return "defeat";
    const enemies = AB.livingUnits(state, "enemy");
    if (state.map.objectiveType === "boss") {
      const bossAlive = enemies.some(function (u) { return u.boss; });
      if (!bossAlive) return "victory";
    } else if (state.map.objectiveType === "rout") {
      if (enemies.length === 0) return "victory";
    } else if (state.map.objectiveType === "seize") {
      if (enemies.length === 0) return "victory"; // routing also wins
    }
    return null;
  };

  /* How far through the round we are: acted / living, for progress UI. */
  AB.roundProgress = function roundProgress(state) {
    const living = AB.livingUnits(state);
    const acted = living.filter(function (u) { return u.acted; }).length;
    return { acted: acted, total: living.length };
  };

  /* Seize check: a hero ending its activation on the fort takes the map. */
  AB.checkSeize = function checkSeize(state, unit) {
    if (state.map.objectiveType !== "seize") return false;
    if (unit.team !== "player" || !unit.alive) return false;
    return AB.mapCharAt(state.map, unit.x, unit.y) === "+";
  };
})(window.AB = window.AB || {});
