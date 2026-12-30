/**
 * Story 17.2: the stubbed `navigator.getGamepads` of the controller browser checks (the same stub as Story 17.1's
 * `gamepadDomLayout.test.ts`; kept in a file that is not a test, so importing it runs no other file's tests).
 */
/** The stub: `window.__pads` is what `navigator.getGamepads()` returns; `__pad(i, id)` plugs one in; rumbles are recorded. */
export const GAMEPAD_STUB = `(() => {
  window.__pads = [null, null, null, null];
  window.__rumbles = [];
  Object.defineProperty(navigator, "getGamepads", { value: () => window.__pads, configurable: true });
  window.__pad = (index, id) => (window.__pads[index] = {
    id, index, connected: true, mapping: "standard", timestamp: 0, axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    vibrationActuator: { playEffect: (type, p) => { window.__rumbles.push(p.duration); return Promise.resolve("complete"); } },
  });
  window.__btn = (index, b, on) => { window.__pads[index].buttons[b] = { pressed: on, value: on ? 1 : 0 }; };
  window.__axes = (index, lx, ly, rx, ry) => { const a = window.__pads[index].axes; a[0] = lx; a[1] = ly; a[2] = rx; a[3] = ry; };
})();`;
