/*
 * data-units.js — every unit class in ASHEN BANNER, hero and Ashen Host alike.
 *
 * A class definition is pure data: base stats, weapon, colours for the
 * canvas figure, and the one signature skill each class brings to a fight.
 * campaign.js turns these definitions into living units on a map.
 *
 * Stat shorthand used across the game:
 *   hp     hit points          atk    attack power
 *   def    defence             mov    movement points per activation
 *   rng    [min, max] attack range in tiles (Manhattan distance)
 *   spd    initiative — higher acts earlier in the turn order
 *   crit   critical-hit chance in percent (critical hits deal 1.8x)
 */
(function (AB) {
  "use strict";

  AB.CLASSES = {
    /* ---------------- The Banner Company (player heroes) ---------------- */

    bannerKnight: {
      title: "Banner Knight",
      icon: "♞",
      weapon: "sword",
      hp: 38, atk: 13, def: 7, mov: 4, rng: [1, 1], spd: 6, crit: 8,
      color: "#3f6fb5", accent: "#e8b45a", cape: "#274a7c",
      blurb: "Armoured standard-bearer. Slow, nearly unbreakable, and the heart of the line.",
      skill: {
        name: "Rally the Banner",
        kind: "rally",
        cooldown: 3,
        desc: "allies within 2 tiles gain +3 ATK.",
      },
    },

    emberArcher: {
      title: "Ember Archer",
      icon: "➶",
      weapon: "bow",
      hp: 27, atk: 12, def: 4, mov: 5, rng: [2, 3], spd: 9, crit: 15,
      color: "#c96a2e", accent: "#ffd98a", cape: "#7c3f1c",
      blurb: "Looses fire-tipped arrows from two or three tiles away. Fragile up close.",
      skill: {
        name: "Ember Volley",
        kind: "volley",
        cooldown: 3,
        desc: "70% dmg to a foe at range 2–3 + neighbours.",
      },
    },

    stormMage: {
      title: "Storm Mage",
      icon: "✦",
      weapon: "staff",
      hp: 25, atk: 15, def: 3, mov: 4, rng: [1, 2], spd: 7, crit: 12,
      color: "#7a4fb0", accent: "#c9a6ff", cape: "#4a2c73",
      blurb: "Calls lightning down at range 1–2. Devastating, but folds if cornered.",
      skill: {
        name: "Ember Nova",
        kind: "nova",
        cooldown: 3,
        desc: "blast at range 1–2, 60% splash nearby.",
      },
    },

    fieldMedic: {
      title: "Field Medic",
      icon: "✚",
      weapon: "mace",
      hp: 29, atk: 8, def: 5, mov: 5, rng: [1, 1], spd: 8, crit: 5,
      color: "#4f9e6a", accent: "#eaffea", cape: "#2f6b45",
      blurb: "Keeps the company standing. Mends wounds instead of dealing them.",
      skill: {
        name: "Mend Wounds",
        kind: "heal",
        cooldown: 0,
        desc: "restore 14 HP to an ally within 2 tiles.",
      },
      healPower: 14,
    },

    skyLancer: {
      title: "Sky Lancer",
      icon: "🪽",
      weapon: "lance",
      hp: 30, atk: 13, def: 5, mov: 7, rng: [1, 1], spd: 11, crit: 12,
      color: "#3fa7a0", accent: "#d8fbff", cape: "#256b67",
      blurb: "Rides the ember winds. Flies over rivers and forests; strikes first, strikes far.",
      skill: {
        name: "Sky Pierce",
        kind: "pierce",
        cooldown: 3,
        desc: "diving strike at range 1–2, ignores defence.",
      },
      fly: true,
    },

    duskRogue: {
      title: "Dusk Rogue",
      icon: "☾",
      weapon: "dagger",
      hp: 28, atk: 12, def: 4, mov: 6, rng: [1, 1], spd: 12, crit: 32,
      color: "#565d75", accent: "#ffb3c8", cape: "#2c3040",
      blurb: "Fastest blade in the company, and the likeliest to find a throat.",
      skill: {
        name: "Shadow Strike",
        kind: "shadow",
        cooldown: 3,
        desc: "adjacent crit, then slip 2 tiles.",
      },
    },

    /* ---------------- The Ashen Host (enemies) ---------------- */

    ashRaider: {
      title: "Ash Raider",
      icon: "⚔",
      weapon: "sword",
      hp: 26, atk: 10, def: 5, mov: 5, rng: [1, 1], spd: 7, crit: 8,
      color: "#8e3b32", accent: "#e0a458", cape: "#5c2620",
      blurb: "Cinder-scarred swordsman of the Host.",
      skill: { name: "Reckless Cut", kind: "none", cooldown: 99, desc: "" },
    },

    cinderBowman: {
      title: "Cinder Bowman",
      icon: "➶",
      weapon: "bow",
      hp: 21, atk: 9, def: 3, mov: 5, rng: [2, 3], spd: 8, crit: 12,
      color: "#a8542c", accent: "#ffd98a", cape: "#66331a",
      blurb: "Shoots from behind the shield line.",
      skill: { name: "Volley", kind: "none", cooldown: 99, desc: "" },
    },

    hexAcolyte: {
      title: "Hex Acolyte",
      icon: "✦",
      weapon: "staff",
      hp: 20, atk: 12, def: 2, mov: 4, rng: [1, 2], spd: 6, crit: 10,
      color: "#6e3a5e", accent: "#ff9ecf", cape: "#47253d",
      blurb: "Whispers cinders into flame.",
      skill: { name: "Hex Bolt", kind: "none", cooldown: 99, desc: "" },
    },

    ashBrute: {
      title: "Ash Brute",
      icon: "♜",
      weapon: "axe",
      hp: 42, atk: 13, def: 6, mov: 4, rng: [1, 1], spd: 4, crit: 6,
      color: "#6e4a35", accent: "#d8c8a8", cape: "#46301f",
      blurb: "A wall of scarred muscle with an axe to match.",
      skill: { name: "Sunder", kind: "none", cooldown: 99, desc: "" },
    },

    warMedic: {
      title: "War Medic",
      icon: "✚",
      weapon: "mace",
      hp: 23, atk: 6, def: 4, mov: 5, rng: [1, 1], spd: 8, crit: 4,
      color: "#7a7a4a", accent: "#f2f2c8", cape: "#4d4d2e",
      blurb: "Patches the Host's wounded mid-battle.",
      skill: { name: "Field Dressing", kind: "heal", cooldown: 0, desc: "Restore 12 HP to an ally." },
      healPower: 12,
    },

    pyreWarlord: {
      title: "Pyre Warlord",
      icon: "♛",
      weapon: "greatsword",
      hp: 50, atk: 14, def: 7, mov: 5, rng: [1, 1], spd: 8, crit: 15,
      color: "#7c1f1f", accent: "#ffb347", cape: "#3d0f0f",
      blurb: "Vargo the Cinder-Crowned, who burned the old banner and took the throne.",
      skill: {
        name: "Pyre Wave",
        kind: "pyre",
        cooldown: 3,
        desc: "A wave of flame striking every hero within 2 tiles.",
      },
    },
  };

  /*
   * The six heroes of the Banner Company, in roster order. Their stats come
   * from the class table above; level-ups and upgrades mutate the living
   * unit, never this definition.
   */
  AB.HERO_ROSTER = [
    { name: "Ser Branna Vale", cls: "bannerKnight" },
    { name: "Tovin Reed", cls: "emberArcher" },
    { name: "Mirela Ash", cls: "stormMage" },
    { name: "Brother Ansel", cls: "fieldMedic" },
    { name: "Kaia Stormwing", cls: "skyLancer" },
    { name: "Nix Hollow", cls: "duskRogue" },
  ];

  /* Short stat labels shared by the unit panel and the forecast card. */
  AB.STAT_LABELS = [
    ["atk", "ATK"],
    ["def", "DEF"],
    ["mov", "MOV"],
    ["spd", "SPD"],
  ];

  /* Experience needed to go from `level` to the next. */
  AB.xpForNextLevel = function xpForNextLevel(level) {
    return 40 + level * 30;
  };

  /*
   * The between-mission upgrade pool. When a hero levels up the player
   * picks one of three of these; `apply` mutates the living unit and
   * `detail` is the line shown on the choice card.
   */
  AB.UPGRADES = [
    {
      id: "vitality", icon: "♥", name: "Ember Vitality",
      detail: "+8 max HP, and heal 8 now",
      apply: function (u) { u.maxHp += 8; u.hp = Math.min(u.maxHp, u.hp + 8); },
    },
    {
      id: "edge", icon: "⚔", name: "Whetted Edge",
      detail: "+2 ATK on every strike",
      apply: function (u) { u.atk += 2; },
    },
    {
      id: "plate", icon: "🛡", name: "Reinforced Plate",
      detail: "+2 DEF against every hit",
      apply: function (u) { u.def += 2; },
    },
    {
      id: "stride", icon: "➤", name: "Windstride Boots",
      detail: "+1 MOV each activation",
      apply: function (u) { u.mov += 1; },
    },
    {
      id: "focus", icon: "◎", name: "Killer's Focus",
      detail: "+12% critical-hit chance",
      apply: function (u) { u.crit += 12; },
    },
    {
      id: "swiftness", icon: "⚡", name: "Ember Swiftness",
      detail: "+2 SPD — act earlier each round",
      apply: function (u) { u.spd += 2; },
    },
    {
      id: "reach", icon: "➶", name: "Longer Reach",
      detail: "+1 maximum attack range",
      apply: function (u) { u.rngMax += 1; },
    },
    {
      id: "secondWind", icon: "✚", name: "Second Wind",
      detail: "Heal 4 HP at the start of each round",
      apply: function (u) { u.regen = (u.regen || 0) + 4; },
    },
  ];
})(window.AB = window.AB || {});
