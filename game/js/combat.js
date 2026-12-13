/*
 * combat.js — the maths and resolution of every blow struck in ASHEN BANNER.
 *
 * A strike is forecast before it is thrown, so the player always sees the
 * same numbers the game will roll against:
 *   damage  = max(1, ATK + rally bonus − DEF − terrain DEF)
 *   hit %   = 92 − terrain avoid of the defender's tile (clamped 55–100)
 *   crit %  = attacker's crit stat; a critical hit deals 1.8x damage
 * A defender who survives and has the attacker inside its own range
 * counterattacks once. Skills bend these rules in one named way each:
 * piercing ignores defence, volleys and novas splash, shadow strikes
 * always crit, and the Pyre Warlord's wave hits everyone nearby.
 */
(function (AB) {
  "use strict";

  function clamp(value, lo, hi) {
    return Math.max(lo, Math.min(hi, value));
  }

  /* Total attack power including the Banner Knight's rally bonus. */
  AB.effectiveAtk = function effectiveAtk(unit) {
    return unit.atk + (unit.buffAtk || 0);
  };

  /*
   * Forecast one strike from `attacker` onto `defender`.
   * Options: ignoreDef (Sky Pierce), alwaysCrit (Shadow Strike),
   * dmgMul (splash fractions), noCounter (skills never draw counters
   * except a plain attack).
   */
  AB.forecastAttack = function forecastAttack(state, attacker, defender, opts) {
    const options = opts || {};
    const terrain = AB.terrainAt(state, defender.x, defender.y);
    const defence = options.ignoreDef ? 0 : defender.def + terrain.def;
    let damage = Math.max(1, AB.effectiveAtk(attacker) - defence);
    if (options.dmgMul) damage = Math.max(1, Math.round(damage * options.dmgMul));
    const hit = clamp(92 - terrain.avoid, 55, 100);
    const crit = options.alwaysCrit ? 100 : attacker.crit;
    const critDamage = Math.max(damage + 1, Math.round(damage * 1.8));

    let counter = null;
    if (!options.noCounter && defender.alive &&
        AB.inAttackRange(state, defender, attacker.x, attacker.y)) {
      const counterTerrain = AB.terrainAt(state, attacker.x, attacker.y);
      const counterDamage = Math.max(
        1, AB.effectiveAtk(defender) - attacker.def - counterTerrain.def);
      counter = {
        damage: counterDamage,
        hit: clamp(92 - counterTerrain.avoid, 55, 100),
        crit: defender.crit,
      };
    }
    return {
      damage: damage,
      critDamage: critDamage,
      hit: hit,
      crit: crit,
      /* Expected value with crits folded in — the AI plans around this. */
      expected: (damage * (1 - crit / 100) + critDamage * (crit / 100)) * (hit / 100),
      lethal: damage >= defender.hp,
      counter: counter,
    };
  };

  /*
   * Apply raw damage to a unit. Handles death, campaign statistics, and
   * the floating damage number. Returns true if the unit died.
   */
  AB.applyDamage = function applyDamage(state, unit, amount, source, wasCrit) {
    if (!unit.alive || amount <= 0) return false;
    unit.hp = Math.max(0, unit.hp - amount);
    unit.flash = 1;
    if (source) source.damageDealt = (source.damageDealt || 0) + amount;
    AB.fx.damageNumber(state, unit, amount, wasCrit ? "crit" : "hit");
    if (unit.hp <= 0) {
      unit.alive = false;
      unit.deathFade = 1;
      if (unit.team === "player") state.stats.unitsLost += 1;
      if (source && source.team === "player") {
        source.kills = (source.kills || 0) + 1;
        state.stats.kills += 1;
      }
      AB.fx.deathBurst(state, unit);
      AB.log(state, unit.name + " has fallen!", unit.team === "player" ? "bad" : "good");
      return true;
    }
    return false;
  };

  /* Restore HP, capped at max; returns the amount actually healed. */
  AB.healUnit = function healUnit(state, unit, amount, source) {
    if (!unit.alive) return 0;
    const healed = Math.min(amount, unit.maxHp - unit.hp);
    if (healed <= 0) return 0;
    unit.hp += healed;
    AB.fx.damageNumber(state, unit, healed, "heal");
    AB.fx.healSparkles(state, unit);
    if (source) source.healingDone = (source.healingDone || 0) + healed;
    return healed;
  };

  /*
   * Grant experience. Heroes who cross a level threshold are queued for
   * the between-mission upgrade choice; their level rises immediately so
   * the battlefield badge is always honest.
   */
  AB.grantXp = function grantXp(state, unit, amount) {
    if (unit.team !== "player" || !unit.alive) return false;
    unit.xp += amount;
    let leveled = false;
    while (unit.xp >= AB.xpForNextLevel(unit.level)) {
      unit.xp -= AB.xpForNextLevel(unit.level);
      unit.level += 1;
      unit.maxHp += 3;
      unit.hp = Math.min(unit.maxHp, unit.hp + 6);
      unit.atk += 1;
      state.pendingLevelUps.push(unit.id);
      AB.fx.levelUpBurst(state, unit);
      AB.log(state, unit.name + " reached level " + unit.level + "!", "good");
      leveled = true;
    }
    return leveled;
  };

  /*
   * Resolve a single strike (no counter). Rolls hit and crit against the
   * forecast, applies damage, awards experience, and returns a result
   * the caller can narrate: { hit, crit, damage, killed }.
   */
  AB.resolveStrike = function resolveStrike(state, attacker, defender, opts) {
    const forecast = AB.forecastAttack(state, attacker, defender, opts);
    const hitRoll = Math.random() * 100;
    if (hitRoll >= forecast.hit) {
      AB.fx.damageNumber(state, defender, 0, "miss");
      AB.log(state, attacker.name + " missed " + defender.name + ".", "info");
      AB.grantXp(state, attacker, 6);
      return { hit: false, crit: false, damage: 0, killed: false };
    }
    const crit = Math.random() * 100 < forecast.crit;
    const damage = crit ? forecast.critDamage : forecast.damage;
    const killed = AB.applyDamage(state, defender, damage, attacker, crit);
    AB.log(
      state,
      attacker.name + (crit ? " CRITS " : " hits ") + defender.name +
        " for " + damage + (killed ? " — slain!" : "."),
      attacker.team === "player" ? "good" : "bad",
    );
    AB.grantXp(state, attacker, killed ? 42 : 16);
    if (!killed) AB.grantXp(state, defender, 8);
    return { hit: true, crit: crit, damage: damage, killed: killed };
  };

  /*
   * A full plain attack: the attacker's strike, then the defender's
   * counterattack if it survived and can reach. Visuals (lunge, slash)
   * are triggered by the caller so animation timing stays in main.js.
   */
  AB.performAttack = function performAttack(state, attacker, defender) {
    const result = AB.resolveStrike(state, attacker, defender, {});
    let counterResult = null;
    if (defender.alive &&
        AB.inAttackRange(state, defender, attacker.x, attacker.y)) {
      counterResult = AB.resolveStrike(state, defender, attacker, { noCounter: true });
    }
    return { strike: result, counter: counterResult };
  };

  /* ---------------- Skills ---------------- */

  /* Is the unit's signature skill ready this activation? */
  AB.skillReady = function skillReady(unit) {
    return (unit.skillCd || 0) <= 0;
  };

  /*
   * Valid targets for the unit's skill right now, as a list of units.
   * Instant skills (rally, pyre wave) return an empty list and are
   * executed immediately by the caller.
   */
  AB.skillTargets = function skillTargets(state, unit) {
    const kind = AB.CLASSES[unit.cls].skill.kind;
    const foes = AB.livingUnits(state, unit.team === "player" ? "enemy" : "player");
    const allies = AB.livingUnits(state, unit.team);
    function within(list, min, max) {
      return list.filter(function (u) {
        const d = AB.manhattan(unit.x, unit.y, u.x, u.y);
        return d >= min && d <= max;
      });
    }
    if (kind === "volley") return within(foes, 2, 3);
    if (kind === "nova") return within(foes, 1, 2);
    if (kind === "pierce") return within(foes, 1, 2);
    if (kind === "shadow") return within(foes, 1, 1);
    if (kind === "heal") {
      return within(allies, 0, 2).filter(function (u) { return u.hp < u.maxHp; });
    }
    return [];
  };

  /* Splash damage to enemies adjacent to a struck target. */
  function splashAdjacent(state, attacker, target, fraction) {
    const neighbours = AB.adjacentUnits(
      state, target.x, target.y, target.team);
    for (const neighbour of neighbours) {
      if (neighbour === target || !neighbour.alive) continue;
      AB.resolveStrike(state, attacker, neighbour,
        { dmgMul: fraction, noCounter: true });
    }
  }

  /*
   * Execute the unit's signature skill. `target` is the chosen unit for
   * targeted skills and ignored for instant ones. Sets the cooldown and
   * returns a short narration line for the battle log.
   */
  AB.executeSkill = function executeSkill(state, unit, target) {
    const skill = AB.CLASSES[unit.cls].skill;
    unit.skillCd = skill.cooldown;
    AB.audio.playSkill(skill.kind);

    if (skill.kind === "rally") {
      let rallied = 0;
      for (const ally of AB.livingUnits(state, unit.team)) {
        if (AB.manhattan(unit.x, unit.y, ally.x, ally.y) <= 2) {
          ally.buffAtk = 3;
          AB.fx.buffSparkles(state, ally);
          rallied += 1;
        }
      }
      AB.grantXp(state, unit, 14);
      return unit.name + " rallies the banner — " + rallied + " allies gain +3 ATK!";
    }

    if (skill.kind === "heal" && target) {
      const power = AB.CLASSES[unit.cls].healPower || 12;
      const healed = AB.healUnit(state, target, power, unit);
      AB.grantXp(state, unit, 20);
      return unit.name + " mends " + target.name + " for " + healed + " HP.";
    }

    if (skill.kind === "volley" && target) {
      AB.fx.volleyArrows(state, unit, target);
      AB.resolveStrike(state, unit, target, { dmgMul: 0.7, noCounter: true });
      splashAdjacent(state, unit, target, 0.7);
      return unit.name + " looses an Ember Volley!";
    }

    if (skill.kind === "nova" && target) {
      AB.fx.novaBlast(state, target);
      AB.resolveStrike(state, unit, target, { dmgMul: 1.1, noCounter: true });
      splashAdjacent(state, unit, target, 0.6);
      return unit.name + " unleashes an Ember Nova!";
    }

    if (skill.kind === "pierce" && target) {
      AB.resolveStrike(state, unit, target, { ignoreDef: true, noCounter: true });
      return unit.name + " dives in a Sky Pierce, ignoring armour!";
    }

    if (skill.kind === "shadow" && target) {
      AB.resolveStrike(state, unit, target, { alwaysCrit: true, noCounter: true });
      unit.bonusMove = 2; // may slip away after the strike
      return unit.name + " strikes from the shadows — guaranteed crit!";
    }

    if (skill.kind === "pyre") {
      AB.fx.pyreWave(state, unit);
      const victims = AB.livingUnits(state, "player").filter(function (u) {
        return AB.manhattan(unit.x, unit.y, u.x, u.y) <= 2;
      });
      for (const victim of victims) {
        AB.resolveStrike(state, unit, victim, { dmgMul: 0.8, noCounter: true });
      }
      return unit.name + " unleashes a Pyre Wave over " + victims.length + " heroes!";
    }

    return unit.name + " uses " + skill.name + ".";
  };
})(window.AB = window.AB || {});
