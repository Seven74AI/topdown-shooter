/**
 * Story 9.3 proposal: the action plan (dead-city-model §5). Every action of every weapon, its goal, its REAL duration
 * (balance JSON), and the parts on one timeline. `poseAt` is the plan as a function of time: the page's player plays
 * it, and it is the build's spec (the game would run the same function on the player's state).
 */
import WEAPONS_JSON from "../../../../packages/shared/src/config/balance/weapons.json";
import PLAYER_JSON from "../../../../packages/shared/src/config/balance/player.json";
import { PULSE_PERIOD_MS } from "../../../../apps/client/src/render/pulse";
import { FAMILY_OF, KEYS, KEYS_B, DOWN_KEYS, DOWN_KEYS_B, W0, type Family, type Key, type WT, type Item } from "./model";

type WJ = { kind: string; rateHz?: number; reloadS?: number; magazine?: number; arcDeg?: number; fuelS?: number; wielderSlowPct?: number; pellets?: number };
export const BAL = WEAPONS_JSON as unknown as Record<string, WJ>;
export const SWAP_S = PLAYER_JSON.swapS;
export const DOWNED_S = PLAYER_JSON.downedS;
export const REVIVE_S = PLAYER_JSON.reviveS;
export const SPEED_MPS = PLAYER_JSON.speedMps;
export const PULSE_S = PULSE_PERIOD_MS / 1000;
/** One step per 1.1 m walked (distance-locked: no foot sliding at any speed). */
export const STEP_M = 1.1;

export type ActionId = "hold" | "walk" | "strafe" | "fire" | "reload" | "swap" | "downed" | "downedLate" | "revive";
export const ACTION_NAME: Readonly<Record<ActionId, string>> = {
  hold: "Hold (idle)",
  walk: "Walk",
  strafe: "Strafe (move left, aim ahead)",
  fire: "Fire / swing",
  reload: "Reload",
  swap: "Swap / buy",
  downed: "Downed",
  downedLate: "Downed, last 5 s",
  revive: "Revived",
};
export type FxKind = "flash" | "shell" | "pmag" | "rmag" | "arc" | "heavyArc" | "saw" | "flame" | "thump" | "hiss" | "canister" | "insert" | "pump";
export interface Seg {
  readonly t0: number;
  readonly t1: number;
  readonly a: string;
  /** Crossfade to this key over the segment (free-hand moves); absent = hold `a` (a cut at the boundary). */
  readonly b?: string;
  /** Extra head turn / twist / lean on top of the key (continuous, cheap sprite turns). */
  readonly hd?: number;
  readonly item?: Item;
}
export interface Kick {
  readonly t: number;
  /** Peak kick back along the aim (r). */
  readonly amp: number;
  readonly rise: number;
  readonly fall: number;
  /** Extra torso twist at the peak (rad). */
  readonly tw?: number;
}
export interface Fx {
  readonly t: number;
  readonly kind: FxKind;
  readonly dur?: number;
}
export interface Plan {
  readonly weapon: string;
  readonly action: ActionId;
  readonly take: "A" | "B";
  readonly fam: Family | "down";
  readonly durS: number;
  readonly goal: string;
  readonly durNote: string;
  readonly segs: readonly Seg[];
  readonly kicks: readonly Kick[];
  readonly fx: readonly Fx[];
  /** Composed key moments (s) and what each shows. */
  readonly moments: readonly (readonly [number, string])[];
  readonly walking?: boolean;
  /** Direction of travel relative to the facing (rad): 0 forward, −π/2 to the left. The body keeps facing the aim. */
  readonly walkDir?: number;
  readonly running?: boolean;
  /** Chainsaw shake on (take 4's 1.2 page px). */
  readonly shake?: boolean;
  /** Notes per lane (the dope sheet's words). */
  readonly lanes: Readonly<Record<Lane, string>>;
}
export type Lane = "arms" | "hands" | "weapon" | "torso" | "head" | "fx";
export const LANES: readonly (readonly [Lane, string])[] = [
  ["arms", "Arms (baked key)"],
  ["hands", "Hands"],
  ["weapon", "Weapon frame"],
  ["torso", "Torso / shoulders"],
  ["head", "Head"],
  ["fx", "Game FX"],
];

const cyc = (w: string): number => 1 / (BAL[w]?.rateHz ?? 1);
const reloadS = (w: string): number => BAL[w]?.reloadS ?? 0;
const r2 = (x: number): number => Math.round(x * 1000) / 1000;

/* ---------------- fire / swing ---------------- */
function firePlan(w: string): Omit<Plan, "weapon" | "action" | "take" | "fam"> {
  const c = cyc(w);
  const shots = (n: number, amp: number, rise: number, fall: number, tw = 0): Kick[] => Array.from({ length: n }, (_, i) => ({ t: r2(i * c), amp, rise, fall, tw }));
  switch (w) {
    case "pistol": {
      const n = 3;
      return {
        durS: n * c + 0.4,
        durNote: `3 shots at the Pistol's ${BAL.pistol?.rateHz} Hz (${r2(c)} s apart)`,
        goal: "Every shot reads: a sharp snap back along the aim, back on target before the next shot.",
        segs: [{ t0: 0, t1: n * c + 0.4, a: "hold" }],
        kicks: shots(n, 0.1, 0.03, 0.15),
        fx: shots(n, 0, 0, 0).flatMap((k) => [{ t: k.t, kind: "flash" as const }, { t: k.t + 0.02, kind: "shell" as const }]),
        moments: [[0, "rest on target"], [0.03, "peak of the kick (flash)"], [0.12, "settling"], [c, "next shot"]],
        lanes: { arms: "hold key all through (arms locked)", hands: "both on the grip", weapon: "kicks 0.10 r back in 30 ms, returns in 150 ms", torso: "still (the hunch absorbs it)", head: "flinches back 0.02 r with the kick", fx: "flash at the game's muzzle point; brass flies right" },
      };
    }
    case "smg":
    case "assault_rifle": {
      const n = w === "smg" ? 8 : 5;
      const amp = w === "smg" ? 0.05 : 0.08;
      return {
        durS: n * c + 0.4,
        durNote: `${n} shots at ${BAL[w]?.rateHz} Hz (${r2(c)} s apart)`,
        goal: "Automatic fire reads as a steady shudder into the shoulder, not a wobble of the aim.",
        segs: [{ t0: 0, t1: n * c + 0.4, a: "hold" }],
        kicks: shots(n, amp, 0.02, Math.min(0.1, c * 0.9), 0.02),
        fx: shots(n, 0, 0, 0).flatMap((k) => [{ t: k.t, kind: "flash" as const }, { t: k.t + 0.015, kind: "shell" as const }]),
        moments: [[0, "on target"], [0.02, "kick"], [c * 2 + 0.02, "third shot"], [n * c + 0.2, "settled"]],
        lanes: { arms: "hold key (no new picture)", hands: "on the grip and forend", weapon: `kick ${amp} r per shot, back within one shot`, torso: "a 0.02 rad jolt per shot into the right shoulder", head: "steady on the stock", fx: "flash per shot; brass to the right" },
      };
    }
    case "shotgun":
    case "hunting_rifle": {
      const sg = w === "shotgun";
      const n = 2;
      const segs: Seg[] = [];
      const fx: Fx[] = [];
      for (let i = 0; i < n; i++) {
        const t = i * c;
        segs.push({ t0: t, t1: t + 0.26, a: "hold" }, { t0: t + 0.26, t1: t + 0.4, a: sg ? "pump" : "lever" }, { t0: t + 0.4, t1: t + c, a: "hold" });
        fx.push({ t, kind: "flash" }, { t: t + 0.32, kind: sg ? "pump" : "shell" });
        if (sg) fx.push({ t: t + 0.34, kind: "shell" });
      }
      return {
        durS: n * c + 0.3,
        durNote: `2 shots at ${BAL[w]?.rateHz} Hz (${r2(c)} s apart); ${sg ? "the pump" : "the lever"} in the gap`,
        goal: sg ? "A big shove into the shoulder, then the pump: the gap between shots is visible work." : "A heavy shove, then the lever thrown: one deliberate shot at a time.",
        segs,
        kicks: Array.from({ length: n }, (_, i) => ({ t: r2(i * c), amp: sg ? 0.22 : 0.24, rise: 0.035, fall: 0.22, tw: 0.06 })),
        fx,
        moments: [[0.035, "peak kick"], [0.3, sg ? "pump back (shell out)" : "lever forward (shell out)"], [0.45, "back on target"], [c, "next shot"]],
        lanes: { arms: `hold → ${sg ? "pump" : "lever"} key (0.26–0.40 s) → hold`, hands: sg ? "support hand rides the forend back 0.24 r" : "firing hand throws the lever forward 0.26 r", weapon: "kick 0.22–0.24 r in 35 ms, back in 220 ms", torso: "0.06 rad jolt round to the right", head: "on the stock", fx: sg ? "blast; the spent shell flies right on the pump" : "flash; the case flies right on the lever" },
      };
    }
    case "grenade_launcher":
      return {
        durS: c + 0.5,
        durNote: `one shot (${BAL.grenade_launcher?.rateHz} Hz: ${r2(c)} s between shots)`,
        goal: "The heaviest kick in the game: the whole body is shoved back and recovers slowly.",
        segs: [{ t0: 0, t1: c + 0.5, a: "hold" }],
        kicks: [{ t: 0, amp: 0.34, rise: 0.04, fall: 0.5, tw: 0.1 }],
        fx: [{ t: 0, kind: "thump" }],
        moments: [[0, "fire"], [0.04, "peak (body shoved back)"], [0.3, "recovering"], [0.6, "steady"]],
        lanes: { arms: "hold key", hands: "on grip and under the barrel", weapon: "kick 0.34 r, back over 0.5 s", torso: "shoved back with the gun (the same kick) and 0.1 rad round", head: "jerks back with the torso", fx: "the launch thump and puff (group 5 BT)" },
      };
    case "flamethrower":
    case "gas_torch":
      return {
        durS: 2.4,
        durNote: `2 s of flame (fuel ${BAL[w]?.fuelS} s; damage pulses every ${(BAL[w] as { pulseS?: number }).pulseS} s)`,
        goal: "The flame is the show: the body braces and turns its face from the heat; nothing sweeps (the cone is the hit area).",
        segs: [{ t0: 0, t1: 0.15, a: "hold" }, { t0: 0.15, t1: 2.15, a: "hold", hd: 0.28 }, { t0: 2.15, t1: 2.4, a: "hold" }],
        kicks: [{ t: 0.15, amp: 0.04, rise: 0.1, fall: 2.2 }],
        fx: [{ t: 0.15, kind: "flame", dur: 2.0 }],
        moments: [[0.1, "about to fire"], [0.6, "flame on: face turned from the heat"], [2.3, "flame off"]],
        lanes: { arms: "hold key", hands: "both on the wand", weapon: "pushed 0.04 r back (brace) while firing", torso: "braced, still", head: "turns 0.28 rad away from the flame while it burns", fx: "the flame stream (group 5 FS-A) and the pilot glow" },
      };
    case "machete":
    case "fire_axe": {
      const axe = w === "fire_axe";
      const a = axe ? [0.05, 0.3, 0.45] : [0.03, 0.16, 0.24];
      const segs: Seg[] = [
        { t0: 0, t1: a[0] as number, a: "mid" },
        { t0: a[0] as number, t1: a[1] as number, a: "end" },
        { t0: a[1] as number, t1: a[2] as number, a: "mid" },
        { t0: a[2] as number, t1: c, a: "guard" },
      ];
      const fx: Fx[] = [{ t: 0, kind: axe ? "heavyArc" : "arc" }];
      if (!axe) {
        // a chained second swing: backhand from the follow-through (alternating, no recovery needed)
        segs.length = 2;
        segs.push({ t0: a[1] as number, t1: c, a: "end" }, { t0: c, t1: c + 0.03, a: "mid" }, { t0: c + 0.03, t1: c + 0.2, a: "guard" }, { t0: c + 0.2, t1: c + 0.6, a: "guard" });
        fx.push({ t: c, kind: "arc" });
      } else segs.push({ t0: c, t1: c + 0.4, a: "guard" });
      return {
        durS: axe ? c + 0.4 : c + 0.6,
        durNote: axe ? `one swing (${BAL.fire_axe?.rateHz} Hz: ${r2(c)} s; arc ${BAL.fire_axe?.arcDeg}°)` : `two chained swings at ${BAL.machete?.rateHz} Hz (${r2(c)} s apart; arc ${BAL.machete?.arcDeg}°)`,
        goal: axe
          ? "The hit happens on the first tick (no windup in the sim), so the guard IS the windup: cocked and ready; the strike and follow-through sell the weight."
          : "Fast, scrappy slashes: forehand then backhand, the free hand up; the blade's sweep matches the 110° arc.",
        segs,
        kicks: [],
        fx,
        moments: axe ? [[-0.01, "guard (wound up)"], [0.02, "hit: head straight ahead"], [0.15, "follow-through"], [0.6, "back to guard"]] : [[-0.01, "guard"], [0.01, "hit (forehand)"], [0.1, "follow-through"], [c + 0.01, "backhand hit"], [c + 0.3, "guard"]],
        lanes: {
          arms: axe ? "guard → mid (the hit) → end → mid → guard (cuts, no crossfade: the hands carry the weapon)" : "guard → mid → end; then end → mid → guard as the backhand",
          hands: axe ? "both on the haft" : "firing hand on the grip; the free hand up, fending",
          weapon: axe ? "turns +66° → 0 → −72° with the keys (140° arc)" : "turns +54° → 0 → −57° (110° arc)",
          torso: axe ? "wound −0.45 rad → thrown to +0.45" : "−0.25 → +0.4 rad",
          head: "steady on the target",
          fx: axe ? `the heavy arc, ${200} ms (game AXE_SWING_MS), screen shake` : "the swing wedge, 120 ms (game SWING_MS)",
        },
      };
    }
    case "chainsaw":
      return {
        durS: 2.0,
        durNote: `2 s of cutting (${BAL.chainsaw?.rateHz} hits per s, arc ${BAL.chainsaw?.arcDeg}°)`,
        goal: "Pushing a running engine into something: lean in, arms out, the whole figure buzzes.",
        segs: [{ t0: 0, t1: 0.08, a: "hold", b: "cut" }, { t0: 0.08, t1: 1.9, a: "cut" }, { t0: 1.9, t1: 2.0, a: "cut", b: "hold" }],
        kicks: [],
        fx: [{ t: 0.08, kind: "saw", dur: 1.82 }],
        moments: [[0, "idle"], [0.5, "cutting (running chain, shake)"], [1.95, "easing off"]],
        running: true,
        shake: true,
        lanes: { arms: "hold ⇄ cut (crossfade 80 ms: hands stay on the saw)", hands: "rear handle and top loop", weapon: "running-chain picture, pushed 0.12 r ahead", torso: "leans 0.12 r into the cut", head: "down over the saw", fx: "the saw's standing wedge 140 ms per hit, sparks / blood (group 5 CS-A)" },
      };
  }
  return { durS: 1, durNote: "", goal: "", segs: [{ t0: 0, t1: 1, a: "hold" }], kicks: [], fx: [], moments: [], lanes: { arms: "", hands: "", weapon: "", torso: "", head: "", fx: "" } };
}

/* ---------------- reload ---------------- */
function reloadPlan(w: string): Omit<Plan, "weapon" | "action" | "take" | "fam"> | null {
  const T = reloadS(w);
  if (!T) return null;
  const fam = FAMILY_OF[w] as Family;
  const end = (k: string): Seg => ({ t0: r2(T - 0.12), t1: T, a: k });
  const lanes = (arms: string, hands: string, weapon: string, fx: string): Plan["lanes"] => ({ arms, hands, weapon, torso: "un-blades a little (twist eases), lean drops", head: "turns down to the hands for the whole reload; back on target in the last 0.12 s", fx });
  const goal = `"I'm reloading, cover me" for exactly ${T} s: the weapon leaves the aim at once, the head goes down to the hands, and both are back on target the frame the reload ends.`;
  if (fam === "pistol") {
    return {
      durS: T,
      durNote: `Pistol reloadS ${T} s`,
      goal,
      segs: [
        { t0: 0, t1: 0.12, a: "chest" },
        { t0: 0.12, t1: 0.34, a: "chest", b: "belt" },
        { t0: 0.34, t1: 0.56, a: "belt", b: "chest", item: "pmag" },
        { t0: 0.56, t1: 0.7, a: "chest", b: "rack" },
        { t0: 0.7, t1: 0.82, a: "rack" },
        { t0: 0.82, t1: 0.88, a: "chest" },
        end("hold"),
      ],
      kicks: [],
      fx: [{ t: 0.1, kind: "pmag" }, { t: 0.56, kind: "insert" }, { t: 0.76, kind: "pump" }],
      moments: [[0.05, "gun to the chest, mag drops"], [0.34, "hand at the pouch"], [0.5, "new mag in"], [0.75, "rack"], [0.95, "on target"]],
      lanes: lanes("chest → belt → chest → rack → hold (crossfades: only the support arm moves)", "support hand: butt → pouch → butt → slide", "pulled to the chest, canted 29° (one cut in, one cut out)", "the empty mag falls (0.1 s); a click at 0.56; the rack at 0.76"),
    };
  }
  if (fam === "smg" || (fam === "rifle" && w === "assault_rifle")) {
    const s = T / 2.0;
    const t = (x: number): number => r2(x * s);
    return {
      durS: T,
      durNote: `${w === "smg" ? "SMG" : "Assault Rifle"} reloadS ${T} s (one keyframe set, timed to it)`,
      goal,
      segs: [
        { t0: 0, t1: t(0.15), a: "cant" },
        { t0: t(0.15), t1: t(0.6), a: "cant", b: "belt" },
        { t0: t(0.6), t1: t(1.05), a: "belt", b: "cant", item: "rmag" },
        { t0: t(1.05), t1: t(1.2), a: "cant" },
        { t0: t(1.2), t1: t(1.45), a: "cant", b: "charge" },
        { t0: t(1.45), t1: t(1.65), a: "charge" },
        { t0: t(1.65), t1: r2(T - 0.12), a: "charge", b: "cant" },
        end("hold"),
      ],
      kicks: [],
      fx: [{ t: t(0.18), kind: "rmag" }, { t: t(1.08), kind: "insert" }, { t: t(1.55), kind: "pump" }],
      moments: [[t(0.1), "canted, mag drops"], [t(0.6), "hand at the pouch"], [t(1.08), "mag in"], [t(1.55), "charging handle"], [T - 0.05, "on target"]],
      lanes: lanes("cant → belt → cant → charge → cant → hold", "support hand: mag well → pouch → mag well → charging handle", "canted 18° and pulled 0.18 r in", "the empty mag falls; a click; the charge"),
    };
  }
  if (fam === "rifle" || fam === "launcher") {
    // one round at a time: shotgun 6 shells, hunting rifle 5 rounds, launcher 4 grenades
    const n = BAL[w]?.magazine ?? 4;
    const gl = fam === "launcher";
    const a = gl ? "open" : "cant";
    const t0 = 0.12;
    const tail = gl ? 0.32 : w === "shotgun" ? 0.24 : 0.3;
    const per = r2((T - t0 - 0.12 - tail) / n);
    const segs: Seg[] = [{ t0: 0, t1: t0, a }];
    const fx: Fx[] = [];
    const it: Item = w === "shotgun" ? "shell" : gl ? "grenade" : "round";
    for (let i = 0; i < n; i++) {
      const s0 = r2(t0 + i * per);
      segs.push({ t0: s0, t1: r2(s0 + per / 2), a, b: "belt" }, { t0: r2(s0 + per / 2), t1: r2(s0 + per), a: "belt", b: a, item: it });
      fx.push({ t: r2(s0 + per), kind: "insert" });
    }
    const tEnd = r2(t0 + n * per);
    const last = w === "shotgun" ? "pump" : w === "hunting_rifle" ? "lever" : "open";
    if (w === "shotgun" || w === "hunting_rifle") {
      segs.push({ t0: tEnd, t1: r2(T - 0.12), a: last, hd: 0.22 });
      fx.push({ t: tEnd + 0.04, kind: "pump" });
    } else segs.push({ t0: tEnd, t1: r2(T - 0.12), a: "open" });
    segs.push(end("hold"));
    return {
      durS: T,
      durNote: `${w === "shotgun" ? "Shotgun" : gl ? "Grenade Launcher" : "Hunting Rifle"} reloadS ${T} s; ${n} ${it}s, one every ${per} s (the sim refills all ${n} at the end)`,
      goal,
      segs,
      kicks: [],
      fx,
      moments: [[0.06, "canted"], [r2(t0 + per / 2), `hand at the ${gl ? "bandolier" : "pouch"}`], [r2(t0 + per), `${it} in`], [r2(tEnd + 0.06), w === "shotgun" ? "pump" : w === "hunting_rifle" ? "lever" : "drum closed"], [T - 0.05, "on target"]],
      lanes: lanes(`${a} ⇄ belt ×${n} (crossfades) → ${last} → hold`, `support hand pouch → port, ${n} times, a ${it} each time`, gl ? "canted 17°, drum toward the support hand" : "canted 18°", `a click per ${it}`),
    };
  }
  if (fam === "flame_ft") {
    const segs: Seg[] = [{ t0: 0, t1: 0.12, a: "valveA" }];
    let t = 0.12;
    let i = 0;
    while (t + 0.38 <= 2.62) {
      segs.push({ t0: r2(t), t1: r2(t + 0.38), a: i % 2 ? "valveB" : "valveA", b: i % 2 ? "valveA" : "valveB" });
      t += 0.38;
      i++;
    }
    segs.push({ t0: r2(t), t1: r2(T - 0.12), a: i % 2 ? "valveB" : "valveA" }, end("hold"));
    return {
      durS: T,
      durNote: `Flamethrower reloadS ${T} s (fuel ${BAL.flamethrower?.fuelS} s)`,
      goal,
      segs,
      kicks: [],
      fx: [{ t: 0.3, kind: "hiss", dur: 2.3 }],
      moments: [[0.06, "wand dipped, hand to the valve"], [0.5, "turning"], [1.6, "turning"], [T - 0.05, "on target"]],
      lanes: lanes("valveA ⇄ valveB (crossfades every 0.38 s: cranking the valve)", "support hand over the left shoulder on the tank valve", "dipped 20° toward the ground in the firing hand", "a soft vent hiss at the tanks"),
    };
  }
  if (fam === "flame_gt") {
    const segs: Seg[] = [{ t0: 0, t1: 0.12, a: "twistA" }];
    for (let i = 0; i < 3; i++) segs.push({ t0: r2(0.12 + i * 0.26), t1: r2(0.12 + (i + 1) * 0.26), a: i % 2 ? "twistB" : "twistA", b: i % 2 ? "twistA" : "twistB" });
    segs.push({ t0: 0.9, t1: 1.38, a: "belt", item: "canister" });
    for (let i = 0; i < 4; i++) segs.push({ t0: r2(1.38 + i * 0.32), t1: r2(1.38 + (i + 1) * 0.32), a: i % 2 ? "twistB" : "twistA", b: i % 2 ? "twistA" : "twistB" });
    segs.push({ t0: r2(1.38 + 4 * 0.32), t1: r2(T - 0.12), a: "twistA" }, end("hold"));
    return {
      durS: T,
      durNote: `Gas torch reloadS ${T} s`,
      goal,
      segs,
      kicks: [],
      fx: [{ t: 0.9, kind: "canister" }, { t: 2.66, kind: "insert" }],
      moments: [[0.3, "unscrewing"], [0.95, "old canister drops"], [1.2, "new one from the belt"], [2.0, "screwing in"], [T - 0.05, "on target"]],
      lanes: lanes("twist ⇄ ×3 → belt → twist ⇄ ×4 → hold", "support hand round the canister, then at the belt", "pulled in, canted 14°; no canister from 0.9 to 1.38 s", "the empty canister drops and rolls (0.9 s)"),
    };
  }
  return null;
}

/* ---------------- assembly ---------------- */
export function familyKeys(fam: Family, take: "A" | "B"): readonly Key[] {
  const a = KEYS[fam];
  const b = take === "B" ? KEYS_B[fam] : undefined;
  if (!b) return a;
  return a.map((k) => b.find((x) => x.id === k.id) ?? k);
}
export function keyOf(fam: Family | "down", id: string, take: "A" | "B"): Key {
  if (fam === "down") return ((take === "B" ? DOWN_KEYS_B : DOWN_KEYS).find((k) => k.id === id) ?? DOWN_KEYS[0]) as Key;
  return (familyKeys(fam, take).find((k) => k.id === id) ?? KEYS[fam][0]) as Key;
}
/** The key a swap lowers the weapon to (an existing reload key; families without one keep their hold). */
const LOW_KEY: Readonly<Record<Family, string>> = { pistol: "chest", smg: "cant", rifle: "cant", machete: "guard", axe: "guard", chainsaw: "hold", flame_ft: "hold", flame_gt: "twistA", launcher: "open" };
const HOLD_KEY = (fam: Family): string => (fam === "machete" || fam === "axe" ? "guard" : "hold");

export function planFor(weapon: string, action: ActionId, take: "A" | "B" = "A"): Plan | null {
  const fam = FAMILY_OF[weapon] as Family;
  const hold = HOLD_KEY(fam);
  const base = { weapon, action, take, fam } as const;
  if (action === "hold" || action === "walk" || action === "strafe") {
    const walk = action !== "hold";
    const dir = action === "strafe" ? -Math.PI / 2 : 0;
    const D = walk ? 2.2 : 3.6;
    return {
      ...base,
      durS: D,
      durNote: walk ? `${SPEED_MPS} m/s, a step every ${STEP_M} m (${r2(SPEED_MPS / STEP_M)} steps/s)` : "idle loop (take 4's breathing)",
      goal: walk ? "Moving with the weapon ready: shoulders roll with the steps, the weapon and the aim stay steady." : "Ready and alive at rest: today's breathing and weight shift, the weapon on target.",
      segs: [{ t0: 0, t1: D, a: hold }],
      kicks: [],
      fx: [],
      moments: walk ? [[0, "left foot"], [STEP_M / SPEED_MPS / 2, "passing"], [STEP_M / SPEED_MPS, "right foot"]] : [[0, "rest"], [1.8, "breath out"]],
      walking: walk,
      walkDir: dir,
      lanes: walk
        ? { arms: "hold key", hands: "on the weapon", weapon: "follows the arms (no swing: the aim is the facing)", torso: "rolls ±0.05 rad with each step (the arms and weapon don't)", head: "bobs 1 % with each step", fx: dir ? "WK-B: the shoes step toward the travel direction (sideways), the body keeps facing the aim" : "WK-B: two shoes step under the torso" }
        : { arms: "hold key", hands: "on the weapon", weapon: "still", torso: "take 4 breathing (0.8 %, 0.28 Hz) and sway", head: "still", fx: "the flame weapons' pilot flicker (today's glow)" },
    };
  }
  if (action === "fire") return { ...base, ...firePlan(weapon) };
  if (action === "reload") {
    const p = reloadPlan(weapon);
    return p ? { ...base, ...p } : null;
  }
  if (action === "swap") {
    const D = SWAP_S + 0.5;
    return {
      ...base,
      durS: D,
      durNote: `swapS ${SWAP_S} s (player.json); a buy swaps instantly`,
      goal: "The weapon change is seen at once: the old weapon drops out of the aim on the first frame of the swap, the new one is up the frame the swap ends.",
      segs: [{ t0: 0, t1: SWAP_S, a: LOW_KEY[fam] }, { t0: SWAP_S, t1: D, a: hold }],
      kicks: [],
      fx: [],
      moments: [[0.05, "old weapon lowered"], [SWAP_S + 0.02, "new weapon up"]],
      lanes: { arms: `${LOW_KEY[fam]} (an existing key) → the new weapon's hold`, hands: "stay on the weapon", weapon: "lowered for 0.3 s; the new weapon's picture at the end", torso: "eases", head: "glances down", fx: "none" },
    };
  }
  return null;
}
export function downPlan(action: "downed" | "downedLate" | "revive", take: "A" | "B"): Plan {
  const P = PULSE_S;
  const base = { weapon: "", action, take, fam: "down" as const, kicks: [] };
  if (action === "downed") {
    return {
      ...base,
      durS: 4 * P * 2,
      durNote: `downedS ${DOWNED_S} s; the ring pulses every ${P} s, one wave per 2 pulses`,
      goal: "\"Help me\" at a glance, at night, at game size: a slumped body, a hand on the wound, an arm waving on the ring's beat.",
      segs: Array.from({ length: 4 }, (_, i) => ({ t0: i * 2 * P, t1: (i + 1) * 2 * P, a: i % 2 ? "waveB" : "waveA", b: i % 2 ? "waveA" : "waveB" })),
      fx: [],
      moments: [[0, "wave left"], [2 * P * 0.5, "mid-wave"], [2 * P, "wave right"]],
      lanes: { arms: "waveA ⇄ waveB, one crossfade per 2 ring pulses", hands: "one pressed on the wound, one open, waving", weapon: "on the ground at the right hand (the shared picture, turned 100°)", torso: "slumped back (its own picture)", head: "tipped back; turns toward a reviver", fx: "the game's pulsing ring + revive zone (unchanged)" },
    };
  }
  if (action === "downedLate") {
    return {
      ...base,
      durS: 5,
      durNote: "the last 5 s of the 20 s (downedTicksLeft is synced)",
      goal: "Weak = dim: the wave slows and stops, the arm falls to the lap: \"hurry\".",
      segs: [{ t0: 0, t1: 1.6, a: "waveA", b: "waveB" }, { t0: 1.6, t1: 3.2, a: "waveB", b: "slump" }, { t0: 3.2, t1: 5, a: "slump" }],
      fx: [],
      moments: [[0.2, "last wave"], [2.4, "arm falling"], [4, "slumped"]],
      lanes: { arms: "waveA → waveB → slump (slow crossfades)", hands: "the waving hand falls to the lap", weapon: "on the ground", torso: "slumped", head: "drops forward 0.1 rad", fx: "the ring keeps pulsing (unchanged)" },
    };
  }
  return {
    ...base,
    durS: REVIVE_S + 0.6,
    durNote: `reviveS ${REVIVE_S} s; revive done → the holding pose on the next frame`,
    goal: "Being helped: the downed survivor reaches toward the reviver; the frame the revive completes, they stand in their holding pose.",
    segs: [{ t0: 0, t1: 0.25, a: "waveA", b: "reach" }, { t0: 0.25, t1: REVIVE_S, a: "reach" }],
    fx: [],
    moments: [[0.4, "reaching to the reviver"], [REVIVE_S - 0.1, "about to stand"], [REVIVE_S + 0.05, "standing, holding pose"]],
    lanes: { arms: "wave → reach; then the weapon family's hold key", hands: "open, reaching", weapon: "on the ground, then in the hands", torso: "slumped, then standing (a cut)", head: "turned toward the reviver", fx: "the revive arc fills (unchanged)" },
  };
}

/* ---------------- the plan as a function of time ---------------- */
export interface PoseNow {
  a: Key;
  b: Key | null;
  mix: number;
  tw: number;
  lean: number;
  hd: number;
  hx: number;
  w: WT;
  kick: number;
  item: Item | null;
  noCan: boolean;
  running: boolean;
  /** Distance walked (m) for the step clock; null = standing. */
  walkM: number | null;
  walkDir: number;
}
const smooth = (x: number): number => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export function poseAt(p: Plan, tIn: number, out?: PoseNow): PoseNow {
  const t = Math.max(0, Math.min(p.durS - 1e-6, tIn));
  const segs = p.segs;
  let s = segs[segs.length - 1] as Seg;
  for (const x of segs) if (t >= x.t0 && t < x.t1) {
    s = x;
    break;
  }
  const fam = p.fam;
  const ka = keyOf(fam, s.a, p.take);
  const kb = s.b ? keyOf(fam, s.b, p.take) : null;
  const m = kb ? smooth((t - s.t0) / Math.max(1e-6, s.t1 - s.t0)) : 0;
  let kick = 0;
  let ktw = 0;
  for (const kk of p.kicks) {
    const d = t - kk.t;
    if (d < 0) continue;
    const v = d < kk.rise ? d / kk.rise : Math.max(0, 1 - (d - kk.rise) / kk.fall);
    const e = d < kk.rise ? v : v * v;
    kick = Math.max(kick, kk.amp * e);
    ktw = Math.max(ktw, (kk.tw ?? 0) * e);
  }
  const o = out ?? ({} as PoseNow);
  o.a = ka;
  o.b = kb;
  o.mix = m;
  o.tw = lerp(ka.tw, kb ? kb.tw : ka.tw, m) + ktw;
  o.lean = lerp(ka.lean, kb ? kb.lean : ka.lean, m);
  o.hd = lerp(ka.hd, kb ? kb.hd : ka.hd, m) + (s.hd ?? 0);
  o.hx = lerp(ka.hx, kb ? kb.hx : ka.hx, m) - kick * 0.2;
  const wb = kb ? kb.w : ka.w;
  o.w = { x: lerp(ka.w.x, wb.x, m), y: lerp(ka.w.y, wb.y, m), a: lerp(ka.w.a, wb.a, m) };
  o.kick = kick;
  o.item = s.item ?? null;
  o.noCan = (m < 0.5 ? ka : (kb ?? ka)).noCan === true;
  o.running = p.running === true;
  o.walkM = p.walking ? t * SPEED_MPS : null;
  o.walkDir = p.walkDir ?? 0;
  return o;
}
/** Every weapon × action that has a plan (for the player's menus and the numbers). */
export const W_ACTIONS: readonly ActionId[] = ["hold", "walk", "strafe", "fire", "reload", "swap"];
export { W0 };
