/*
 * data-maps.js — the three battlefields of the ASHEN BANNER campaign.
 *
 * Each map is an 11x8 grid described by eight strings of eleven terrain
 * characters (see terrain.js for what each character means):
 *
 *   .  ember grass        F  cinder forest     H  ash hill
 *   ~  river (impassable) =  bridge            :  old road
 *   +  fort               ^  basalt crag (impassable)
 *
 * Every map has a clear objective and ends: rout the enemy, seize the
 * fort, or bring down the Pyre Warlord on his throne.
 */
(function (AB) {
  "use strict";

  AB.GRID_W = 11;
  AB.GRID_H = 8;

  AB.MAPS = [
    {
      name: "1. Ford of Cinders",
      subtitle: "Cross the Ember River and break the raiders holding the far bank.",
      objectiveType: "rout",
      objective: "Rout the Ashen Host — defeat every enemy on the map.",
      rows: [
        "..F..~..F..",
        ".F...~...H.",
        "....H~.F...",
        ":::::=:::::",
        ".H...~..F..",
        "...F.~.....",
        "..F..~.H.F.",
        "....F~..+..",
      ],
      playerSpawns: [[1, 3], [0, 2], [0, 5], [1, 4], [2, 1], [2, 6]],
      enemies: [
        { cls: "ashRaider", name: "Raider Vex", x: 7, y: 3, level: 1 },
        { cls: "ashRaider", name: "Raider Oss", x: 8, y: 2, level: 1 },
        { cls: "cinderBowman", name: "Bowman Ilya", x: 9, y: 1, level: 1 },
        { cls: "hexAcolyte", name: "Acolyte Sarn", x: 9, y: 5, level: 1 },
        { cls: "ashBrute", name: "Brute Harg", x: 8, y: 4, level: 2 },
        { cls: "warMedic", name: "Medic Pell", x: 10, y: 3, level: 1 },
        { cls: "ashRaider", name: "Raider Moth", x: 7, y: 6, level: 1 },
      ],
    },
    {
      name: "2. The Sunken Causeway",
      subtitle: "Flooded causeways guard the old toll-fort. Take it and hold the crossing.",
      objectiveType: "seize",
      objective: "Seize the fort — end a hero's activation standing on the fort tile.",
      rows: [
        "..F....F.H.",
        ".H..F....F.",
        "~~=~~~~=~~~",
        "....F..H...",
        ".F....F..+.",
        "~~~=~~~~=~~",
        "..H...F....",
        ".F...H...F.",
      ],
      playerSpawns: [[2, 6], [1, 7], [4, 7], [3, 6], [5, 6], [6, 7]],
      enemies: [
        { cls: "ashBrute", name: "Brute Harg", x: 9, y: 4, level: 2 },
        { cls: "ashRaider", name: "Raider Vex", x: 8, y: 4, level: 2 },
        { cls: "ashRaider", name: "Raider Oss", x: 9, y: 3, level: 2 },
        { cls: "cinderBowman", name: "Bowman Ilya", x: 10, y: 4, level: 2 },
        { cls: "hexAcolyte", name: "Acolyte Sarn", x: 8, y: 1, level: 2 },
        { cls: "cinderBowman", name: "Bowman Rue", x: 6, y: 0, level: 2 },
        { cls: "ashRaider", name: "Raider Moth", x: 4, y: 3, level: 2 },
        { cls: "warMedic", name: "Medic Pell", x: 10, y: 1, level: 2 },
      ],
    },
    {
      name: "3. Throne of Ash",
      subtitle: "Vargo the Cinder-Crowned waits on the throne he stole. End his reign.",
      objectiveType: "boss",
      objective: "Defeat Vargo, the Pyre Warlord, on the Throne of Ash.",
      rows: [
        ".^^..+..^^.",
        ".^..F.F..^.",
        "..F.....F..",
        ".H..:::..H.",
        "....:F:....",
        ".F..:::..F.",
        "..H.....H..",
        ".F...F...F.",
      ],
      playerSpawns: [[5, 6], [3, 7], [7, 7], [4, 6], [6, 6], [2, 6]],
      enemies: [
        { cls: "pyreWarlord", name: "Vargo, Pyre Warlord", x: 5, y: 0, level: 5, boss: true },
        { cls: "ashBrute", name: "Brute Harg", x: 4, y: 1, level: 3 },
        { cls: "ashRaider", name: "Raider Vex", x: 6, y: 1, level: 3 },
        { cls: "hexAcolyte", name: "Acolyte Sarn", x: 3, y: 2, level: 3 },
        { cls: "cinderBowman", name: "Bowman Ilya", x: 7, y: 2, level: 3 },
        { cls: "warMedic", name: "Medic Pell", x: 5, y: 2, level: 2 },
        { cls: "ashRaider", name: "Raider Moth", x: 2, y: 4, level: 1 },
        { cls: "cinderBowman", name: "Bowman Rue", x: 8, y: 4, level: 1 },
      ],
    },
  ];

  /* Terrain character at a grid position on a map definition. */
  AB.mapCharAt = function mapCharAt(map, x, y) {
    if (x < 0 || y < 0 || x >= AB.GRID_W || y >= AB.GRID_H) return "^";
    return map.rows[y].charAt(x);
  };

  /*
   * Structural sanity check for the map data: every row is 11 wide,
   * every spawn stands on passable ground, and seize/boss maps have
   * their fort. Returns a list of problems (empty when healthy).
   */
  AB.validateMaps = function validateMaps() {
    const problems = [];
    AB.MAPS.forEach(function (map, index) {
      if (map.rows.length !== AB.GRID_H) {
        problems.push("map " + index + ": " + map.rows.length + " rows");
      }
      map.rows.forEach(function (row, y) {
        if (row.length !== AB.GRID_W) {
          problems.push("map " + index + " row " + y + ": width " + row.length);
        }
      });
      const spawns = map.playerSpawns.concat(
        map.enemies.map(function (e) { return [e.x, e.y]; }));
      spawns.forEach(function (spawn) {
        const ch = AB.mapCharAt(map, spawn[0], spawn[1]);
        if (ch === "~" || ch === "^") {
          problems.push("map " + index + ": spawn on impassable " + ch +
            " at " + spawn[0] + "," + spawn[1]);
        }
      });
      if (map.objectiveType !== "rout" && !AB.findFortTile(map)) {
        problems.push("map " + index + ": objective needs a fort");
      }
    });
    return problems;
  };

  /* The fort tile of a map (for seize objectives and the objective marker). */
  AB.findFortTile = function findFortTile(map) {
    for (let y = 0; y < AB.GRID_H; y += 1) {
      for (let x = 0; x < AB.GRID_W; x += 1) {
        if (map.rows[y].charAt(x) === "+") return { x: x, y: y };
      }
    }
    return null;
  };
})(window.AB = window.AB || {});
