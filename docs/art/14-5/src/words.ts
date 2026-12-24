/** The page's words: goals, each part's job, the lanes (times come from plan.ts), key moments, layer reasons, faults, proposals. */
import { FINISH_AT, NUM, PAUSE, STAGE, lenOf, propOf, type ActionId, type Code, type PropId } from "./plan";

export interface Lane {
  part: string;
  job: string;
  /** from, to (s), label, accent. */
  bars: readonly (readonly [number, number, string, boolean?])[];
}
export const PNAME: Readonly<Record<PropId, string>> = { generator: "Generator", truck: "Ammo truck", radio: "Radio" };
export const IDEA: Readonly<Record<PropId, string>> = {
  generator: "The street's power sleeps under the street: open it up and wake it.",
  truck: "The ammo is in there, and nobody finished unloading it.",
  radio: "Somebody was calling for a drop and never got an answer.",
};
type Goals = Readonly<Record<ActionId, string>>;
export const GOAL: Readonly<Record<PropId, Goals>> = {
  generator: {
    wait: "Something half open in the road, one amber lamp blinking: you can do something here.",
    hold: "It is waking up while we stand here: open, switched on, then one, two, three coils.",
    pause: "It stopped because we left, and nothing is lost: come back.",
    finish: "The third coil is full and everything turns the white of the streetlights: power is on.",
    done: "Still lit, so we remember that wave 9 will have its streetlights.",
    leave: "We didn't need it. It goes quietly and costs nothing.",
  },
  truck: {
    wait: "A parked truck with ammo painted on it and its amber lamps blinking: something good is inside.",
    hold: "The ammo comes into view while we hold: the more we see, the closer we are.",
    pause: "The unloading stopped because we left, and nothing is lost: come back.",
    finish: "Lids off, brass everywhere, and my own weapon flashes: it just got better.",
    done: "Open and lit white: job done, nothing left to do here.",
    leave: "We didn't need it. It goes quietly and costs nothing.",
  },
  radio: {
    wait: "A radio nobody is using, one amber lamp blinking: call somebody.",
    hold: "It searches, it finds them, then it marks the place for the drop.",
    pause: "The call is on hold because we left, and nothing is lost: come back.",
    finish: "They heard us: the drop place lights up white.",
    done: "The next supply drop lands here. Be here next wave.",
    leave: "We didn't call. It goes quietly and costs nothing.",
  },
};
export const timing = (p: PropId, a: ActionId): string => ({
  wait: `Fades in over ${NUM.appearS} s when it appears, then blinks once every ${NUM.blinkS} s until somebody comes.`,
  hold: `${NUM.holdS[p]} s in all (agreed).`,
  pause: `Shown: everybody leaves at ${PAUSE.outS} s, somebody is back at ${PAUSE.backS} s. It can wait as long as the wave lasts.`,
  finish: `Shown: the last second of the hold, then ${NUM.finishS} s of finishing. The reward is given at ${FINISH_AT} s, not at the end of the show.`,
  done: "Nothing moves and nothing blinks.",
  leave: `From the end of the wave. ${NUM.fadeToS} s.`,
})[a];

const LAMP: Readonly<Record<Code, string>> = { "GN-E": "Beacon on the rail", "AT-A": "Two cab lamps", "AT-B": "Roof light", "RD-A": "Lamp on the dish", "RD-B": "Lamp in the case" };
const WORK: Readonly<Record<Code, string>> = { "GN-E": "Coils already lit", "AT-A": "Tail lamps", "AT-B": "Second roof light and rear light", "RD-A": "Radio's window and lantern", "RD-B": "Radio's window and corner lamps" };
const BODY: Readonly<Record<Code, readonly [string, string]>> = {
  "GN-E": ["Hatch, switch, coils", "one leaf open, dark inside"],
  "AT-A": ["Tarp and truck", "shut"],
  "AT-B": ["Doors and truck", "shut"],
  "RD-A": ["Dish, radio, cloth", "radio dark, cloth rolled up"],
  "RD-B": ["Aerial, radio, lamps", "aerial folded, radio dark"],
};
const HOLD: Readonly<Record<Code, readonly (readonly [string, string, readonly (readonly [readonly [number, number], string, boolean?])[]])[]>> = {
  "GN-E": [
    ["Hatch", "The second leaf swings up and over, and lies flat on the road.", [[STAGE["GN-E"].leaf, "swings open", true]]],
    ["Switch", "The three blades fall shut: from here the power runs.", [[STAGE["GN-E"].blades, "shuts", true]]],
    ["Coils", "The progress bar: each fills with amber in turn.", [[STAGE["GN-E"].coils[0], "coil 1"], [STAGE["GN-E"].coils[1], "coil 2"], [STAGE["GN-E"].coils[2], "coil 3"]]],
  ],
  "AT-A": [
    ["Tarp", "The progress bar: pulled from the tail to the cab at an even speed.", [[STAGE["AT-A"].back, "pulled forward"]]],
    ["Ammo mark", "Rides forward on the tarp, then disappears into the roll.", [[[0, 0.7], "rides along"], [[0.7, 0.95], "into the roll"]]],
    ["Crates", "Stay still. They come into view one row at a time.", [[[0.14, 0.4], "row 1"], [[0.4, 0.68], "row 2"], [[0.68, 0.96], "row 3"]]],
  ],
  "AT-B": [
    ["Back doors", "Swing open first, both together.", [[STAGE["AT-B"].doors, "open", true]]],
    ["Crates", "The progress bar: three come out, one after the other.", [[STAGE["AT-B"].out[0], "crate 1"], [STAGE["AT-B"].out[1], "crate 2"], [STAGE["AT-B"].out[2], "crate 3"]]],
    ["First two crates", "Slide up a little to make room for the third.", [[STAGE["AT-B"].shift, "", true]]],
    ["Ammo cans", "Come out last.", [[STAGE["AT-B"].cans, "cans"]]],
  ],
  "RD-A": [
    ["Dish", "Turns once round, looking for somebody, then stops: found.", [[STAGE["RD-A"].dish, "turns once"], [[0.6, 0.63], "", true]]],
    ["Radio's window", "An amber bar fills while the dish turns.", [[STAGE["RD-A"].dish, "fills"]]],
    ["White cloth", "Laid out for the plane: first across, then down, into a T.", [[STAGE["RD-A"].ready, "ready"], [STAGE["RD-A"].bar, "across"], [STAGE["RD-A"].stem, "down"]]],
    ["Stool", "Moves 8 cm to make room for the cloth.", [[STAGE["RD-A"].ready, ""]]],
  ],
  "RD-B": [
    ["Aerial", "Swings round to face the sky.", [[STAGE["RD-B"].swing, "swings", true]]],
    ["Its six arms", "Fold out one after the other.", Array.from({ length: 6 }, (_, i) => [[0.24 + i * 0.06, 0.3 + i * 0.06], String(i + 1)] as const)],
    ["Four lamps", "Go from the case to the corners, and light up amber.", Array.from({ length: 4 }, (_, i) => [[0.6 + i * 0.1, 0.7 + i * 0.1], `lamp ${i + 1}`] as const)],
  ],
};
const F = FINISH_AT;
const FINISH: Readonly<Record<Code, readonly Lane[]>> = {
  "GN-E": [{ part: "Coils", job: "All three turn from amber to white together, and light falls out of the pit.", bars: [[0, F, "coil 3 fills"], [F, F + NUM.whiteS, "", true], [F + NUM.whiteS, 3.5, "white"]] }],
  "AT-A": [
    { part: "Crate lids", job: "Come off from the tail to the cab: rows of brass.", bars: [[F + 0.06, F + 0.75, "lids off", true]] },
    { part: "Tarp", job: "The last strip goes into the roll.", bars: [[0, F, "last strip"]] },
  ],
  "AT-B": [
    { part: "Crate lids", job: "Come off all three crates; one lid is laid aside.", bars: [[F + 0.06, F + 0.75, "lids off", true]] },
    { part: "Ammo cans", job: "Set down.", bars: [[0, F, "cans out"]] },
  ],
  "RD-A": [{ part: "White cloth", job: "The T is complete and catches the white light.", bars: [[0, F, "last fold"], [F, 3.5, "lit"]] }],
  "RD-B": [{ part: "Four lamps", job: "The fourth lands; all turn white together and mark the place.", bars: [[0, F, "lamp 4"], [F, F + NUM.whiteS, "", true], [F + NUM.whiteS, 3.5, "white"]] }],
};
const blinks = (from: number, to: number): Lane["bars"] => {
  const o: (readonly [number, number, string, boolean?])[] = [];
  for (let t = from; t < to - 0.1; t += NUM.blinkS) o.push([t, Math.min(to, t + NUM.blinkOnS), "", true]);
  return o;
};
/** One lane per part. */
export function lanes(c: Code, a: ActionId): readonly Lane[] {
  const p = propOf(c);
  const L = lenOf(p, a);
  const H = NUM.holdS[p];
  const [body, idle] = BODY[c];
  if (a === "wait") return [
    { part: LAMP[c], job: "Blinks: you can use this.", bars: blinks(NUM.appearS, L) },
    { part: body, job: "Nothing moves, so the lamp is the only call.", bars: [[0, 1, "fades in"], [1, L, idle]] },
    { part: "Ring on the ground", job: "All dashes faint: stand in here.", bars: [[0.6, L, "faint"]] },
    { part: "Marker", job: "Says what it is and where, also from off screen.", bars: [[0.6, L, "pulses with the lamp"]] },
  ];
  if (a === "hold") return [
    ...HOLD[c].map(([part, job, b]): Lane => ({ part, job, bars: b.map(([r, l, k]) => [r[0] * H, r[1] * H, l, k] as const) })),
    { part: LAMP[c], job: "Stops blinking: it is working.", bars: [[0, H, "steady amber"]] },
    { part: "Ring on the ground", job: "One dash a second, clockwise from the top.", bars: [[0, H, "fills"]] },
    { part: "Marker", job: "Its arc fills with the ring.", bars: [[0, H, "fills"]] },
    { part: "Sound", job: "A low working sound that rises with the progress (picked later).", bars: [[0, H, "rises"]] },
  ];
  if (a === "pause") return [
    { part: LAMP[c], job: "Blinks again, as when waiting: you can use this.", bars: [[0, PAUSE.outS, "steady"], ...blinks(PAUSE.outS, PAUSE.backS), [PAUSE.backS, L, "steady"]] },
    { part: body, job: "Stop where they are. They never run back.", bars: [[0, PAUSE.outS, "working"], [PAUSE.outS, PAUSE.backS, "stopped"], [PAUSE.backS, L, "working"]] },
    { part: WORK[c], job: "Go down to 40 %, so it looks half asleep.", bars: [[0, PAUSE.outS, "full"], [PAUSE.outS, PAUSE.backS, "40 %"], [PAUSE.backS, L, "full"]] },
    { part: "Ring on the ground", job: "Filled dashes stay, a little dimmer; the next one blinks.", bars: [[0, PAUSE.outS, "fills"], [PAUSE.outS, PAUSE.backS, "waits"], [PAUSE.backS, L, "fills"]] },
    { part: "Marker", job: "The arc waits and blinks too.", bars: [[0, PAUSE.outS, "fills"], [PAUSE.outS, PAUSE.backS, "waits"], [PAUSE.backS, L, "fills"]] },
  ];
  if (a === "finish") return [
    ...FINISH[c],
    { part: "All lamps", job: "Amber out, warm white on, in the same moment as the ring's flash.", bars: [[0, F, "amber"], [F, F + NUM.whiteS, "", true], [F + NUM.whiteS, L, "white"]] },
    { part: "Ring on the ground", job: "One white flash all round, then it is gone.", bars: [[0, F, "last dash"], [F, F + NUM.flashS, "", true], [F + NUM.flashS, F + NUM.flashS + NUM.ringOutS, ""]] },
    { part: "Marker", job: "Turns white with the ring, stays a moment longer, goes.", bars: [[0, F, "last bit"], [F, F + 1.5, "white", true]] },
    ...(p === "truck" ? [{ part: "Every player's weapon", job: "Flashes warm white: this is where the free level went.", bars: [[F, F + 1, "flash", true]] as Lane["bars"] }] : []),
    { part: "Sound", job: p === "generator" ? "A heavy clunk, then a hum (picked later)." : p === "truck" ? "Lids and brass (picked later)." : "A voice through static, no words (picked later).", bars: [[F, F + 1, "", true]] },
  ];
  if (a === "done") return [
    { part: "Lamps", job: "Steady warm white, no amber left.", bars: [[0, L, "white"]] },
    { part: body, job: "Still.", bars: [] },
    { part: "Ring and marker", job: "Gone: nothing left to do.", bars: [] },
  ];
  return [
    { part: LAMP[c], job: "Goes out first: too late now.", bars: [[0, NUM.lampOutS, "", true]] },
    { part: "Ring and marker", job: "Go with the lamp.", bars: [[0, NUM.lampOutS, ""]] },
    { part: body, job: "Fade away as they are, also when half done.", bars: [[NUM.fadeFromS, NUM.fadeToS, "fades"]] },
    { part: "Solid", job: "Off when the fade starts, so nobody gets stuck.", bars: [[0, NUM.fadeFromS, "solid"]] },
  ];
}
const M = (H: number, l: readonly (readonly [number, string])[]): readonly (readonly [number, string])[] => l.map(([u, s]) => [u * H, s] as const);
const HOLD_M: Readonly<Record<Code, readonly (readonly [number, string])[]>> = {
  "GN-E": M(20, [[0.05, "the leaf stands up"], [0.17, "open; the switch falls shut"], [0.33, "coil 1 filling"], [0.7, "two coils: the picture you picked"], [0.9, "coil 3 filling"]]),
  "AT-A": M(30, [[0.06, "the roll starts at the tail"], [0.3, "first row out"], [0.52, "half open: the picture you picked"], [0.75, "the roll takes the mark"], [0.95, "all rows out, lids still on"]]),
  "AT-B": M(30, [[0.05, "doors swinging"], [0.22, "crate 1 on its way"], [0.68, "two crates: the picture you picked"], [0.82, "room made, crate 3 on its way"], [0.97, "the cans follow"]]),
  "RD-A": M(20, [[0.2, "dish turning, bar a third full"], [0.6, "found: the picture you picked"], [0.74, "the cloth opens across"], [0.92, "and down"]]),
  "RD-B": M(20, [[0.13, "half way round"], [0.41, "arms folding out"], [0.6, "all six out: the picture you picked"], [0.84, "two lamps lit, the third on its way"]]),
};
const FIN_M: Readonly<Record<Code, readonly (readonly [number, string])[]>> = {
  "GN-E": [[0.95, "the last bit of amber"], [1.2, "all white at once"]],
  "AT-A": [[1.05, "amber out, white on"], [1.45, "lids coming off"], [2.3, "open on brass"]],
  "AT-B": [[1.05, "amber out, white on"], [1.4, "lids coming off"], [2.3, "open on brass"]],
  "RD-A": [[0.9, "the last fold"], [1.2, "the T, lit white"]],
  "RD-B": [[0.95, "four amber lamps"], [1.2, "all white at once"]],
};
export const moments = (c: Code, a: ActionId): readonly (readonly [number, string])[] => a === "hold" ? HOLD_M[c] : a === "finish" ? FIN_M[c] : ({
  wait: [[0.5, "fading in"], [1.3, "lamp on"], [2.3, "lamp down"]],
  pause: [[1.8, "working"], [2.35, "left: lamp blinks, the rest dims"], [3.3, "lamp down, nothing moves"]],
  done: [[1, "white, still"]],
  leave: [[0.2, "lamp going out"], [1, "half gone"]],
} as const)[a];

/* ------------------------------------------------------------------ needs a yes */

export const AGREED: readonly string[] = ["Generator: hold 20 s, the streetlights stay on in wave 9", "Ammo truck: hold 30 s, every player gets one free weapon level", "Radio: hold 20 s, a supply drop lands next wave", "a ring of 4 m, one dash per second", "it pauses when everyone leaves and goes on when someone is back", "ignoring it costs nothing", "one of the two trucks, one of the two radios, at random per run"];
export const PROPOSALS: readonly { title: string; list: readonly (readonly [string, string, string])[] }[] = [
  { title: "Where it stands", list: [
    ["J1", "Place", "only on the 12 m avenues, its middle 4 m from the nearest wall, so the whole ring is open street. No car, pile or building in the ring, and 6 m free beside the prop, the room the game keeps on every avenue so the Behemoth can pass. Never in side streets or alleys (picture below). I tried 200 random cities: every one has a place, usually about six"],
    ["J2", "When it appears", "at the start of its wave, at least 12 m from the team, as the supply drop does; it fades in over 1 s"],
    ["J3", "Is it solid?", "yes, for survivors and zombies alike. Generator 4.1 × 1.6 m (you can walk on the open leaves). Army truck 6.8 × 2.5 m. Police truck 6.0 × 2.4 m. Table and dish 2.8 × 1.3 m. Case and aerial 2.7 × 1.4 m. You can walk over the white cloth and the corner lamps"],
    ["J4", "Bullets", "the trucks stop them, like a parked car; they fly over the pit and the radios"],
    ["J5", "Can it break?", "no. Nothing damages it, and zombies ignore it: they come for you"],
    ["J6", "Building", "you may build inside the ring, but not within 1 m of the prop"],
  ] },
  { title: "Holding it", list: [
    ["J7", "Who counts", "any survivor on their feet. One is enough, more is not faster, downed players don't count"],
    ["J8", "Pause", "progress never runs back, and waits as long as the wave lasts"],
    ["J9", "The wave ends in the middle of a hold", "if someone is in the ring, they may finish it during the break; if everyone steps out, it is over"],
    ["J10", "The wave ends and nobody is in the ring", `it leaves: lamp out in ${NUM.lampOutS} s, then the prop fades away, gone after ${NUM.fadeToS} s. No longer solid from ${NUM.fadeFromS} s`],
  ] },
  { title: "What it shows", list: [
    ["J11", "Lamp", `one blink every ${NUM.blinkS} s, slower than the car alarm, so nobody mixes them up`],
    ["J12", "Paused", "the lamp blinks again, the work lights go down to 40 %, the next dash blinks"],
    ["J13", "Finishing", `the reward comes at once; the show after it lasts ${NUM.finishS} s`],
    ["J14", "Marker", "a pin with the prop's own sign and the ring's progress around it. It slides along the screen's edge so it is always in view"],
  ] },
  { title: "Generator", list: [
    ["G1", "After it is done", "stays lit and solid until wave 9 ends, then leaves as in J10"],
  ] },
  { title: "Ammo truck", list: [
    ["T1", "Which weapon gets the level", "the one in your hand; if that is at its top level, your other one; if both are, nothing. Downed players get it too"],
    ["T2", "Police truck's crates", "the 1.4 m behind its back doors is solid too, from the moment they open. Anyone standing there is pushed out gently"],
    ["T3", "Which way it points", "always nose to the right, along the left-to-right avenue. Any other direction needs a second set of pictures, because the light must stay on the same side"],
    ["T4", "After it is done", "stays open and solid until the wave ends, then leaves as in J10"],
  ] },
  { title: "Radio", list: [
    ["R1", "Where the crate lands", "2.4 m below the radio's middle: on the foot of the white T, and just in front of the four lamps. A normal supply drop, at the start of the next wave"],
    ["R2", "RD-B's four lamps", "in the picture you picked they stand around the radio itself, so a crate in their middle would land on the aerial. I kept your picture. Say \"R2 move\" and the four lamps go around the landing place instead"],
    ["R3", "After it is done", "stays lit and solid until the next wave ends, then leaves as in J10"],
  ] },
];

/* ------------------------------------------------------------------ layers */

export const LAYERS: Readonly<Record<Code, Readonly<Record<string, readonly [string, string]>>>> = {
  "GN-E": {
    floor: ["Pit floor", "The lowest thing: everything stands in the pit."],
    tank: ["Transformer tank", "Stands on the pit's floor."],
    coils: ["Three coils", "Stand in the tank."],
    yoke: ["Iron bar and its lamps", "Clamped over the coils."],
    panel: ["Switch panel", "Beside the tank, on the pit's wall."],
    blades: ["Switch blades", "Hinged on the panel, so on top of it."],
    rim: ["Pit rim", "Road level: above everything in the pit; its shadow falls down into it."],
    leafUp: ["Upper leaf", "Hinged on the rim, flat on the road, already open."],
    leafLow: ["Lower leaf", "Hinged on the rim: shut it covers half the pit, open it lies on the road."],
    rails: ["End rails", "Stand on the road, 1 m high, so above the leaves."],
    beacon: ["Beacon", "Sits on the end of a rail."],
  },
  "AT-A": {
    wheels: ["Wheels", "Carry the truck; only their edges show."],
    chassis: ["Frame and bumpers", "Lie on the wheels."],
    bonnet: ["Bonnet and wings", "Bolted on the frame, over the front wheels."],
    bed: ["Bed floor", "Lies on the frame."],
    crates: ["Crates", "Stand on the bed floor."],
    cans: ["Ammo cans", "Stand on the bed floor."],
    lid: ["Loose lid", "Laid on top of a closed crate."],
    boards: ["Side boards", "Stand around the crates, higher than the floor."],
    hoops: ["Hoops", "Span the bed above the crates."],
    tarp: ["Tarp", "Lies over the hoops."],
    mark: ["Ammo mark", "Painted on the tarp, so it moves with it."],
    roll: ["Rolled tarp", "Lies on top of the cloth that is still flat."],
    cab: ["Cab roof and mirrors", "The highest hard part; the lamps sit on it."],
  },
  "AT-B": {
    wheels: ["Wheels", "Carry the truck; only their edges show."],
    crates: ["Crates on the ground", "Lie on the road, so under the tail step's edge."],
    lid: ["Loose lid", "Laid aside on the road."],
    cans: ["Ammo cans on the ground", "Stand on the road."],
    step: ["Tail step and bumper", "Bolted on the frame, 60 cm up."],
    carried: ["Crate or cans on their way", "Come out at floor height, over the tail step, but still under the roof."],
    hull: ["Body", "Roof height: hides what is still inside."],
    doors: ["Back doors", "Hinged on the body's edge; they swing out over the step."],
    roof: ["Roof plate and ammo mark", "Lies on the body."],
    bar: ["Hatch, rails, roof lights", "Bolted on the roof: the highest."],
  },
  "RD-A": {
    cloth: ["White T", "Cloth lying on the road: under everything."],
    cable: ["Cable", "On the ground, from the radio to the dish."],
    stool: ["Stool", "Stands on the road beside the table, lower than its top."],
    bundle: ["Cloth, rolled up", "Lies on the road in front of the table."],
    table: ["Table", "Hides its own legs."],
    map: ["Map", "Paper on the table."],
    set: ["Radio", "Stands on the table, beside the map."],
    lantern: ["Lantern and headset", "Stand on the table."],
    tripod: ["Dish stand", "On the road; the dish hides most of it."],
    dish: ["Dish", "On top of its stand."],
    feed: ["Receiver and its lamp", "Held in front of the dish, so above it."],
  },
  "RD-B": {
    ropes: ["Ropes and cable", "On the ground."],
    lamps: ["Corner lamps", "Stand on the road, clear of everything."],
    tray: ["Case", "Stands on the road."],
    set: ["Radio and battery", "Sit in the case."],
    lid: ["Case lid", "Hinged on the case, leaning back."],
    tripod: ["Aerial's stand and sandbag", "On the road; the sandbag lies on its foot."],
    carried: ["Lamp on its way", "Carried over the case and the stand, but under the aerial."],
    boom: ["Aerial's long bar", "2.6 m up: over everything, also over people."],
    arms: ["Aerial's six arms", "Clamped on the bar: 2.6 m up, also over people."],
  },
};
export const STATE_NAMES: Readonly<Record<string, string>> = { idle: "waiting", early: "just started", held: "as you picked it", late: "nearly there", done: "done" };

/** Faults found by the checks. */
export const FAULTS: readonly { code: string; text: string }[] = [
  { code: "AT-A", text: "The ammo mark jumped 1 m forward between your waiting and held pictures. Now it rides forward on the tarp, and passes exactly through both." },
  { code: "AT-B", text: "A crate coming out slid under the tail step, although it comes out above it. A crate on its way is now its own layer, over the step and under the roof." },
  { code: "AT-B", text: "The first two crates stood in the third one's place between your held and done pictures. Now they slide up when the third comes." },
  { code: "RD-B", text: "People would have walked on top of the aerial, which stands 2.6 m high. Its bar and arms are now drawn over them." },
  { code: "RD-A", text: "Between waiting and held only the lamps changed, so nothing on the prop showed progress. Now the dish turns once and the radio's window fills." },
  { code: "All five", text: "Lamps, tarp, doors and aerial had only end pictures. Every part now has its own lit pictures on the way, so the light stays on the upper left while things turn." },
  { code: "Ring", text: "A paused ring looked the same as a working one. Now its dashes dim and the next one blinks." },
  { code: "Marker", text: "The pin's tip showed through the dark band of its progress arc. It now hangs under the band." },
  { code: "AT-A, AT-B", text: "The bonnet and the body were cut by the edge of their own picture, by less than a pixel in the game. Their frames are bigger now." },
  { code: "AT-A", text: "New in the plan: the tarp's shadow ended in a hard step at the roll, and the mark was cut in half at the cab. Now the shadow gets shorter with the tarp and ends softly, and the mark goes into the roll." },
  { code: "AT-B", text: "New in the plan: while a crate was still inside the truck, nothing moved for a second and a half. It now starts right behind the door." },
];
