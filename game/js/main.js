/*
 * main.js — the conductor: game loop, player actions, enemy activations.
 *
 * Rules live in combat.js / pathfinding.js / turn-order.js; this file
 * sequences them with animation: a unit glides along its path tile by
 * tile, lunges when it strikes, and only then does the next activation
 * begin. `state.busy` locks input while any of that is in flight, so a
 * click can never interrupt a half-resolved attack.
 */
(function (AB) {
  "use strict";

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const params = new URLSearchParams(window.location.search);
  const scene = params.get("scene");
  let state = AB.startCampaign(scene);
  document.body.classList.add("game-ready");

  /* Delayed steps, all guarded so a restart cannot resurrect old timers. */
  function after(ms, fn) {
    const owner = state;
    setTimeout(function () {
      if (state === owner) fn();
    }, ms);
  }

  /* ---------------- Movement & strike animation ---------------- */

  /*
   * Glide a unit along a tile path, then call done(). The unit's logical
   * x/y jump to the destination immediately (rules stay consistent);
   * renderX/renderY trail behind for the eye.
   */
  function animateMove(unit, path, done) {
    if (!path || path.length < 2) {
      unit.renderX = unit.x;
      unit.renderY = unit.y;
      done();
      return;
    }
    state.busy = true;
    const goal = path[path.length - 1];
    unit.x = goal.x;
    unit.y = goal.y;
    state.moveAnim = {
      unit: unit, path: path, segment: 0, t: 0,
      speed: unit.fly ? 5.2 : 4.4, /* tiles per second */
      done: done,
    };
  }

  function updateMoveAnim(dt) {
    const anim = state.moveAnim;
    if (!anim) return;
    anim.t += (dt / 1000) * anim.speed;
    while (anim.t >= 1 && anim.segment < anim.path.length - 1) {
      anim.t -= 1;
      anim.segment += 1;
      const tile = anim.path[anim.segment];
      AB.fx.stepDust(state, tile.x, tile.y);
      AB.audio.playStep();
    }
    const from = anim.path[anim.segment];
    const to = anim.path[Math.min(anim.segment + 1, anim.path.length - 1)];
    anim.unit.renderX = from.x + (to.x - from.x) * Math.min(1, anim.t);
    anim.unit.renderY = from.y + (to.y - from.y) * Math.min(1, anim.t);
    if (anim.segment >= anim.path.length - 1) {
      anim.unit.renderX = anim.unit.x;
      anim.unit.renderY = anim.unit.y;
      state.moveAnim = null;
      state.busy = false;
      anim.done();
    }
  }

  /* A quick lunge toward the target and back, purely visual. */
  function animateLunge(unit, target) {
    state.lunges = state.lunges || {};
    state.lunges[unit.id] = {
      unit: unit,
      dx: Math.sign(target.x - unit.x),
      dy: Math.sign(target.y - unit.y),
      t: 0,
    };
  }

  function updateLunges(dt) {
    if (!state.lunges) return;
    for (const id of Object.keys(state.lunges)) {
      const lunge = state.lunges[id];
      lunge.t += dt / 340;
      const reach = Math.sin(Math.min(1, lunge.t) * Math.PI) * 0.34;
      lunge.unit.renderX = lunge.unit.x + lunge.dx * reach;
      lunge.unit.renderY = lunge.unit.y + lunge.dy * reach;
      if (lunge.t >= 1) {
        lunge.unit.renderX = lunge.unit.x;
        lunge.unit.renderY = lunge.unit.y;
        delete state.lunges[id];
      }
    }
  }

  /* ---------------- Turn flow ---------------- */

  /*
   * After any action, decide whether the map ended. Returns true when
   * the battle is over (and the end sequence has been scheduled).
   */
  function settleBattleEnd(lastActor) {
    if (lastActor && AB.checkSeize(state, lastActor)) {
      AB.log(state, lastActor.name + " seizes the fort!", "good");
      finishMap("victory");
      return true;
    }
    const end = AB.checkBattleEnd(state);
    if (end) {
      finishMap(end);
      return true;
    }
    return false;
  }

  function finishMap(result) {
    state.busy = true;
    state.skillArmed = false;
    if (result === "victory") {
      AB.showBanner(state, "⚑ VICTORY", state.map.name + " is yours.", 2200);
      after(1700, function () {
        state.busy = false;
        AB.onMapVictory(state);
        if (state.screen === "battle") beginActivation();
      });
    } else {
      AB.showBanner(state, "☠ DEFEAT", "The banner falls on " + state.map.name + ".", 2200);
      after(1700, function () {
        state.busy = false;
        AB.onMapDefeat(state);
      });
    }
  }

  /* End the active unit's activation and bring on the next. */
  function endActivation() {
    const unit = state.activeUnit;
    if (unit) unit.acted = true;
    state.skillArmed = false;
    state.undoSnapshot = null;
    state.forecastTarget = null;
    if (settleBattleEnd(unit)) return;
    beginActivation();
  }

  /* Advance initiative; run the AI when the Host is up. */
  function beginActivation() {
    const unit = AB.advanceTurn(state);
    if (!unit) {
      settleBattleEnd(null);
      return;
    }
    state.inspectUnit = unit;
    if (unit.team === "enemy") {
      state.busy = true;
      after(520, function () { runEnemyActivation(unit); });
    } else {
      AB.audio.playTurn();
      AB.log(state, unit.name + " to act.", "info");
    }
  }

  function runEnemyActivation(unit) {
    if (!unit.alive || state.screen !== "battle") {
      state.busy = false;
      endActivation();
      return;
    }
    const plan = AB.planEnemyActivation(state, unit);
    animateMove(unit, plan.path, function () {
      state.busy = true;
      const action = plan.action;
      if (action.type === "attack" && action.target.alive) {
        strikeSequence(unit, action.target, endActivation);
      } else if (action.type === "heal" && action.target.alive) {
        const line = AB.executeSkill(state, unit, action.target);
        AB.log(state, line, "bad");
        after(620, endActivation);
      } else if (action.type === "skill") {
        const line = AB.executeSkill(state, unit, null);
        AB.log(state, line, "bad");
        after(780, endActivation);
      } else {
        after(240, endActivation);
      }
    });
  }

  /*
   * One plain attack with full theatre: lunge, slash, numbers, counter.
   * The maths resolve in combat.js; this only stages them.
   */
  function strikeSequence(attacker, defender, done) {
    state.busy = true;
    animateLunge(attacker, defender);
    const weapon = AB.CLASSES[attacker.cls].weapon;
    if (weapon === "bow") AB.audio.playBow();
    else if (weapon === "staff") AB.audio.playMagic();
    else AB.audio.playSlash(attacker.boss);
    after(190, function () {
      AB.fx.slash(state, attacker, defender, attacker.boss);
      const before = defender.hp;
      const result = AB.performAttack(state, attacker, defender);
      if (result.strike.hit && defender.alive) AB.audio.playHurt();
      if (!defender.alive && before > 0) AB.audio.playDeath();
      if (result.counter && defender.alive) {
        after(330, function () {
          animateLunge(defender, attacker);
          AB.fx.slash(state, defender, attacker, false);
          AB.audio.playSlash(false);
        });
      }
      after(result.counter ? 820 : 620, function () {
        state.busy = false;
        done();
      });
    });
  }

  /* ---------------- Player actions ---------------- */

  function playerUnitReady() {
    const unit = state.activeUnit;
    return state.screen === "battle" && !state.busy && !state.scene &&
      unit && unit.team === "player" && unit.alive;
  }

  function moveActiveUnitTo(tile) {
    const unit = state.activeUnit;
    const bonus = unit.bonusMove > 0;
    const savedMov = unit.mov;
    if (bonus) unit.mov = unit.bonusMove;
    const moveRange = AB.computeMoveRange(state, unit);
    unit.mov = savedMov;
    const node = moveRange.get(AB.tileKey(tile.x, tile.y));
    if (!node || !AB.canStopAt(state, unit, tile.x, tile.y)) return false;
    if (tile.x === unit.x && tile.y === unit.y) return false;
    if (!bonus) {
      state.undoSnapshot = { x: unit.x, y: unit.y };
    }
    const path = AB.pathToNode(node);
    unit.moved = true;
    unit.bonusMove = 0;
    AB.audio.playSelect();
    animateMove(unit, path, function () {
      state.inspectUnit = unit;
      if (bonus) endActivation();
      else if (settleBattleEnd(unit)) return;
    });
    return true;
  }

  function tileClicked(x, y) {
    if (!playerUnitReady()) return;
    const unit = state.activeUnit;
    const occupant = AB.unitAt(state, x, y);

    /* Skill targeting takes precedence over everything else. */
    if (state.skillArmed) {
      const targets = AB.skillTargets(state, unit);
      const target = targets.find(function (t) { return t.x === x && t.y === y; });
      if (target) {
        state.skillArmed = false;
        state.undoSnapshot = null;
        state.busy = true;
        animateLunge(unit, target);
        after(200, function () {
          const line = AB.executeSkill(state, unit, target);
          AB.log(state, line, "good");
          after(720, function () {
            state.busy = false;
            if (unit.bonusMove > 0 && unit.alive &&
                !AB.checkBattleEnd(state)) {
              AB.log(state, unit.name + " may slip 2 tiles — click a blue tile or Wait.", "info");
              return; /* Shadow Strike's free reposition */
            }
            endActivation();
          });
        });
      } else {
        state.skillArmed = false;
        AB.audio.playClick();
      }
      return;
    }

    /* Attack a red-ringed enemy. */
    if (occupant && occupant.team === "enemy" &&
        AB.inAttackRange(state, unit, x, y)) {
      state.undoSnapshot = null;
      strikeSequence(unit, occupant, endActivation);
      return;
    }

    /* Move to a blue tile (or slip away after Shadow Strike). */
    if ((!unit.moved || unit.bonusMove > 0) && moveActiveUnitTo({ x: x, y: y })) {
      return;
    }

    /* Otherwise just inspect whoever stands there. */
    if (occupant) {
      state.inspectUnit = occupant;
      AB.audio.playClick();
    }
  }

  function skillButtonPressed() {
    if (!playerUnitReady()) return;
    const unit = state.activeUnit;
    const skill = AB.CLASSES[unit.cls].skill;
    if (!AB.skillReady(unit)) return;
    if (state.skillArmed) {
      state.skillArmed = false;
      return;
    }
    if (skill.kind === "rally") {
      state.busy = true;
      const line = AB.executeSkill(state, unit, null);
      AB.log(state, line, "good");
      after(640, function () {
        state.busy = false;
        endActivation();
      });
      return;
    }
    const targets = AB.skillTargets(state, unit);
    if (targets.length === 0) {
      AB.log(state, "No valid target for " + skill.name + " from here.", "info");
      AB.audio.playDeny();
      return;
    }
    state.skillArmed = true;
    AB.audio.playSelect();
  }

  function restartCurrentMap() {
    const mapIndex = state.mapIndex;
    for (const hero of state.heroes) {
      hero.alive = true;
      hero.hp = hero.maxHp;
      hero.deathFade = 0;
    }
    state.pendingLevelUps = [];
    state.levelUpChoice = null;
    AB.loadMap(state, mapIndex);
    AB.showBanner(state, state.map.name, state.map.objective, 2600);
    beginActivation();
  }

  function buttonClicked(id) {
    AB.audio.unlock();
    if (id === "mute") {
      AB.audio.toggleMute();
      return;
    }
    if (state.scene) return; /* showcase scenes stay staged */
    if (id === "skill") skillButtonPressed();
    else if (id === "wait") {
      if (playerUnitReady()) {
        AB.log(state, state.activeUnit.name + " waits.", "info");
        endActivation();
      }
    } else if (id === "undo") {
      if (playerUnitReady() && state.undoSnapshot) {
        const unit = state.activeUnit;
        unit.x = state.undoSnapshot.x;
        unit.y = state.undoSnapshot.y;
        unit.renderX = unit.x;
        unit.renderY = unit.y;
        unit.moved = false;
        state.undoSnapshot = null;
        AB.audio.playClick();
      }
    } else if (id === "restart") {
      if (state.screen === "battle" && !state.busy) restartCurrentMap();
    } else if (id.indexOf("upgrade") === 0) {
      if (state.screen === "levelup") {
        AB.chooseUpgrade(state, Number(id.slice("upgrade".length)));
        if (state.screen === "battle") beginActivation();
      }
    } else if (id === "playAgain") {
      if (state.screen === "victory") {
        state = AB.startCampaign(null);
        beginActivation();
      } else if (state.screen === "defeat") {
        restartCurrentMap();
      }
    } else if (id === "restartCampaign") {
      state = AB.startCampaign(null);
      beginActivation();
    }
  }

  function keyAction(name) {
    if (name === "mute") {
      AB.audio.unlock();
      AB.audio.toggleMute();
      return;
    }
    if (state.scene) return;
    if (name === "wait" && playerUnitReady()) {
      AB.log(state, state.activeUnit.name + " waits.", "info");
      endActivation();
    } else if (name === "cancel") {
      state.skillArmed = false;
    } else if (name === "restart") {
      if (state.screen === "battle" && !state.busy) restartCurrentMap();
    } else if (name === "cycleInspect") {
      const heroes = AB.livingUnits(state, "player");
      if (heroes.length) {
        const current = heroes.indexOf(state.inspectUnit);
        state.inspectUnit = heroes[(current + 1) % heroes.length];
        state.cursorTile = { x: state.inspectUnit.x, y: state.inspectUnit.y };
        state.hoverTile = state.cursorTile;
      }
    } else if (name === "confirmScreen") {
      if (state.screen === "victory") buttonClicked("playAgain");
      else if (state.screen === "defeat") buttonClicked("playAgain");
    }
  }

  AB.actions = {
    tileClicked: tileClicked,
    buttonClicked: buttonClicked,
    keyAction: keyAction,
  };
  AB.attachInput(canvas, function () { return state; });

  /* The first activation of a fresh (non-scene) campaign. */
  if (!state.scene) beginActivation();

  /* ---------------- Render loop ---------------- */

  let lastTime = performance.now();

  function frame(now) {
    const dt = Math.min(100, now - lastTime);
    lastTime = now;
    state.buttons = [];
    updateMoveAnim(dt);
    updateLunges(dt);
    AB.fx.update(state, dt);

    /* Keep the battle showcase alive with fresh impact effects. */
    if (state.scene === "battle") {
      state.sceneFxTimer += dt;
      if (state.sceneFxTimer > 2400) {
        state.sceneFxTimer = 0;
        const brute = state.forecastTarget;
        const mage = state.activeUnit;
        if (brute && mage) {
          AB.fx.novaBlast(state, brute);
          AB.fx.slash(state, mage, brute, true);
          const fx = AB.fx.ensure(state);
          fx.numbers.push(
            { x: brute.x, y: brute.y, text: "19!", kind: "crit", age: 0, ttl: 2400, jitter: 0 },
            { x: brute.x + 1, y: brute.y, text: "8", kind: "hit", age: 150, ttl: 2400, jitter: 0.15 },
          );
        }
      }
    }

    AB.drawBackdrop(ctx, now);
    if (state.screen === "battle") {
      AB.drawTopBar(ctx, state, now);
      AB.drawBoard(ctx, state, now);
      AB.drawSidePanel(ctx, state, now);
      AB.drawBottomBar(ctx, state);
      AB.drawBanner(ctx, state, now);
    } else if (state.screen === "levelup") {
      AB.drawLevelUpScreen(ctx, state, now);
    } else {
      AB.drawEndScreen(ctx, state, now);
    }
    AB.fx.drawEmbers(ctx, state);
    AB.drawVignette(ctx);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})(window.AB = window.AB || {});
