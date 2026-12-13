/*
 * input.js — mouse and keyboard, translated into game intentions.
 *
 * This file knows nothing about tactics rules. It converts raw events
 * into calls on AB.actions (installed by main.js):
 *   tileClicked(x, y)   a board tile was chosen
 *   buttonClicked(id)   a UI button from state.buttons was chosen
 *   keyAction(name)     "wait" | "cancel" | "restart" | "mute" | ...
 * Hover state (mouse position, hovered tile, inspected unit) is kept on
 * the game state so the renderers can highlight exactly what the
 * player is pointing at.
 */
(function (AB) {
  "use strict";

  /* Convert a mouse event to canvas pixel coordinates. */
  function eventPosition(canvas, event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  /* Topmost registered button under a point, or null. */
  function buttonAt(state, pos) {
    for (let i = state.buttons.length - 1; i >= 0; i -= 1) {
      const b = state.buttons[i];
      if (pos.x >= b.x && pos.x <= b.x + b.w &&
          pos.y >= b.y && pos.y <= b.y + b.h) {
        return b;
      }
    }
    return null;
  }
  AB.buttonAt = buttonAt;

  AB.attachInput = function attachInput(canvas, getState) {
    canvas.addEventListener("mousemove", function (event) {
      const state = getState();
      const pos = eventPosition(canvas, event);
      state.mouse = pos;
      const tile = AB.pixelToTile(pos.x, pos.y);
      state.hoverTile = tile;
      if (tile) {
        state.cursorTile = tile;
        const occupant = AB.unitAt(state, tile.x, tile.y);
        if (occupant) state.inspectUnit = occupant;
        else if (state.activeUnit) state.inspectUnit = state.activeUnit;
      }
      const button = buttonAt(state, pos);
      canvas.style.cursor = button && !button.disabled ? "pointer" : "default";
    });

    canvas.addEventListener("mouseleave", function () {
      const state = getState();
      state.mouse = null;
      state.hoverTile = null;
    });

    canvas.addEventListener("click", function (event) {
      const state = getState();
      AB.audio.unlock();
      canvas.focus();
      const pos = eventPosition(canvas, event);
      const button = buttonAt(state, pos);
      if (button) {
        if (!button.disabled) AB.actions.buttonClicked(button.id);
        return;
      }
      const tile = AB.pixelToTile(pos.x, pos.y);
      if (tile && state.screen === "battle") {
        AB.actions.tileClicked(tile.x, tile.y);
      }
    });

    /* Touch taps act as clicks, with hover set first so forecasts show. */
    canvas.addEventListener("touchstart", function (event) {
      const touch = event.changedTouches[0];
      if (!touch) return;
      event.preventDefault();
      const state = getState();
      AB.audio.unlock();
      const pos = eventPosition(canvas, touch);
      state.mouse = pos;
      state.hoverTile = AB.pixelToTile(pos.x, pos.y);
      const button = buttonAt(state, pos);
      if (button) {
        if (!button.disabled) AB.actions.buttonClicked(button.id);
        return;
      }
      if (state.hoverTile && state.screen === "battle") {
        AB.actions.tileClicked(state.hoverTile.x, state.hoverTile.y);
      }
    }, { passive: false });

    canvas.addEventListener("contextmenu", function (event) {
      event.preventDefault();
      AB.actions.keyAction("cancel");
    });

    window.addEventListener("keydown", function (event) {
      const state = getState();
      const key = event.key.toLowerCase();
      AB.audio.unlock();

      /* Upgrade cards answer to 1 / 2 / 3. */
      if (state.screen === "levelup" && ["1", "2", "3"].indexOf(key) !== -1) {
        AB.actions.buttonClicked("upgrade" + (Number(key) - 1));
        return;
      }
      if (key === "m") { AB.actions.keyAction("mute"); return; }
      if (key === "r") { AB.actions.keyAction("restart"); return; }
      if (state.screen !== "battle") {
        if (key === "enter" || key === " ") {
          AB.actions.keyAction("confirmScreen");
        }
        return;
      }

      const cursor = state.cursorTile ||
        (state.activeUnit
          ? { x: state.activeUnit.x, y: state.activeUnit.y }
          : { x: 0, y: 0 });
      const moves = {
        arrowup: [0, -1], w: [0, -1],
        arrowdown: [0, 1], s: [0, 1],
        arrowleft: [-1, 0], a: [-1, 0],
        arrowright: [1, 0], d: [1, 0],
      };
      if (moves[key]) {
        event.preventDefault();
        const next = {
          x: Math.max(0, Math.min(AB.GRID_W - 1, cursor.x + moves[key][0])),
          y: Math.max(0, Math.min(AB.GRID_H - 1, cursor.y + moves[key][1])),
        };
        state.cursorTile = next;
        state.hoverTile = next;
        const occupant = AB.unitAt(state, next.x, next.y);
        if (occupant) state.inspectUnit = occupant;
        AB.audio.playClick();
        return;
      }
      if (key === "enter" || key === " ") {
        event.preventDefault();
        AB.actions.tileClicked(cursor.x, cursor.y);
      } else if (key === "escape") {
        AB.actions.keyAction("cancel");
      } else if (key === "e") {
        AB.actions.keyAction("wait");
      } else if (key === "tab") {
        event.preventDefault();
        AB.actions.keyAction("cycleInspect");
      }
    });
  };
})(window.AB = window.AB || {});
