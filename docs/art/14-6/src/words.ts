/** The page's words: goals, each part's job, the lanes, key moments, layer reasons, faults, proposals. Times come from plan.ts. */
import { BITES, DIE_AT, LEN, NUM, PLACE_AT, STEP1, STEP2, TARGET, UP_AT, shotsOf, type ActionId, type LookId, type Part } from "./plan";

export interface Lane { part: string; job: string; bars: readonly (readonly [number, number, string, boolean?])[] }
type Bars = Lane["bars"];
const U = NUM.upgrade;
export const GOAL: Readonly<Record<ActionId, string>> = {
  idle: "It is awake and on guard, but nothing is wrong. A smart turret looks around; a basic one just waits.",
  target: "The smart turret has made a choice, and I can see which zombie it chose before the gun swings round.",
  fire: "It is a machine gun doing its job: steady and strong, and I always see where it points.",
  place: "It is down, it is solid, it works.",
  upgrade: "The same turret, my turret, has just got a pair of eyes (or an ear).",
  damage: "It needs repair. First: it is taking hits. Then: it will not last.",
  destroy: "It is gone, and there is a hole in our defence right here.",
};
export const TIMING: Readonly<Record<ActionId, string>> = {
  idle: `One slow look around takes ${NUM.part.sweepS} s, ${NUM.part.sweepDeg} degrees to each side of the gun.`,
  target: `Shown twice. At ${TARGET.chosen1} s a Screamer starts its warning while the gun reloads: part, then gun, then shot. At ${TARGET.back} s the choice and the shot come in the same instant: the shot leaves at once, the gun jumps to its line with the flash, and the camera or dish follows. No shot is ever late.`,
  fire: `Today's rate: one shot every ${1 / NUM.rateHz} s.`,
  place: `The drop (${NUM.place.dropS} s), the dust and the sound are today's. New: a short try of the gun, ${NUM.place.tryS} s. It can shoot from the first instant: a shot cuts the try short.`,
  upgrade: `${U.endS} s, in the break between waves. The better aim and the 10 m range count from the first instant.`,
  damage: `The two steps come where today's health bar changes colour: under ${NUM.hurt.light * 100} % (yellow) and under ${NUM.hurt.bad * 100} % (red). It keeps shooting at full speed. Repairing brings the whole pictures back.`,
  destroy: `It falls apart in ${NUM.destroy.fallS} s. The pieces fade over ${NUM.destroy.stayS} s, like a broken barricade today. You can walk there at once.`,
};
const shots = (a: ActionId, from: number, to: number, w: number, first = ""): Bars => shotsOf(a).filter((s) => s.t >= from && s.t < to).map((s, i) => [s.t, s.t + w, i ? "" : first, true] as const);
/** One lane per part of the machine. `part` -1: basic turret, lanes of the smart part left out; 2: camera and dish in one. */
export function lanes(a: ActionId, part: Part | 2): readonly Lane[] {
  const L = LEN[a];
  const N = part === 1 ? "TV dish" : part === 0 ? "Camera" : "Camera or dish";
  const T = TARGET;
  const S = NUM.part.turnS;
  const all: readonly (Lane | false)[] = a === "idle" ? [
    part !== -1 && { part: N, job: part === 1 ? "Turns a step, stops, listens. Turns again." : "Pans slowly from side to side, and slows down at each end.", bars: part === 1 ? Array.from({ length: 8 }, (_, i) => [i * 0.75, i * 0.75 + 0.225, "", true] as const) : [[0, 3, "to the right"], [3, 6, "to the left"]] },
    part !== -1 && { part: "Its light", job: "Half bright: watching.", bars: [[0, L, "45 %"]] },
    { part: "Gun", job: "Stays where it last shot. It never swings without a reason.", bars: [] },
    { part: "Foot", job: "Stands still.", bars: [] },
  ] : a === "target" ? [
    part !== -1 && { part: N, job: `Snaps to the chosen zombie in ${S} s: first, whenever there is time.`, bars: [[0, T.chosen1, "on the Walker"], [T.chosen1, T.chosen1 + S, "", true], [T.chosen1 + S, T.back, "on the Screamer"], [T.back, T.back + S, "", true], [T.back + S, L, "on the Walker"]] },
    part !== -1 && { part: "Its light", job: "Full while it has a target.", bars: [[0, L, "100 %"]] },
    { part: "Gun", job: part === -1 ? "Jumps to its line with the flash." : "Turns after the camera or dish. Without time for that, it jumps to its line with the flash.", bars: part === -1 ? [[T.shot1, T.shot1 + 0.04, "", true], [T.back, T.back + 0.04, "", true]] : [[T.chosen1 + S, T.shot1, "", true], [T.back, T.back + 0.04, "", true]] },
    { part: "Shots", job: "Exactly today's: every 0.2 s, never waiting for a part to turn.", bars: shots(a, 0, L, 0.05) },
    part !== -1 && { part: "Cable and bracket", job: "Go round with the gun.", bars: [[T.chosen1 + S, T.shot1, "", true], [T.back, T.back + 0.04, "", true]] },
    { part: "Foot", job: "Stands still.", bars: [] },
  ] : a === "fire" ? [
    { part: "Gun", job: `Slides ${Math.round(NUM.recoil.backM * 1000)} mm back in ${NUM.recoil.inS} s, forward again by ${NUM.recoil.outS} s: always home before the next shot.`, bars: shots(a, 0, L, NUM.recoil.outS) },
    { part: "Flash and its light", job: "Today's flash, at the muzzle.", bars: shots(a, 0, L, NUM.flashS) },
    { part: "Brass", job: "One case per shot, out on the right, away from the camera or dish. Lies there for 2 s.", bars: [[0.2, 0.2 + NUM.brass.flyS, "flies"], [0.2 + NUM.brass.flyS, L, "on the road"]] },
    part !== -1 && { part: N, job: "Stays on the target. It does not shake: it is not on the gun.", bars: [[0, 1.6, "holds"], [1.6, L, "relaxes"]] },
    part !== -1 && { part: "Its light", job: "Full while it shoots, so cyan points at the target.", bars: [[0, 1.6, "100 %"], [1.6, L, "45 %"]] },
    { part: "Shield, lid, foot", job: "Take the push without moving.", bars: [] },
  ] : a === "place" ? [
    { part: "Whole turret", job: `Falls the last ${NUM.place.dropM * 100} cm and lands.`, bars: [[PLACE_AT, PLACE_AT + NUM.place.dropS, "", true]] },
    { part: "Dust", job: "A puff all round, on the landing.", bars: [[PLACE_AT + NUM.place.dropS, PLACE_AT + NUM.place.dropS + 0.4, "dust"]] },
    { part: "Gun", job: `Tries its pivot: ${NUM.place.tryDeg} degrees one way, then the other.`, bars: [[PLACE_AT + 0.22, PLACE_AT + 0.22 + NUM.place.tryS, "tries"]] },
    part !== -1 && { part: `${N} and its light`, job: "Only when you move a smart turret: the light flickers on again.", bars: [[PLACE_AT + 0.22, PLACE_AT + 0.46, "", true], [PLACE_AT + 0.46, L, "45 %"]] },
  ] : a === "upgrade" ? [
    { part: "Blue band", job: "Today's upgrade signal, on every building.", bars: [[UP_AT, UP_AT + U.bandS, "band"]] },
    { part: "Bracket", job: "Slides out from the back left of the head.", bars: [[UP_AT, UP_AT + U.armS, "", true]] },
    { part: N, job: "Drops onto the bracket's pin.", bars: [[UP_AT + U.partFrom, UP_AT + U.partFrom + U.partS, "", true]] },
    { part: "Cable", job: "Plugged into the gun: now they talk.", bars: [[UP_AT + U.plugS, UP_AT + U.plugS + 0.05, "", true]] },
    { part: "Its light", job: "Two flickers, then full, then down to watching.", bars: [[UP_AT + U.lightS, UP_AT + U.lightS + 0.2, "", true], [UP_AT + U.lightS + 0.2, UP_AT + U.endS, "100 %"], [UP_AT + U.endS, L, "45 %"]] },
    { part: "First look", job: "Looks one way, the other way, then where the gun points.", bars: [[UP_AT + U.lightS + 0.1, UP_AT + U.lightS + 0.1 + U.lookS, "looks around"]] },
    { part: "Gun and foot", job: "Don't move, and keep their look: it is the same turret.", bars: [] },
  ] : a === "damage" ? [
    { part: "Whole turret", job: "Shakes a little away from each bite.", bars: BITES.map((b) => [b[0], b[0] + NUM.hurt.joltS, "", true] as const) },
    { part: "Foot, lid or shield", job: "Raked, then broken: boards bitten off, the shield torn.", bars: [[0, STEP1, "whole"], [STEP1, STEP2, "light damage"], [STEP2, L, "bad damage"]] },
    { part: "Gun", job: "Stays straight and bright: it still shoots at full speed.", bars: [[0, 4.8, "keeps shooting"]] },
    part !== -1 && { part: N, job: part === 1 ? "Scratched, then its edge folds and its arm bends." : part === 0 ? "Scratched, then its hood tears and it hangs askew." : "Scratched, then bent and askew.", bars: [[0, STEP1, "whole"], [STEP1, STEP2, "scratched"], [STEP2, L, "bent"]] },
    part !== -1 && { part: "Its light", job: "Flickers at each step; dim at the second, but never out.", bars: [[0, STEP1, "100 %"], [STEP1, STEP1 + NUM.hurt.flickS, "", true], [STEP1 + NUM.hurt.flickS, STEP2, "100 %"], [STEP2, STEP2 + NUM.hurt.flickS, "", true], [STEP2 + NUM.hurt.flickS, L, "45 %"]] },
    { part: "Chips", job: "Wood and steel fly off, only at the two steps.", bars: [[STEP1, STEP1 + NUM.hurt.chipsS, "chips", true], [STEP2, STEP2 + NUM.hurt.chipsS, "chips", true]] },
    { part: "Health bar", job: "Above the turret, clear of the gun.", bars: [[BITES[0]![0], STEP1, "green"], [STEP1, STEP2, "yellow"], [STEP2, L, "red"]] },
  ] : [
    part !== -1 && { part: "Its light", job: "Out at once.", bars: [[0, DIE_AT, "dim"], [DIE_AT, DIE_AT + 0.05, "", true]] },
    { part: "Gun and its cover", job: "Tips off its pivot to one side.", bars: [[DIE_AT, DIE_AT + NUM.destroy.fallS, "", true], [DIE_AT + NUM.destroy.fallS, L, "lies there, fades"]] },
    part !== -1 && { part: N, job: "Thrown off its pin, outwards.", bars: [[DIE_AT, DIE_AT + NUM.destroy.fallS, "", true], [DIE_AT + NUM.destroy.fallS, L, "lies there, fades"]] },
    { part: "Foot", job: "Breaks in two halves.", bars: [[DIE_AT, DIE_AT + NUM.destroy.fallS, "", true], [DIE_AT + NUM.destroy.fallS, L, "lies there, fades"]] },
    { part: "Chips and dust", job: "Fly out all round. No fire, no blast: it hurts nobody.", bars: [[DIE_AT, DIE_AT + NUM.destroy.chipsS, "fly", true]] },
    { part: "Solid", job: "Off at once, so nobody gets stuck.", bars: [[0, DIE_AT, "solid"]] },
  ];
  return all.filter((x): x is Lane => !!x);
}
export const MOMENTS: Readonly<Record<ActionId, readonly (readonly [number, string])[]>> = {
  idle: [[0, "one end"], [1.5, "half way"], [3, "the other end"]],
  target: [[0.6, "shooting at the Walker"], [0.7, "the part is there first"], [0.81, "then gun and shot together"], [2.21, "no time: gun and shot at once, the part follows"]],
  fire: [[0.19, "just before"], [0.215, "flash, gun back"], [0.36, "home, brass in the air"], [1.3, "a small trail of brass"]],
  place: [[0.34, "falling"], [0.46, "down, dust"], [0.66, "tries one way"], [0.94, "and the other"]],
  upgrade: [[0.5, "band and bracket"], [0.67, "the part drops"], [0.85, "plugged in"], [1.1, "light on, first look"]],
  damage: [[1.0, "a bite"], [1.55, "light damage"], [3.0, "yellow bar"], [3.55, "bad damage"], [4.7, "dim light, still shooting"]],
  destroy: [[0.55, "light out, it breaks"], [0.65, "falling apart"], [1.2, "a wreck, nothing in the way"], [3.6, "fading"]],
};

/* ------------------------------------------------------------------ needs a yes */
export const AGREED: readonly string[] = ["drum lid and patrol car, camera and TV dish", "the part off the centre", "a turret keeps its basic look when upgraded", "$350 to upgrade, 10 m instead of 8 m", "3 damage, 5 shots a second, 300 health", "Screamers in their warning first, then Spitters, then whoever attacks a player or the turret, then the nearest"];
export const PROPOSALS: readonly { title: string; list: readonly (readonly [string, string, string])[] }[] = [
  { title: "Where it sits, which one you get", list: [
    ["P1", "Place of the camera or dish", "on a bracket at the back left of the part that turns, so it goes round with the gun and can never be in front of it"],
    ["P2", "Its size", "smaller, to stay inside the turret's 1 m square: camera 35 cm long (was 42), dish 37 cm wide (was 60)"],
    ["P3", "At random", "decided from the turret's own number, half and half. Everyone sees the same, and it never changes when you move, repair or upgrade it"],
    ["P4", "While you choose a spot", "today's coloured square stays, without a picture, because the look is only decided once the turret is down"],
  ] },
  { title: "Watching and choosing", list: [
    ["W1", "Idle", `the camera pans ${NUM.part.sweepDeg} degrees to each side in ${NUM.part.sweepS} s; the dish goes the same way in small steps, with stops. The gun and the basic turret stay still`],
    ["W2", "Zombies that are still too far", `the part already follows the one it would choose from ${NUM.part.followM} m, 2 m before the gun can shoot`],
    ["W3", "The part turns first", `in ${NUM.part.turnS} s, using the time the gun reloads (up to 0.2 s). If there is no such time, the shot goes first`],
    ["W4", "The gun turns before its shot too", "when there is time, on smart turrets. Without time, and on basic turrets, it jumps to its line with the flash. Today it is still turning when the first bullet leaves, so the flash shows beside the barrel. Only what you see changes"],
    ["W5", "Light", `cyan, ${NUM.light.watch * 100} % when watching, 100 % with a target, ${NUM.light.bad * 100} % when badly damaged. It flickers only when it is switched on and at each step of damage`],
  ] },
  { title: "Shooting", list: [
    ["F1", "Kick", `the gun slides ${Math.round(NUM.recoil.backM * 1000)} mm back at each shot, both kinds of turret`],
    ["F2", "Brass", `one case per shot, on the right, gone after ${NUM.brass.stayS} s, ${NUM.brass.max} at most per turret (half on weak phones). New: turrets drop no brass today`],
  ] },
  { title: "Placing and upgrading", list: [
    ["B1", "Placing", `after today's drop, the gun tries its pivot for ${NUM.place.tryS} s`],
    ["B2", "Upgrading", `${U.endS} s: bracket, part, cable, light, a first look around. A damaged turret comes out whole, as every upgrade does today`],
  ] },
  { title: "Damage and end", list: [
    ["D1", "Two steps of damage", `under ${NUM.hurt.light * 100} % and under ${NUM.hurt.bad * 100} % health, where the bar turns yellow and red. They replace today's cracks`],
    ["D2", "Destroyed", `foot in two halves, gun and part beside it, fading over ${NUM.destroy.stayS} s. No fire and no blast`],
  ] },
  { title: "Health bar and icons", list: [
    ["H1", "Health bar", "above the turret instead of across its middle, just out of the barrel's reach. It can lie over the edge of a building placed right behind the turret. As today, only when damaged"],
    ["I1", "Build bar icon", "a new one: wooden foot, steel lid, one barrel. One icon for both looks"],
    ["I2", "Upgrade button", "the dish with the button's own amber arrows, only on turrets. The same icon stands for both parts"],
    ["I3", "Smart turret icon", "the build bar icon with a dish, for the places that name it"],
  ] },
];

/* ------------------------------------------------------------------ layers */
const SMART: Readonly<Record<string, readonly [string, string]>> = {
  bracket: ["Bracket", "Bolted on the part that turns; it carries the camera or dish."],
  cable: ["Cable", "Lies over the bracket, comes out of the hollow pin."],
  pin: ["Pin and fork", "Stands on the bracket's end."],
  camera: ["Camera", "Held in the fork, above the pin."],
  hood: ["Sun hood", "Over the camera, past its glass."],
  dish: ["Dish", "Held by the fork, above the pin."],
  feed: ["Arm and lamp", "Stand out in front of the dish, so above it."],
};
export const LAYERS: Readonly<Record<LookId, Readonly<Record<string, readonly [string, string]>>>> = {
  0: {
    stringers: ["Pallet's cross pieces", "On the road; only seen through the gaps."],
    boards: ["Pallet boards", "Nailed on the cross pieces."],
    plate: ["Steel plate", "Lies on the boards."],
    bolts: ["Bolts", "Go through the plate, so their heads are on top."],
    turntable: ["Turntable", "Stands on the plate."],
    barrel: ["Barrel", "Comes out from under the lid."],
    lid: ["Drum lid", "Covers the gun: rain and claws."],
    cheeks: ["Cheeks", "Welded on the lid's rim, each side of the barrel."],
    ...SMART,
    cable: ["Cable", "Lies over bracket and lid, and goes in behind the left cheek."],
  },
  1: {
    "plank under": ["Lower plank", "Lies on the road."],
    "plank over": ["Upper plank", "Crosses the lower one."],
    tyre: ["Tyre", "Lies on the planks."],
    concrete: ["Concrete and rim", "Poured inside the tyre."],
    "wiper motor": ["Wiper motor", "Bolted on the tyre."],
    "fan belt": ["Fan belt", "From the motor to the post, over the concrete."],
    cradle: ["Post and cradle", "Stand in the concrete, carry the gun."],
    shield: ["Shield", "Stands on the cradle, with a notch for the rifle."],
    ...SMART,
    drums: ["Two magazines", "Hang on the sides of the rifle, lower than it."],
    rifle: ["Rifle", "Lies in the shield's notch: above shield, bracket and cable."],
    seat: ["Rifle's top cover", "Screwed on the rifle."],
  },
};
export const FAULTS: readonly { code: string; text: string }[] = [
  { code: "Camera and dish", text: "They stood on the gun's axis and hid up to two thirds of it. Now they hide less than 1 % at any angle." },
  { code: "Cable", text: "It ran from the camera's tail to the middle, so it would have wound round the gun. Now it comes out of the hollow pin and goes round with the gun." },
  { code: "Dish", text: "Its battery behind the bow would have hit the gun when the dish turned. It is gone: power comes through the cable." },
  { code: "Gun", text: "On a new target today's gun is still turning when its first bullet leaves: with these long barrels the flash would show beside the gun. Now every shot leaves along the barrel." },
  { code: "Damage", text: "There was only one damaged picture of the camera and dish. Now there are two, in step with the turret under them." },
  { code: "Health bar", text: "Across the middle it hid up to two thirds of the gun. On the lower edge it would still hide a third when the gun points down. Above the barrel's reach it hides none." },
  { code: "Camera's light", text: "Its soft edge turned hard when the camera looked up or down. Now it is the same at every angle." },
  { code: "Dust", text: "It showed as separate round dots on top of the turret. Now it is one cloud that comes out from under it." },
  { code: "Brass", text: "The cases landed in a neat line. Now they scatter." },
  { code: "Smart icon", text: "The dish was cut off at the top of the box. Now it fits." },
  { code: "Dim light", text: "On a badly damaged turret the lamp looked like a grey dot. It is a little brighter and still cyan." },
];
