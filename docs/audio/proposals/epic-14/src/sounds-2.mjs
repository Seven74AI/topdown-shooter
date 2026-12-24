// What round 2's page shows (see `scene` in page-2.js). at: [x, y] metres from you; bed: the second of the fight at which it comes.
const RING = [-2.5, 1];
/** The done signal I recommend: it also ends the generator's 20 seconds. */
export const DONE = "OD-D";
const work = (code) => [{ buttons: [
  { key: code, work: code, done: DONE + "-generator", at: RING, text: "Play the 20 seconds", sub: "pause it with the button below" },
  { key: code + "/fight", work: code, done: DONE + "-generator", at: RING, bed: 2, fight: true, text: "In the fight", sub: "20 seconds, you stand in the ring" },
] }];
const PROPS = [["generator", "After the generator"], ["truck", "After the ammo truck"], ["radio", "After the radio"]];
const pair = (k) => [
  { key: k, ids: [k], text: "Play", sub: "alone, close to you" },
  { key: k + "/fight", ids: [k], at: RING, bed: 11.2, fight: true, text: "In the fight", sub: "you stand in the ring" },
];
const done = (code) => [
  ...(code === "OD-B" ? [] : [{ buttons: [{ key: code + "-signal", ids: [code + "-signal"], text: "Only the signal", sub: "without the prop" }] }]),
  ...PROPS.map(([id, name]) => ({ name, buttons: pair(`${code}-${id}`) })),
];

export const SLOTS = [
  { code: "OG", short: "Generator", title: "OG · Generator: working", hint: "e.g. the hum is too low",
    what: "The 20 seconds in the ring. The hum winds up from still. One coil starts right away, one at a third of the job, one at two thirds: a switch clunks and the coil runs up to speed. Step out and it sinks to a low idle; step back in and it carries on from the same place. I left out OG-B's electric crackle. The new ones end with signal OD-D, the old ones too.",
    options: [
      { code: "OG-D", name: "Hum in front", rec: true, how: "The climbing hum leads and the coils thicken it. You follow the job by how high the hum is.", rows: work("OG-D") },
      { code: "OG-E", name: "Coils in front", how: "The three coils lead: louder switches, and a step up each time one joins. The hum stays behind them.", rows: work("OG-E") },
      { code: "OG-A", name: "Three coils", old: true, how: "To compare.", rows: work("OG-A") },
      { code: "OG-B", name: "Spin up", old: true, how: "To compare.", rows: work("OG-B") },
    ] },
  { code: "OD", short: "Job done", title: "OD · Job done: the signal", hint: "e.g. C is close, but shorter",
    what: "Each prop keeps its own ending: the generator's switch, the truck's tailgate, the radio's beep. Then comes one signal, the same for all three. It replaces the two iron notes.",
    options: [
      { code: "OD-C", name: "Big breaker", how: "A heavy wall lever: two notches, a slam, then power humming up behind it. After the generator it is a second switch.", rows: done("OD-C") },
      { code: "OD-D", name: "Truck horn", rec: true, how: "An air horn, one short and one long. With OD-C it measures clearest of the five, and it is far from any gun sound. The risk: it is made from the car alarm's horn, about an octave lower, so check it does not make you think of the alarm.", rows: done("OD-D") },
      { code: "OD-E", name: "Ratchet and lock", how: "Four ratchet clicks, faster and higher, then a heavy latch locks. It builds up and closes: job shut. The risk: it could pass for someone reloading.", rows: done("OD-E") },
      { code: "OD-F", name: "Boxing-ring bell", how: "One hard strike on a small brass bell: end of the round. Much higher and shorter than the church bell, but still a bell.", rows: done("OD-F") },
      { code: "OD-G", name: "Drum and low horns", how: "A big drum hit, low horns swelling up out of it, and a second hit that closes them. The most like film music, and the closest to the boss's drums.", rows: done("OD-G") },
      { code: "OD-B", name: "Two iron notes", old: true, how: "The one you want replaced, to compare.", rows: done("OD-B") },
    ] },
];
