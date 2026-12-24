/** The page's words: goals, each part's job, the lanes, key moments, layer reasons, faults, proposals. */
import { NUM, SHOTS, type ActionId, type TypeId } from "./plan";

export interface Lane {
  part: string;
  job: string;
  /** from, to (s), label, accent. */
  bars: readonly (readonly [number, number, string, boolean?])[];
}
export interface ActionText {
  goal: string;
  timing: string;
  lanes: readonly Lane[];
  moments: readonly (readonly [number, string])[];
}
const S = NUM.screamer;
const R = NUM.riot;
const W = S.warnS;
const sh = R.shove;
const fl = 0.2;

export const TEXT: Readonly<Record<TypeId, Partial<Record<ActionId, ActionText>>>> = {
  screamer: {
    walk: {
      goal: "A thin one walking a little faster than the rest: spot it and shoot it first.",
      timing: `${S.speed} m/s, one full left-right loop every ${S.loopS} s. Shown: two loops.`,
      lanes: [
        { part: "Arms", job: "Hang forward and swing in turn. They carry the walk.", bars: [[0, 0.75, "right forward"], [0.75, 1.5, "left forward"], [1.5, 2.25, "right forward"], [2.25, 3, "left forward"]] },
        { part: "Head", job: "Rocks a little with each step.", bars: [[0, 3, "small sway"]] },
        { part: "Hair and gown, or megaphone", job: "Follow the step a moment late, so they feel loose.", bars: [[0.18, 3, "0.18 s behind the step"]] },
        { part: "Chest", job: "Stays still. It is saved for the scream.", bars: [] },
      ],
      moments: [[0.375, "right arm forward"], [1.125, "left arm forward"]],
    },
    strike: {
      goal: "It clawed me: a small, quick hit, same as a Walker.",
      timing: `The hit lands at once; ${S.strike.damage} damage, at most once every ${S.strike.everyS} s.`,
      lanes: [
        { part: "Arms", job: "Both hands shoot forward, fingers open (the steward swings the megaphone in).", bars: [[0, 0.06, "", true], [0.06, 0.16, "out"], [0.16, 0.42, "back"]] },
        { part: "Head", job: "Lunges with the hands.", bars: [[0, 0.16, "lunge", true], [0.16, 0.42, "back"]] },
        { part: "Body", job: "Moves 5 cm forward, then back.", bars: [[0, 0.16, "", true], [0.16, 0.42, "back"]] },
        { part: "Hair, gown", job: "Nothing of their own: too short to read.", bars: [] },
      ],
      moments: [[0.1, "the hit: hands and head forward together"]],
    },
    scream: {
      goal: "Kill it NOW. The warning only builds, for 1.5 s; then everything lets go at once and the horde runs.",
      timing: `Warning ${W} s (agreed), scream ${S.screamS} s, back to walking ${S.settleS} s. Zombies within ${S.screamRangeM} m run at ${S.hasteSpeed} m/s for ${S.hasteS} s (agreed).`,
      lanes: [
        { part: "Feet", job: "Stop dead. That is the first sign.", bars: [[0, 2.7, "standing"]] },
        { part: "Head", job: "Snaps back and shows a pale face. No other zombie shows its face.", bars: [[0, 0.5, "goes back"], [0.5, W, "face up, held"], [W, 2.3, "mouth widest", true], [2.3, 2.7, "down"]] },
        { part: "Arms", job: "Thrown out and back, then swept forward on the scream. The steward lifts the megaphone and points at you.", bars: [[0, 0.5, "open"], [0.5, W, "held wide"], [W, 2.3, "swept forward", true], [2.3, 2.7, "down"]] },
        { part: "Chest", job: "Fills with air (5 % bigger), then empties in one go.", bars: [[0.1, W, "breath in"], [W, 1.62, "", true], [1.62, 2.3, "empty"]] },
        { part: "Shaking", job: "Starts at 0.5 s and grows. It never pulses.", bars: [[0.5, W, "grows to 1 cm"], [W, 2.3, "dies away"]] },
        { part: "Red ring (game effect)", job: "Closes in on it: when it is tight, time is up.", bars: [[0, W, "closing, brighter"]] },
        { part: "Red wave (game effect)", job: `Runs out to ${S.screamRangeM} m: every zombie it passes starts to run.`, bars: [[W, W + S.waveS, "wave", true]] },
        { part: "Sound", job: "A rising breath in, then the scream (picked later).", bars: [[0, W, "breath in"], [W, 2.3, "scream", true]] },
      ],
      moments: [[0.25, "stopped, head half back, first breath"], [0.8, "face up, arms wide, ring closing"], [1.45, "last chance: chest full, ring tight"], [1.62, "the scream: chest empties, arms sweep forward; the wave is already past the edge"], [2.2, "empty; the horde already runs"]],
    },
    cancel: {
      goal: "We stopped it: the warning dies with the zombie.",
      timing: "Shown: killed 1.0 s into the warning.",
      lanes: [
        { part: "Red ring (game effect)", job: "Gone in 0.1 s. No wave, no scream.", bars: [[0, 1, "closing"], [1, 1.1, "", true]] },
        { part: "Head", job: "Drops from face-up to crown at once: no face, no danger.", bars: [[0, 1, "face up"], [1, 1.2, "drops", true]] },
        { part: "Body", job: "Folds as in its normal death.", bars: [[1, 1.35, "folds"], [1.35, 1.8, "lies"], [1.8, 2.2, "fades"]] },
        { part: "Sound", job: "The breath in is cut off.", bars: [[0, 1, "breath in"], [1, 1.1, "", true]] },
      ],
      moments: [[0.95, "still warning"], [1.12, "shot: ring gone, body sags"], [1.45, "folded"]],
    },
    death: {
      goal: "Nothing was left in it: it folds up like empty clothes.",
      timing: `Down in 0.35 s, still by ${S.deathS} s, fades from 0.8 to 1.2 s like every zombie.`,
      lanes: [
        { part: "Knees and back", job: "Give way; the body folds over its knees.", bars: [[0, 0.2, "sags"], [0.2, 0.35, "folds", true], [0.35, 0.8, "lies"]] },
        { part: "Head", job: "Hangs under the shoulders, face down.", bars: [[0, 0.35, "drops"], [0.35, 0.8, "lies"]] },
        { part: "Hair and gown, or cap and megaphone", job: "Land last: the hair spills and the gown settles; the cap rolls off, the megaphone stays taped to the hand.", bars: [[0.2, 0.4, "settle", true]] },
        { part: "Whole body", job: `Pushed back ${S.backM * 100} cm by the shot, onto its blood.`, bars: [[0, 0.25, "pushed", true]] },
        { part: "Fade", job: "Darkens, then fades; the blood stays.", bars: [[0.3, 0.8, "darkens"], [0.8, 1.2, "fades"]] },
      ],
      moments: [[0.17, "the legs give"], [0.5, "folded; the loose things land"], [0.95, "fading"]],
    },
  },
  riot: {
    walk: {
      goal: "A wall is coming: slow, heavy, and the shield never moves off you.",
      timing: `${R.speed} m/s, one full loop every ${R.loopS} s. Shown: two loops.`,
      lanes: [
        { part: "Shield and left hand", job: "Locked. Not one pixel moves during the walk.", bars: [[0, 3.4, "locked in front"]] },
        { part: "Shoulders, back and torn side", job: "Roll 3 degrees left and right behind the still shield: that is the weight.", bars: [[0, 0.85, "roll right"], [0.85, 1.7, "roll left"], [1.7, 2.55, "roll right"], [2.55, 3.4, "roll left"]] },
        { part: "Right arm (and baton)", job: "Swings against the shoulders, loose.", bars: [[0, 0.85, "back"], [0.85, 1.7, "forward"], [1.7, 2.55, "back"], [2.55, 3.4, "forward"]] },
        { part: "Helmet", job: "Trails the shoulders a little.", bars: [[0.2, 3.4, "0.2 s behind"]] },
      ],
      moments: [[0.425, "shoulders right, arm back"], [1.275, "shoulders left, arm forward"]],
    },
    shove: {
      goal: "He pulls the shield in: step away, or get pushed.",
      timing: `Pull back ${sh.windupS} s, hit at ${sh.hitS} s; ${sh.damage} damage and a ${sh.pushM} m push, at most every ${sh.everyS} s.`,
      lanes: [
        { part: "Shield", job: "Comes in to the chest (the tell), then slams out 15 cm.", bars: [[0, 0.35, "pulled in"], [0.35, 0.41, "", true], [0.41, 0.55, "out"], [0.55, 0.9, "back"]] },
        { part: "Torso and helmet", job: "Coil back behind it, then follow it out.", bars: [[0, 0.35, "coil"], [0.35, 0.55, "drive", true], [0.55, 0.9, "back"]] },
        { part: "Right arm", job: "Goes back for balance, then forward.", bars: [[0, 0.35, "back"], [0.35, 0.55, "forward"], [0.55, 0.9, "back"]] },
        { part: "Whole body", job: "Steps 8 cm into the hit.", bars: [[0.35, 0.55, "step", true], [0.55, 0.9, "back"]] },
        { part: "Sound", job: "A grunt on the pull, a thud on the hit (picked later).", bars: [[0, 0.2, "grunt"], [0.41, 0.6, "thud", true]] },
      ],
      moments: [[0.3, "the tell: shield in, body coiled"], [0.45, "the hit: everything forward"]],
    },
    block: {
      goal: "Shooting the shield does nothing: go around him or change weapon.",
      timing: `Shown: three bullets, at ${SHOTS.join(", ")} s. He keeps walking.`,
      lanes: [
        { part: "Shield", job: "Takes it: jolts back 2 cm on each bullet.", bars: SHOTS.map((t) => [t, t + 0.12, "", true] as const) },
        { part: "Sparks (game effect)", job: "Short white sparks at the shield. No blood, no white flash: he is not hurt.", bars: SHOTS.map((t) => [t, t + 0.12, "", true] as const) },
        { part: "Helmet and shoulders", job: "Duck behind the shield and stay there until the bullets stop for 0.3 s.", bars: [[0.3, 1.1, "ducked"], [1.1, 1.35, "up"]] },
        { part: "Feet", job: "Never stop.", bars: [[0, 1.7, "walking"]] },
        { part: "Sound", job: "A hard clack per bullet, unlike a hit on flesh (picked later).", bars: SHOTS.map((t) => [t, t + 0.12, "", true] as const) },
      ],
      moments: [[0.15, "walking"], [0.33, "bullet: jolt, sparks"], [0.7, "ducked behind the shield"]],
    },
    flinch: {
      goal: "That one hurt him: this is the side to shoot.",
      timing: "Shown: one shot from his right. Fire, explosions, melee and shots from the sides or back all do this.",
      lanes: [
        { part: "White flash (game effect)", job: "Today's hit flash, as on every zombie. It never shows on a block.", bars: [[fl, fl + 0.08, "", true]] },
        { part: "Torso and helmet", job: "Twist 15 degrees with the hit, then straighten.", bars: [[fl, fl + 0.16, "twist", true], [fl + 0.16, fl + 0.42, "back"]] },
        { part: "Right arm", job: "Flies out, fingers open.", bars: [[fl, fl + 0.16, "out", true], [fl + 0.16, fl + 0.42, "back"]] },
        { part: "Shield", job: "Tilts 5 degrees but stays in front. It still blocks: no free opening.", bars: [[fl, fl + 0.42, "tilts"]] },
      ],
      moments: [[0.23, "the white flash"], [0.33, "twisted, arm out, shield still in front"]],
    },
    death: {
      goal: "He holds the line to the end: down on his knees, then flat on top of his own shield.",
      timing: `Knees ${R.kneesS} s, shield hits the ground ${R.clangS} s, chest down ${R.deathS} s; fades from 0.8 to 1.2 s like every zombie.`,
      lanes: [
        { part: "Legs", job: "Fold first; the boots show behind him.", bars: [[0, 0.3, "knees", true], [0.3, 0.77, "stretch out"]] },
        { part: "Shield", job: "Stands up, tips away from him and lands face down, so we see its inside.", bars: [[0, 0.3, "stands"], [0.3, 0.5, "tips"], [0.5, 0.6, "", true], [0.6, 0.8, "flat"]] },
        { part: "Left hand", job: "Never lets go: it ends on the shield's grip.", bars: [[0, 0.8, "holds"]] },
        { part: "Torso and helmet", job: "Follow the shield down and land on it.", bars: [[0.3, 0.65, "tips"], [0.65, 0.77, "lands", true]] },
        { part: "Right arm (and baton)", job: "Drops open to the side.", bars: [[0.3, 0.77, "opens"]] },
        { part: "Dust (game effect)", job: "One puff when the chest lands, as for the Brute.", bars: [[0.62, 1.1, "dust"]] },
        { part: "Fade", job: "Darkens, then fades; the blood stays.", bars: [[0.3, 0.8, "darkens"], [0.8, 1.2, "fades"]] },
      ],
      moments: [[0.28, "on his knees, shield upright"], [0.42, "the shield tips away"], [0.56, "it lands, he follows"], [0.79, "lying on it"]],
    },
  },
};

/** What needs a yes. */
export const PROPOSALS: Readonly<Record<TypeId, readonly (readonly [string, string, string])[]>> = {
  screamer: [
    ["S1", "Walk speed", `${S.speed} m/s (a Walker does 1.2, a Runner 4)`],
    ["S2", "When it stops to scream", `a player within ${S.stopRangeM} m`],
    ["S3", "How often", `not again for ${S.againS} s after a scream`],
    ["S4", "Length of the scream itself", `${S.screamS} s, then ${S.settleS} s to walk again`],
    ["S5", "Claw hit", `${S.strike.damage} damage, at most every ${S.strike.everyS} s`],
  ],
  riot: [
    ["R1", "Walk speed", `${R.speed.toFixed(1)} m/s, as the Brute`],
    ["R2", "Shield shove", `${sh.windupS} s pull back, ${sh.damage} damage, ${sh.pushM} m push, at most every ${sh.everyS} s`],
    ["R3", "What the shield covers", `${R.frontDeg} degrees in front (60 each side)`],
    ["R4", "How fast he turns", `${R.turnDegPerS} degrees a second, so you can run around him`],
    ["R5", "Hit where it hurts", "a short twist, for the eye only: he does not stop and the shield stays up"],
  ],
};
export const AGREED: Readonly<Record<TypeId, readonly string[]>> = {
  screamer: ["40 HP", `${W} s warning`, `zombies within ${S.screamRangeM} m run at ${S.hasteSpeed} m/s for ${S.hasteS} s`, "killing it in the warning cancels the scream"],
  riot: ["150 HP", "the shield stops bullets from the front", "fire, explosions, melee and shots from the sides or back hurt it"],
};

/** Element → label, why it lies where it lies. */
export const LAYERS: Readonly<Record<string, Readonly<Record<string, readonly [string, string]>>>> = {
  "SC-A": {
    gown: ["Gown skirt", "Hangs lowest, behind and under the body."],
    armL: ["Left arm", "Comes out from under the shoulder, so the gown's shoulder covers its top."],
    armR: ["Right arm", "Same as the left."],
    chest: ["Chest and shoulders", "Higher than the arms and the skirt."],
    hair: ["Long hair", "Lies on the back, over the gown."],
    head: ["Crown of the head", "The highest point of a standing body; the hair grows from it."],
    fringe: ["Strands over the face", "Hang in front of the forehead, off the crown."],
    face: ["Face", "Head snapped back: the face is now the highest thing, over the hair."],
  },
  "SC-C": {
    armL: ["Left arm", "Comes out from under the shoulder of the jacket."],
    armR: ["Right arm", "Same; it carries the megaphone."],
    jacket: ["Jacket", "Shoulders are higher than the arms."],
    staff: ["STAFF print", "Printed on the jacket. Reads right way up from behind him."],
    strap: ["Megaphone strap", "Worn over the jacket."],
    head: ["Head", "Above the shoulders."],
    cap: ["Cap", "Sits on the head."],
    face: ["Face", "Head snapped back: the face is on top, the cap is behind it."],
    peak: ["Cap peak", "Stands up off the forehead, so it crosses the top of the face."],
    megaphone: ["Megaphone", "Held by a grip underneath, so it hides the hand; raised, it covers the mouth."],
    tape: ["Tape", "Wrapped around the megaphone and the hand: over both."],
  },
  RZ: {
    legs: ["Legs and boots", "Only seen once he is on his knees or lying; under the jacket."],
    baton: ["Baton", "Under the hand that grips it, trailing outside the arm."],
    armR: ["Right arm", "Comes out from under the shoulder."],
    handR: ["Right hand", "Out of the sleeve; closed over the baton (RZ-A)."],
    armL: ["Left arm", "Comes out from under the shoulder, bent behind the shield."],
    handL: ["Left hand", "Holds the grip on the inside of the shield, so the shield covers it."],
    torso: ["Jacket", "Shoulders and back are higher than the arms."],
    back: ["Back plate / reflective bands", "Worn on the jacket."],
    tear: ["Torn side", "A hole through the plate and jacket: grey flesh shows, the wound is on the flesh."],
    pads: ["Shoulder pads", "Strapped on last, over the jacket and the tops of the arms."],
    helmet: ["Helmet", "The highest point of his body."],
    visor: ["Visor", "Pushed up on the front of the helmet."],
    shield: ["Shield", "Stands in front and leans back over the hand and forearm that hold it."],
  },
};
/** Poses where the order changes, and why. */
export const ORDER_NOTES: Readonly<Record<string, readonly (readonly [readonly string[], string])[]>> = {
  "SC-A": [[["warn", "scream", "inhale"], "Head back: the face goes over the hair, and the strands no longer hang in front."], [["heap"], "Folded forward: the head hangs lower than the back, so the back covers it. The hair spills on the ground under both."]],
  "SC-C": [[["warn", "scream", "inhale"], "Head back: the cap goes behind the face; only its peak crosses the forehead."], [["heap"], "The megaphone lies on the ground, so now the hand is on top of it, and the tape over the hand. The head hangs under the shoulders."]],
  "RZ-A": [[["tip", "fall", "down"], "The shield is flat on the ground: now it is under everything, and the left hand is on top of it."]],
  "RZ-C": [[["tip", "fall", "down"], "The door is flat on the ground: now it is under everything, and the left hand is on top of it."]],
};
export const POSE_NAMES: Readonly<Record<string, string>> = { w0: "walk", w2: "walk, right forward", w7: "walk, left forward", strike: "strike", inhale: "breath in", warn: "warning", scream: "scream", sag: "sagging", heap: "folded", pull: "pull back", shove: "shove", brace: "ducked", flinch: "hurt", kneel: "knees", tip: "tipping", fall: "shield lands", down: "down" };

/** Faults found by the checks, all fixed in `models.ts`. `codes`: which looks. */
export const FAULTS: readonly (readonly [string, string])[] = [
  ["SC-C", "The steward's cap disappeared when his head went back. Now it sits behind the face, its peak crossing the forehead."],
  ["SC-C", "The megaphone grew by a fifth between walking and screaming, and its tape was only there in the scream. One size, always taped."],
  ["SC-C", "The strap was so dark that it cut his back in two. It is now a webbing colour."],
  ["RZ-A", "The police baton was completely hidden under his own arm. It now trails outside the arm."],
  ["RZ-A, RZ-C", "Two round red holes on the back read as wounds in armour and cloth. Now one tear, with flesh showing through and the wound on the flesh; the other is a faint stain."],
  ["RZ-A", "Bullet cracks overlapped into a scribble. Now two separate marks."],
  ["RZ-C", "Rust scrapes and helmet dirt had hard edges and looked like stuck-on lumps. Now soft patches."],
  ["All four", "Elbows had sharp square corners. Now round."],
  ["All four", "Cloth had thin parallel lines that looked like scratches; so did the hair and the gown's folds. Now soft folds and a few big locks."],
  ["SC-A, SC-C", "The teeth were five separate specks, smaller than a pixel in the game. Now one worn row."],
  ["SC-A", "The chest had an outline all round and looked like a ball on top of the gown. Now it runs into the skirt."],
  ["All four", "Played in real time, arms, megaphone and shield showed twice while one pose faded into the next. The fades are now 0.05 s, and the riot zombie's fall has one more picture."],
  ["RZ-A, RZ-C", "New in the plan: two walk pictures of the door carrier came out identical, and the kneeling hand stuck out through the shield. Both fixed."],
];
