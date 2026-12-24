// What the page shows: every slot, its options in plain words, and each button's sound (see `scene` in page.js).
// at: [x, y] metres from you (x to the right); bed: the second of the fight loop at which the sound comes.
const L = [-8.5, -3], R = [8.5, -3];
const one = (key, ids, at, bed, more = {}) => [
  { key, ids, text: "Play", sub: "alone, close to you", ...more },
  { key: key + "/fight", ids, at, bed, fight: true, text: "In the fight", sub: more.fsub || "", ...more },
];
const f = (b, sub) => ((b[1].sub = sub), b);

const breath = (code) => [
  { name: "The breath", buttons: [
    { key: code, ids: [code], text: "Play", sub: "1.5 seconds" },
    { key: code + "/cut", ids: [code], cut: 0.8, text: "Killed at 0.8 s", sub: "it stops dead" },
    { key: code + "/fight", ids: [code], fight: true, at: L, bed: 19.2, text: "In the fight", sub: "9 m to your left" },
    { key: code + "/right", ids: [code], fight: true, at: R, bed: 19.2, text: "In the fight", sub: "9 m to your right" },
    { key: code + "/scream", ids: [code, "SS-A-mourner"], gap: 1.5, text: "Breath, then scream", sub: "with scream SS-A" },
    { key: code + "/scream/fight", ids: [code, "SS-A-mourner"], gap: 1.5, fight: true, at: L, bed: 19.2, text: "Both, in the fight", sub: "9 m to your left" },
  ] },
];
const looks = (code, list, make) => list.map(([id, name]) => ({ name, buttons: make(`${code}-${id}`) }));
const SCR = [["mourner", "The mourner, raw voice"], ["steward", "The steward, megaphone"]], RIOT = [["police", "Police shield"], ["door", "Car door"]];
const PROPS = [["generator", "Generator"], ["truck", "Ammo truck"], ["radio", "Radio"]];
const scream = (k) => f(one(k, [k], L, 20.7), "9 m to your left");
const block = (k) => [
  { key: k, ids: [k], burst: 2.4, hz: 10, text: "10 a second", sub: "the fastest it gets" },
  { key: k + "/slow", ids: [k], burst: 2.4, hz: 2.5, text: "Slow shots", sub: "to hear each hit" },
  { key: k + "/fight", ids: [k], fight: true, at: [2, -6], bed: 8.3, burst: 1, hz: 1, text: "In the fight", sub: "you shoot the shield, 6 m away" },
];
const shove = (k) => f(one(k, [k], [1.6, -0.6], 9.2), "right next to you");
const work = (code, T, done) => [{ buttons: [
  { key: code, work: code, done, at: [-2.5, 1], text: `Play the ${T} seconds`, sub: "pause it with the button below" },
  { key: code + "/fight", work: code, done, at: [-2.5, 1], bed: 2, fight: true, text: "In the fight", sub: `${T} seconds, you stand in the ring` },
] }];
const done = (k) => f(one(k, [k], [-2.5, 1], 11.2), "you stand in the ring");
const plain = (code, bed, sub, at) => [{ buttons: f(one(code, [code], at, bed), sub) }];

export const SLOTS = [
  { code: "SB", short: "Breath", title: "SB · Screamer: the breath in", what: "The warning before the scream. It grows for exactly 1.5 seconds and stops at once if you kill it. In fog it is the only warning, so it has to cut through gunfire and tell you left or right.",
    options: [
      { code: "SB-A", name: "Dragged breath", how: "A person sucking in air through a closing throat. The most human of the three.", rows: breath("SB-A") },
      { code: "SB-B", name: "The scream, backwards", rec: true, how: "The scream itself played in reverse, rising in pitch. The other two are mostly air; this one is a voice, and it runs straight into the scream. All three measure about equally clear over the guns.", rows: breath("SB-B") },
      { code: "SB-C", name: "Six gasps", how: "Six gasps in, each shorter and higher than the last. The rhythm tells you how much time is left.", rows: breath("SB-C") },
    ] },
  { code: "SS", short: "Scream", title: "SS · Screamer: the scream", what: "0.8 seconds, then a tail that dies between the buildings. One code covers both looks: the mourner has a raw voice, the steward shouts through the megaphone.",
    options: [
      { code: "SS-A", name: "One long shriek", rec: true, how: "Mourner: one high, held scream with a low growl under it. Steward: a man's yell through a megaphone, with the whistle of its feedback after.", rows: looks("SS-A", SCR, scream) },
      { code: "SS-B", name: "Torn", how: "Mourner: two voices grinding against each other, lower and rougher. Steward: the megaphone's own siren button, with the yell behind it.", rows: looks("SS-B", SCR, scream) },
      { code: "SS-C", name: "Falling wail", how: "Mourner: three wails falling in pitch, like crying at a funeral. Steward: a woman's scream through the megaphone, with a sharp squeal on top.", rows: looks("SS-C", SCR, scream) },
    ] },
  { code: "RB", short: "Shield hit", title: "RB · Riot zombie: bullet stopped", what: "Each bullet the shield stops, up to 10 a second. Four different takes per shield, never the same twice in a row, and it gets a little quieter while you keep firing so it does not tire the ear. I kept it no louder than the guns around it: if you lose it in the fight, say so and I turn it up.",
    options: [
      { code: "RB-A", name: "Dry clack", rec: true, how: "Short and hard, gone in a tenth of a second. Police shield: a plastic crack. Car door: a lower, hollow steel knock.", rows: looks("RB-A", RIOT, block) },
      { code: "RB-B", name: "Clack and ricochet", how: "The same clack, and on some hits the bullet whines off. More film-like, but busier at 10 a second.", rows: looks("RB-B", RIOT, block) },
      { code: "RB-C", name: "Dull knock", how: "A low, dull knock with no sharp edge. The easiest on the ear, but the least like metal or plastic.", rows: looks("RB-C", RIOT, block) },
    ] },
  { code: "RS", short: "Shove", title: "RS · Riot zombie: the shove", what: "A grunt as he pulls back, then the shield hits 0.41 seconds later.",
    options: [
      { code: "RS-A", name: "The man in the helmet", rec: true, how: "A short grunt, dull as if behind a visor, then one clean slam. The grunt stays apart from the zombie groans.", rows: looks("RS-A", RIOT, shove) },
      { code: "RS-B", name: "The zombie", how: "A growl that rises, then a heavier, longer crash with more bass and rattle.", rows: looks("RS-B", RIOT, shove) },
    ] },
  { code: "OG", short: "Generator", title: "OG · Generator: working", what: "The 20 seconds in the ring. The sound rises as the job goes on. When everyone steps out it sinks to a low idle, and picks up where it was when you step back in.",
    options: [
      { code: "OG-A", name: "Three coils", rec: true, how: "A transformer hum. A heavy switch clunks and a higher hum joins in for each of the three coils that light up in your model.", rows: work("OG-A", 20, "OD-B-generator") },
      { code: "OG-B", name: "Spin up", how: "One hum climbing steadily, like a machine getting up to speed, with more and more electric crackle.", rows: work("OG-B", 20, "OD-B-generator") },
    ] },
  { code: "OT", short: "Truck", title: "OT · Ammo truck: working", what: "The 30 seconds in the ring. Same rule: it rises with the job, and stops when everyone steps out.",
    options: [
      { code: "OT-A", name: "Unloading", rec: true, how: "The tarp is pulled back and crates knock down, faster and faster.", rows: work("OT-A", 30, "OD-B-truck") },
      { code: "OT-B", name: "Straps", how: "A ratchet strap cranked tighter: the clicks climb in pitch and speed, with a pull on the tarp now and then.", rows: work("OT-B", 30, "OD-B-truck") },
    ] },
  { code: "OR", short: "Radio", title: "OR · Radio: working", what: "The 20 seconds in the ring. Same rule: it rises with the job, and falls back to a faint hiss when everyone steps out.",
    options: [
      { code: "OR-A", name: "A signal comes through", rec: true, how: "Loud static that clears while a Morse signal comes up out of it. The Morse really says DROP.", rows: work("OR-A", 20, "OD-B-radio") },
      { code: "OR-B", name: "Tuning", how: "A whistle sweeps up and down through static. Each turn of the dial is smaller, until it locks on one note.", rows: work("OR-B", 20, "OD-B-radio") },
    ] },
  { code: "OD", short: "Job done", title: "OD · Job done", what: "The moment the ring closes. One code covers all three props.",
    options: [
      { code: "OD-A", name: "Only the thing itself", how: "Generator: the big switch and the lights coming on, which the guns can cover. Truck: the tailgate slams and the ammo rattles. Radio: the end beep and a burst of static.", rows: looks("OD-A", PROPS, done) },
      { code: "OD-B", name: "The thing, then two iron notes", rec: true, how: "The same three sounds, then the same two rising notes on an iron bar, in the key of your music. You learn once that those two notes mean done.", rows: looks("OD-B", PROPS, done) },
    ] },
  { code: "BK", short: "Bounty", title: "BK · Bounty killed: the money", what: "The marked Brute dies and everyone gets $150.",
    options: [
      { code: "BK-A", name: "Cash register", rec: true, how: "The drawer, a bright ring, coins dropping in. Nothing else in the game sounds like it.", rows: plain("BK-A", 11.9, "") },
      { code: "BK-B", name: "Bag of coins", how: "A heavy bag hits the ground and coins spill. Fits the street better, but says money less directly than a till.", rows: plain("BK-B", 11.9, "") },
      { code: "BK-C", name: "Counted notes", how: "Banknotes flicked fast, then a money clip snaps shut. The driest one.", rows: plain("BK-C", 11.9, "") },
    ] },
  { code: "TW", short: "Wave twist", title: "TW · Wave twist announced", what: "Tells everyone the next wave follows a different rule. In the game it comes in the calm before the wave; the fight button is the worst case.",
    options: [
      { code: "TW-A", name: "Church bell", rec: true, how: "Two slow tolls with a low drum. Nothing else in the game uses a bell.", rows: plain("TW-A", 12.2, "") },
      { code: "TW-B", name: "City siren", how: "An old air-raid siren winds up and dies, 3 seconds. Strong, but the Panic street sound already has sirens in it.", rows: plain("TW-B", 12.2, "") },
      { code: "TW-C", name: "Loudspeaker", how: "A crackle, three falling notes from a bad street loudspeaker, one low hit.", rows: plain("TW-C", 12.2, "") },
    ] },
  { code: "ST", short: "Turret", title: "ST · Smart turret: target chosen", what: "Very short and quiet on purpose: you notice it standing next to the turret, not across the street. A loud moment can cover any of the three.",
    options: [
      { code: "ST-A", name: "Motor tick", rec: true, how: "A tiny motor turn that ends in a click. It says the head moved.", rows: plain("ST-A", 14.9, "turret 3 m away", [2.6, -1.5]) },
      { code: "ST-B", name: "Two beeps", how: "Two tiny rising beeps. Clearest, and the most like a gadget.", rows: plain("ST-B", 14.9, "turret 3 m away", [2.6, -1.5]) },
      { code: "ST-C", name: "One click", how: "A single relay click. Almost nothing: a loud fight covers it.", rows: plain("ST-C", 14.9, "turret 3 m away", [2.6, -1.5]) },
    ] },
];
