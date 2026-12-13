/*
 * campaign.js — game state, map loading, and the shape of the whole war.
 *
 * A campaign is three maps in sequence. Heroes persist between maps
 * (levels, upgrades, scars), fallen heroes are carried from the field
 * and return at half strength, and level-ups earned in battle are
 * spent on upgrade choices between missions. This file also builds the
 * deterministic showcase scenes used for screenshots (?scene=cover and
 * friends): real game states, arranged mid-battle, rendered by exactly
 * the same code as live play.
 */
(function (AB) {
  "use strict";

  let nextUnitId = 1;

  /* Create a living unit from a class definition. */
  AB.makeUnit = function makeUnit(name, cls, team, x, y, level, boss) {
    const def = AB.CLASSES[cls];
    const lv = level || 1;
    const bonus = lv - 1;
    return {
      id: nextUnitId++,
      name: name,
      cls: cls,
      team: team,
      x: x, y: y,
      renderX: x, renderY: y,
      level: lv,
      xp: 0,
      maxHp: def.hp + bonus * 4,
      hp: def.hp + bonus * 4,
      atk: def.atk + bonus,
      def: def.def + Math.floor(bonus / 2),
      mov: def.mov,
      rngMin: def.rng[0],
      rngMax: def.rng[1],
      spd: def.spd,
      crit: def.crit,
      fly: Boolean(def.fly),
      boss: Boolean(boss),
      alive: true,
      acted: false,
      moved: false,
      bonusMove: 0,
      skillCd: 0,
      buffAtk: 0,
      regen: 0,
      flash: 0,
      deathFade: 0,
      damageDealt: 0,
      healingDone: 0,
      kills: 0,
    };
  };

  /* Append a line to the battle log (kept to the last 40). */
  AB.log = function log(state, text, kind) {
    state.log.push({ text: text, kind: kind || "info" });
    if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
  };

  /* Show a centre banner for a few seconds. */
  AB.showBanner = function showBanner(state, title, sub, durationMs) {
    const now = performance.now();
    state.banner = {
      title: title, sub: sub || "",
      from: now, until: now + (durationMs || 2600),
    };
  };

  /* Fresh campaign state before the first map loads. */
  AB.newCampaignState = function newCampaignState() {
    nextUnitId = 1;
    return {
      screen: "battle",
      mapIndex: 0,
      map: AB.MAPS[0],
      units: [],
      heroes: [],
      queue: [],
      round: 0,
      activeUnit: null,
      hoverTile: null,
      cursorTile: null,
      mouse: null,
      buttons: [],
      log: [],
      stats: { unitsLost: 0, kills: 0, totalRounds: 0 },
      pendingLevelUps: [],
      levelUpChoice: null,
      busy: false,
      mode: "idle",
      skillArmed: false,
      undoSnapshot: null,
      inspectUnit: null,
      forecastTarget: null,
      banner: null,
      fx: null,
      scene: null,
      sceneFxTimer: 0,
      timers: [],
    };
  };

  /*
   * Load a map: place the persistent heroes on their spawn tiles (revived
   * and patched up between missions) and raise a fresh Ashen Host.
   */
  AB.loadMap = function loadMap(state, mapIndex) {
    state.mapIndex = mapIndex;
    state.map = AB.MAPS[mapIndex];
    state.screen = "battle";
    state.round = 0;
    state.queue = [];
    state.activeUnit = null;
    state.busy = false;
    state.skillArmed = false;
    state.undoSnapshot = null;
    state.inspectUnit = null;
    state.forecastTarget = null;
    state.hoverTile = null;
    state.cursorTile = null;

    if (state.heroes.length === 0) {
      state.heroes = AB.HERO_ROSTER.map(function (hero) {
        return AB.makeUnit(hero.name, hero.cls, "player", 0, 0, 1, false);
      });
    }
    state.heroes.forEach(function (hero, i) {
      const spawn = state.map.playerSpawns[i];
      hero.x = spawn[0];
      hero.y = spawn[1];
      hero.renderX = hero.x;
      hero.renderY = hero.y;
      if (!hero.alive) {
        hero.alive = true;
        hero.hp = Math.ceil(hero.maxHp / 2);
        hero.deathFade = 0;
      } else if (mapIndex > 0) {
        /* A night's rest between missions: survivors start whole. */
        hero.hp = hero.maxHp;
      }
      hero.acted = false;
      hero.moved = false;
      hero.skillCd = 0;
      hero.buffAtk = 0;
      hero.flash = 0;
    });

    const enemies = state.map.enemies.map(function (spawn) {
      return AB.makeUnit(spawn.name, spawn.cls, "enemy",
        spawn.x, spawn.y, spawn.level, spawn.boss);
    });
    state.units = state.heroes.concat(enemies);
    AB.log(state, "⚑ " + state.map.name + " — " + state.map.objective, "round");
  };

  /*
   * A map has been won. Bank the rounds, then either spend pending
   * level-ups on the upgrade screen, march to the next map, or crown
   * the campaign.
   */
  AB.onMapVictory = function onMapVictory(state) {
    state.stats.totalRounds += state.round;
    AB.audio.playVictory();
    if (state.mapIndex >= AB.MAPS.length - 1) {
      state.screen = "victory";
      state.activeUnit = null;
      return;
    }
    if (state.pendingLevelUps.length > 0) {
      state.screen = "levelup";
      AB.prepareLevelUpChoice(state);
      return;
    }
    AB.advanceToNextMap(state);
  };

  /*
   * March to the next map. The caller (main.js) starts the first
   * activation, since turn sequencing and animation live there.
   */
  AB.advanceToNextMap = function advanceToNextMap(state) {
    AB.loadMap(state, state.mapIndex + 1);
    AB.showBanner(state, state.map.name, state.map.objective, 3000);
  };

  /*
   * Build the three upgrade cards for the next hero in the level-up
   * queue: a shuffled draw from the pool, never the same card twice.
   */
  AB.prepareLevelUpChoice = function prepareLevelUpChoice(state) {
    const heroId = state.pendingLevelUps.shift();
    const unit = AB.unitById(state, heroId) ||
      state.heroes.find(function (h) { return h.id === heroId; });
    if (!unit) {
      state.levelUpChoice = null;
      return;
    }
    const pool = AB.UPGRADES.slice();
    const options = [];
    while (options.length < 3 && pool.length > 0) {
      const pick = Math.floor(Math.random() * pool.length);
      options.push(pool.splice(pick, 1)[0]);
    }
    state.levelUpChoice = { unit: unit, options: options };
  };

  /* Apply a chosen upgrade; move to the next hero or the next map. */
  AB.chooseUpgrade = function chooseUpgrade(state, index) {
    const choice = state.levelUpChoice;
    if (!choice || !choice.options[index]) return;
    const upgrade = choice.options[index];
    upgrade.apply(choice.unit);
    AB.log(state, choice.unit.name + " gains " + upgrade.name + ".", "good");
    AB.audio.playLevelUp();
    if (state.pendingLevelUps.length > 0) {
      AB.prepareLevelUpChoice(state);
    } else {
      state.levelUpChoice = null;
      AB.advanceToNextMap(state);
    }
  };

  AB.onMapDefeat = function onMapDefeat(state) {
    state.stats.totalRounds += state.round;
    state.screen = "defeat";
    state.activeUnit = null;
    AB.audio.playDefeat();
  };

  /* ---------------- Showcase scenes (screenshots) ---------------- */

  function placeUnit(state, namePart, x, y, hp) {
    const unit = state.units.find(function (u) {
      return u.name.indexOf(namePart) !== -1;
    });
    if (!unit) return null;
    unit.x = x;
    unit.y = y;
    unit.renderX = x;
    unit.renderY = y;
    if (hp !== undefined) unit.hp = hp;
    return unit;
  }

  /* Set the active unit and a believable remaining queue by hand. */
  function stageTurn(state, active, round) {
    state.round = round;
    state.activeUnit = active;
    state.queue = AB.initiativeOrder(state)
      .filter(function (u) { return u !== active; })
      .map(function (u) { return u.id; });
    state.inspectUnit = active;
  }

  /*
   * Cover scene: the Ford of Cinders mid-battle. Tovin the Ember Archer
   * is active on the road with his blue move range and red strike ring
   * both lit, Raider Vex inside his sights, forecast on the panel.
   */
  function stageCoverScene(state) {
    AB.loadMap(state, 0);
    placeUnit(state, "Branna", 4, 2, 29);
    const archer = placeUnit(state, "Tovin", 3, 3, 24);
    placeUnit(state, "Mirela", 2, 4, 22);
    placeUnit(state, "Ansel", 2, 2, 26);
    placeUnit(state, "Kaia", 4, 1, 24);
    placeUnit(state, "Nix", 3, 5, 19);
    const vex = placeUnit(state, "Vex", 6, 3, 18);
    placeUnit(state, "Oss", 7, 2, 26);
    placeUnit(state, "Ilya", 8, 1, 21);
    placeUnit(state, "Sarn", 8, 5, 20);
    placeUnit(state, "Harg", 7, 4, 33);
    placeUnit(state, "Pell", 9, 3, 23);
    placeUnit(state, "Moth", 6, 6, 15);
    archer.level = 2;
    archer.xp = 35;
    stageTurn(state, archer, 3);
    state.hoverTile = { x: 6, y: 3 };
    state.cursorTile = { x: 6, y: 3 };
    state.forecastTarget = vex;
    state.log = [
      { text: "— Round 3 —", kind: "round" },
      { text: "Kaia Stormwing hits Bowman Ilya for 7.", kind: "good" },
      { text: "Raider Vex hits Ser Branna Vale for 3.", kind: "bad" },
      { text: "Brother Ansel mends Nix Hollow for 9 HP.", kind: "good" },
      { text: "Nix Hollow CRITS Raider Moth for 16!", kind: "good" },
      { text: "Tovin Reed to act — Vex is in bow range.", kind: "info" },
    ];
  }

  /*
   * Battle scene: Mirela's Ember Nova catches Brute Harg on the bridge,
   * damage numbers and sparks in the air, forecast still on the panel.
   */
  function stageBattleScene(state) {
    AB.loadMap(state, 0);
    placeUnit(state, "Branna", 5, 3, 26);
    placeUnit(state, "Tovin", 3, 2, 24);
    const mage = placeUnit(state, "Mirela", 4, 3, 20);
    placeUnit(state, "Ansel", 3, 4, 26);
    placeUnit(state, "Kaia", 5, 1, 27);
    placeUnit(state, "Nix", 4, 5, 25);
    placeUnit(state, "Vex", 7, 3, 12);
    placeUnit(state, "Oss", 8, 2, 26);
    placeUnit(state, "Ilya", 9, 1, 14);
    placeUnit(state, "Sarn", 8, 5, 20);
    const brute = placeUnit(state, "Harg", 6, 3, 24);
    placeUnit(state, "Pell", 9, 3, 23);
    placeUnit(state, "Moth", 7, 6, 26);
    mage.level = 2;
    mage.xp = 48;
    stageTurn(state, mage, 2);
    state.hoverTile = { x: 6, y: 3 };
    state.cursorTile = { x: 6, y: 3 };
    state.forecastTarget = brute;
    state.log = [
      { text: "— Round 2 —", kind: "round" },
      { text: "Ser Branna Vale hits Brute Harg for 6.", kind: "good" },
      { text: "Brute Harg hits Ser Branna Vale for 5.", kind: "bad" },
      { text: "Mirela Ash unleashes an Ember Nova!", kind: "good" },
      { text: "Mirela Ash CRITS Brute Harg for 19!", kind: "good" },
      { text: "Raider Vex is caught in the blast for 8.", kind: "good" },
    ];
    AB.fx.novaBlast(state, brute);
    AB.fx.slash(state, mage, brute, true);
    const fx = AB.fx.ensure(state);
    fx.numbers.push(
      { x: 6, y: 3, text: "19!", kind: "crit", age: 120, ttl: 2600, jitter: 0.1 },
      { x: 7, y: 3, text: "8", kind: "hit", age: 520, ttl: 2600, jitter: 0.3 },
    );
  }

  /* Level-up scene: Tovin chooses between three upgrades after the Ford. */
  function stageLevelUpScene(state) {
    AB.loadMap(state, 0);
    const levels = [3, 3, 2, 2, 3, 2];
    state.heroes.forEach(function (hero, i) {
      hero.level = levels[i];
      hero.hp = Math.ceil(hero.maxHp * (0.62 + i * 0.06));
    });
    state.round = 6;
    state.stats.kills = 7;
    state.stats.totalRounds = 6;
    state.pendingLevelUps = [state.heroes[2].id];
    state.screen = "levelup";
    const archer = state.heroes[1];
    state.levelUpChoice = {
      unit: archer,
      options: [AB.UPGRADES[0], AB.UPGRADES[1], AB.UPGRADES[3]],
    };
  }

  /* Victory scene: the Throne taken, campaign record and rank S. */
  function stageVictoryScene(state) {
    AB.loadMap(state, 2);
    const levels = [5, 5, 4, 4, 5, 4];
    const dealt = [96, 88, 121, 18, 104, 92];
    state.heroes.forEach(function (hero, i) {
      hero.level = levels[i];
      hero.damageDealt = dealt[i];
      hero.healingDone = i === 3 ? 74 : 0;
      hero.kills = [4, 5, 6, 0, 5, 4][i];
    });
    state.stats = { unitsLost: 0, kills: 24, totalRounds: 19 };
    state.screen = "victory";
    state.activeUnit = null;
  }

  /*
   * Start a campaign, optionally in a named showcase scene.
   * Scenes are ordinary states; only their arrangement is staged.
   */
  AB.startCampaign = function startCampaign(scene) {
    const state = AB.newCampaignState();
    state.scene = scene || null;
    if (scene === "cover") stageCoverScene(state);
    else if (scene === "battle") stageBattleScene(state);
    else if (scene === "levelup") stageLevelUpScene(state);
    else if (scene === "victory") stageVictoryScene(state);
    else {
      AB.loadMap(state, 0);
      AB.showBanner(state, state.map.name, state.map.objective, 3200);
      /* main.js deals the first activation once its handlers exist. */
    }
    return state;
  };
})(window.AB = window.AB || {});
