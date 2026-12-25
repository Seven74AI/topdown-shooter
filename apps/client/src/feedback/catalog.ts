/**
 * Story 10.13: the assets feedback page's catalog. The asset gallery (`src/gallery/collect.ts`) draws every texture the
 * game makes, cut into its frames (≈ 2,000 frames: walk loops, sheen and vein layers, death poses…). A friend judges a
 * MODEL, not a frame, so these rules fold the frames into items ("Walker A", "Behemoth: slam", "Wood barricade") and
 * put each item in a section. Every frame lands in exactly one item: a texture no rule knows becomes an item of its own
 * in "Other art", so nothing the game draws is ever left off the page (`catalog.test.ts`, and the browser check counts
 * the frames).
 *
 * Item ids are `<section>/<slug>` (lower case: `feedbackAssetIdSchema`) and are the database keys of the answers:
 * keep them stable (a renamed id starts with no answers).
 */

/** One frame of the gallery (its id is `<texture>/<frame>`). */
export interface GalleryFrame {
  readonly id: string;
  readonly group: string;
  readonly name: string;
  readonly w: number;
  readonly h: number;
}

export type SectionKey = "survivors" | "zombies" | "behemoth" | "weapons" | "buildings" | "streets" | "events" | "effects" | "ui" | "menus" | "sounds" | "music" | "other";

export const SECTIONS: readonly { readonly key: SectionKey; readonly title: string }[] = [
  { key: "survivors", title: "Survivors" },
  { key: "zombies", title: "Zombies" },
  { key: "behemoth", title: "The Behemoth" },
  { key: "weapons", title: "Weapons and gear" },
  { key: "buildings", title: "Buildings" },
  { key: "streets", title: "Streets and props" },
  { key: "events", title: "Events" },
  { key: "effects", title: "Effects" },
  { key: "ui", title: "UI" },
  { key: "menus", title: "Menus" }, // B9 = c: screenshots of the menu screens (menus.ts)
  { key: "sounds", title: "Sounds" },
  { key: "music", title: "Music and ambience" },
  { key: "other", title: "Other art" },
];

/** A picture item: its frames (gallery ids, all of them) and the few shown on the card. */
export interface ArtItem {
  readonly id: string;
  readonly section: SectionKey;
  readonly title: string;
  readonly frames: readonly string[];
  readonly preview: readonly string[];
}

/** Frames shown on a card (the card says how many the item has; every frame is on the gallery page, B8). */
export const PREVIEW_FRAMES = 4;

interface Place {
  section: SectionKey;
  slug: string;
  title: string;
}

const ZOMBIES = "walker|runner|crawler|brute|spitter|bloater|screamer|riot|sleeper|looter|stalker|firefighter|lineman|grabber|chained_dog|chained";
const ZOMBIE_NAMES: Readonly<Record<string, string>> = { walker: "Walker", runner: "Runner", crawler: "Crawler", brute: "Brute", spitter: "Spitter", bloater: "Bloater", screamer: "Screamer", riot: "Riot zombie", sleeper: "Sleeper", looter: "Looter", stalker: "Stalker", firefighter: "Firefighter", lineman: "Lineman", grabber: "Grabber", chained: "Chained", chained_dog: "Chained: the dog" };
/** The gallery's HUD names → the shop's names (one gear item each). */
const GEAR_ALIASES: Readonly<Record<string, string>> = {
  armor1: "body_armor_1",
  armor2: "body_armor_2",
  flashlight: "tactical_flashlight",
  revivekit: "revive_kit",
  shoes: "running_shoes",
  grenade: "grenades",
  molotov: "molotovs",
  handgrenade: "grenades",
};
/** Clearer names for effects whose frame names are short. */
const FX_TITLES: Readonly<Record<string, string>> = {
  acid_puddle: "Acid puddle",
  bilesplat: "Bile splat",
  clothscrap: "Cloth scraps",
  explosionbloater: "Bloater explosion",
  eyes: "Zombie eyes",
  floodpool: "Floodlight pool",
  gascloud: "Gas cloud",
  lampdark: "Dark lamp",
  spit_glob: "Spitter glob",
  vignette: "Screen vignette",
  gunfire_mz: "Gunfire: muzzle flashes",
  gunfire_sg: "Gunfire: shotgun bloom",
  gunfire_hit: "Gunfire: hit blood",
  gunfire_kill: "Gunfire: kill blood",
  gunfire_round: "Gunfire: bullets in flight",
  gunfire_saw: "Gunfire: chainsaw cut",
  gunfire_sawdust: "Gunfire: sawdust",
  gunfire_sweep: "Gunfire: melee sweeps",
  gunfire_splinter: "Gunfire: splinters",
  gunfire_trail: "Gunfire: blood trails",
  gunfire_outline: "Gunfire: repair and upgrade outlines",
  gunfire_wreck: "Gunfire: wrecked halves",
  gunfire_trap: "Gunfire: trap jaw",
  gunfire_sold: "Gunfire: sold print",
  matter_skid: "Matter: skid marks",
  matter_glob: "Matter: Spitter glob",
  matter_gas: "Matter: gas cloud",
  matter_bile: "Matter: bile",
  fire_bottle: "Fire: molotov bottle",
  fire_mz: "Fire: muzzle",
  molotov_flame: "Molotov: flames",
};
const BOSS_POSES = "walk|slamhit|slam|charge|rush|stun|throw|roar|dead";

/** `fire_axe` → `Fire axe`. */
export function humanize(s: string): string {
  const t = s.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** A frame name without its frame / layer / variant suffixes: `fx_blastflame_c` → `fx_blastflame`, `acid_7` → `acid`. */
export function stem(name: string): string {
  let s = name;
  for (let i = 0; i < 6; i++) {
    const t = s.replace(/_(sheen|vein|glow|crisp|soft|over|under|top)\d*$/, "").replace(/_\d+[a-z]?$/, "").replace(/_[a-z]$/, "").replace(/(?<=[a-z])\d+$/, "");
    if (t === s || t.length === 0) break;
    s = t;
  }
  return s;
}

const slugOf = (s: string): string => s.toLowerCase().replace(/[^a-z0-9_.-]+/g, "_").replace(/^_+|_+$/g, "") || "x";

/** Where one frame belongs, or null (its texture becomes an "Other art" item). */
export function place(group: string, name: string): Place | null {
  let m: RegExpExecArray | null;
  // --- zombies: the relit sheets (walk loops + sheen / veins / skin), their deaths and gore, and the flat sources
  if ((m = new RegExp(`^chars_(${ZOMBIES})_([a-i])(_x)?$`).exec(group)) && !(m[3] && m[1] !== "bloater")) return zombie(m[1] as string, m[2] as string);
  if ((m = /^chars_bloaterveins_([a-e])$/.exec(group))) return zombie("bloater", m[1] as string);
  if ((m = new RegExp(`^chars_(${ZOMBIES})_([a-i])_[xg]$`).exec(group))) return { section: "zombies", slug: `${m[1]}_${m[2]}_deaths`, title: `${ZOMBIE_NAMES[m[1] as string]} ${(m[2] as string).toUpperCase()}: deaths and gore` };
  if (group === "atlas_characters" && (m = new RegExp(`^zombie_(${ZOMBIES})_(?:[a-z0-9]+_)?([a-i])$`).exec(name))) return zombie(m[1] as string, m[2] as string);
  if ((m = /^chars_sleeper_([a-e])_x(lie|rise)$/.exec(group))) return zombie("sleeper", m[1] as string);
  if ((m = /^chars_looter_([a-e])_x(flee|run|drop)$/.exec(group))) return zombie("looter", m[1] as string);
  if ((m = /^chars_firefighter_([a-e])_x(cold|air)$/.exec(group))) return zombie("firefighter", m[1] as string);
  if ((m = /^chars_grabber_([a-e])_x(open|hold)$/.exec(group))) return zombie("grabber", m[1] as string);
  if ((m = /^chars_stalker_([a-e])_xblow$/.exec(group))) return zombie("stalker", m[1] as string);
  if ((m = /^chars_(chained|chained_dog)_([a-i])_xrun$/.exec(group))) return zombie(m[1] as string, m[2] as string);
  if ((m = /^chars_lineman_([a-e])_x(feed|live)$/.exec(group))) return zombie("lineman", m[1] as string);
  if (group === "chars_bodies") return { section: "zombies", slug: "street_bodies", title: "Dead bodies in the streets" };
  if (group === "chars_fx") return { section: "effects", slug: "zombie_goo", title: "Bloater and Spitter goo" };
  // --- survivors
  if ((m = /^chars_survivorgun_(.+)_([a-z])$/.exec(group))) return gun(m[1] as string, m[2] as string);
  if (group === "atlas_characters" && (m = /^survivor(?:gun)?_(.+)_([a-z])$/.exec(name))) return m[1] === "body" ? { section: "survivors", slug: "body", title: "Survivor: body and poses" } : gun(m[1] as string, m[2] as string);
  if (/^survivorpose_.*_base_\d+$/.test(group)) return { section: "survivors", slug: "body", title: "Survivor: body and poses" };
  if ((m = /^survivorpose_.*?_([a-z_]+?)_\d+$/.exec(group))) return { section: "survivors", slug: `arms_${m[1]}`, title: `Survivor arms: ${humanize(m[1] as string).toLowerCase()}` };
  if (/^survivorpose_kit/.test(group)) return { section: "survivors", slug: "kit", title: "Survivor kit (pouches, tanks, shoes…)" };
  if ((m = /^survivorlayer_(.+?)(_[a-z])?$/.exec(group))) return { section: "survivors", slug: `layer_${slugOf(m[1] as string)}`, title: `Survivor: ${humanize(m[1] as string).toLowerCase()}` };
  if (group === "atlas_crew") return { section: "survivors", slug: "crew_chief", title: "Helicopter crew chief" };
  if (group === "event_atlas" && /^event_npc_/.test(name)) return { section: "survivors", slug: "rescue", title: "Survivors to rescue (events)" };
  // --- the Behemoth
  if ((group === "boss_atlas" || group === "boss_outline") && (m = /^boss_(bh\d+)_/.exec(name))) return { section: "behemoth", slug: `look_${m[1]}`, title: `Behemoth look ${(m[1] as string).toUpperCase()} (flat drawing)` };
  if (/^bossr_/.test(group) && (m = new RegExp(`^bossr_(${BOSS_POSES})`).exec(name))) return { section: "behemoth", slug: m[1] as string, title: `Behemoth: ${m[1] === "slamhit" ? "slam hit" : m[1] === "dead" ? "death" : m[1]}` };
  if (group === "boss_eyes") return { section: "behemoth", slug: "eyes", title: "Behemoth: eyes" };
  if (/^boss_tele_/.test(group)) return { section: "behemoth", slug: "warnings", title: "Behemoth: attack warnings" };
  if (group === "boss_hud") return { section: "ui", slug: "boss_hud", title: "Behemoth HUD (banner, plates, tag)" };
  if (group === "boss_fx" || group === "boss_decals" || group === "fx_boss") {
    const s = stem(name).replace(/^(fx_)?boss_/, "");
    if (/^plate/.test(s)) return { section: "ui", slug: "boss_hud", title: "Behemoth HUD (banner, plates, tag)" };
    if (/^(chunk|bit|billow)/.test(s)) return { section: "behemoth", slug: "fx_debris", title: "Behemoth effects: debris and dust" };
    if (/^(decal|mark|crack|crater|scorch)/.test(s)) return { section: "behemoth", slug: "fx_ground_marks", title: "Behemoth effects: cracks, craters and marks" };
    return { section: "behemoth", slug: "fx_other", title: "Behemoth effects: sparks, pools, rims and shadow" };
  }
  // --- weapons and gear
  if (group === "shop_weapon_icons" && (m = /^(.+)_level\d$/.exec(name))) return weapon(m[1] as string);
  if (group === "fx_shop" && (m = /^fx_shop_wpn_(.+)_(i|ii|iii|iv)$/.exec(name))) return weapon(m[1] as string);
  if (group === "fx_shop" && (m = /^fx_shop_item_(.+)_[a-z]$/.exec(name))) return gear(m[1] as string);
  if (group === "shop_gear_icons" || group === "shop_consumable_icons") return gear(name);
  if ((group === "hud_gear" || group === "hud_consumable") && (m = /^icon_(?:gear|consumable)_(.+)_[a-z]$/.exec(name))) return gear(m[1] as string);
  if (group === "atlas_throwfx" && (m = /^fx_(handgrenade|molotov)_[a-z]$/.exec(name))) return gear(m[1] as string);
  if (group === "shop_tier_plates" || (group === "atlas_fx" && /^fx_tiermark/.test(name))) return { section: "ui", slug: "tier_marks", title: "Weapon level plates and marks" };
  // --- buildings
  if ((m = /^atlas_buildings_(wood|metal|reinforced)$/.exec(group))) return { section: "buildings", slug: `wall_${m[1]}`, title: `${humanize(m[1] as string)} barricade` };
  if ((group === "atlas_buildings" || group === "atlas_buildings_glow") && (m = /^(?:building|prop)_([a-z]+?)(?:trap)?_/.exec(name))) {
    const k = m[1] === "bear" ? "beartrap" : m[1] === "spike" ? "spiketrap" : (m[1] as string);
    const titles: Readonly<Record<string, string>> = { beartrap: "Bear trap", spiketrap: "Spike trap", mine: "Mine", floodlight: "Floodlight", medstation: "Med station" };
    return { section: "buildings", slug: k, title: titles[k] ?? humanize(k) };
  }
  // Story 14.6: the turrets (`turretFrames.ts`), a look's or part's whole and damaged pictures together
  if ((m = /^turret_([abcd])[012s]$/.exec(group))) {
    const titles: Readonly<Record<string, string>> = { a: "Turret A: drum lid", b: "Turret B: patrol car", c: "Smart turret: camera", d: "Smart turret: TV dish" };
    return { section: "buildings", slug: `turret_${m[1]}`, title: titles[m[1] as string] as string };
  }
  if (group === "turret_plain" || group === "turret_fx") return { section: "buildings", slug: "turret_small", title: "Turret: brass, chips and first drawing" };
  if (group === "hud_build") return { section: "ui", slug: "build_icons", title: "Build menu icons" };
  // --- streets and props
  if (group === "atlas_downtown" && (m = /^(prop|vehicle)_([a-z]+)/.exec(name))) {
    const titles: Readonly<Record<string, string>> = { policedrum: "Police drum", policefront: "Police barrier (front)", policeside: "Police barrier (side)", pump: "Gas pump", carburnt: "Burnt car", block: "Concrete block" };
    return { section: "streets", slug: m[2] as string, title: titles[m[2] as string] ?? humanize(m[2] as string) };
  }
  if (group === "city_materials_src") return /^roof_/.test(name) ? { section: "streets", slug: slugOf(name), title: `Roof: ${humanize(name.replace(/^roof_(nw_|se_|sw_)?/, "")).toLowerCase()}` } : { section: "streets", slug: `ground_${slugOf(name)}`, title: `Ground: ${humanize(name).toLowerCase()}` };
  if (group === "roof_life" || group === "roof_fans_whole") return /^fan_/.test(name) ? { section: "streets", slug: "roof_fans", title: "Rooftops: turning fans" } : { section: "streets", slug: "roof_smoke", title: "Rooftops: chimney smoke and vent steam" }; // Story 9.24
  if (group === "atlas_heli") return { section: "streets", slug: "helicopter", title: "Rescue helicopter" };
  if (group === "atlas_lootbag" || group === "fx_glint") return { section: "streets", slug: "loot_bags", title: "Loot bags" };
  // --- events
  if (group === "event_atlas") {
    if (/^event_(crate|chute|flare|smoke|glow)/.test(name)) return { section: "events", slug: "supply_drop", title: "Supply drop (crate, chute, flare)" };
    if (/^event_(tank|vapour)/.test(name)) return { section: "events", slug: "gas_leak", title: "Gas leak (tank, vapour)" };
    if (/^event_dust/.test(name)) return { section: "events", slug: "stampede_dust", title: "Stampede dust" };
    return { section: "ui", slug: "event_markers", title: "Event markers (arrows, pins, rings)" };
  }
  // Story 14.5: the side objectives, one item per look (`objectiveFrames.ts`), the ring and lights they share in their own
  if ((m = /^objective_([a-z]+)$/.exec(group))) {
    const titles: Readonly<Record<string, string>> = { gne: "Side objective: Generator", ata: "Side objective: Ammo truck A", atb: "Side objective: Ammo truck B", rda: "Side objective: Radio A", rdb: "Side objective: Radio B", fx: "Side objective: ring, marker and lights" };
    const title = titles[m[1] as string];
    if (title) return { section: "events", slug: group, title };
  }
  // --- UI
  if (group === "atlas_ping") return { section: "ui", slug: "ping", title: "Ping markers" };
  if (group === "hud_h1_plates") {
    if (/^wpn_/.test(name)) return { section: "ui", slug: "hud_weapons", title: "HUD: weapon icons" };
    if (/^(btn|disc|ic)_/.test(name)) return { section: "ui", slug: "hud_buttons", title: "HUD: buttons and icons" };
    return { section: "ui", slug: "hud_plates", title: "HUD: plates and badges" };
  }
  // --- effects
  if (group === "atlas_blastfx") return { section: "effects", slug: "explosion", title: "Explosion (flame, smoke, flash, debris)" };
  if (group === "atlas_firefx") return { section: "effects", slug: "fire", title: "Fire (flames, smoke, embers, light)" };
  if (group === "atlas_throwfx") return { section: "effects", slug: "molotov_fire_ring", title: "Molotov fire ring" };
  if (group === "atlas_fx") {
    const s = stem(name.replace(/^fx_/, "")).replace(/_brute$/, "");
    return { section: "effects", slug: slugOf(s), title: FX_TITLES[s] ?? humanize(s) };
  }
  // the photoreal families (`fx_fire`, `fx_gunfire`, `fx_matter`…): one item per effect, its shadow / glow / light kept with it
  if ((m = /^fx_([a-z]+)$/.exec(group))) {
    const fam = m[1] as string;
    if (fam === "status") return { section: "effects", slug: "status", title: "Status marks (burning, healing, stunned…)" };
    const rest = name.replace(new RegExp(`^fx_${fam}_`), "");
    const base = (rest.split("_")[0] ?? rest).replace(/\d+$/, "");
    const cut = /^gas/.test(base) ? "gas" : base.replace(/(shadow|glow|light|bloom|line|fresh|soaked|inner|rim|wisp)$/, "");
    const head = cut.length >= 3 && cut !== "out" ? cut : base;
    const key = `${fam}_${head}`;
    return { section: "effects", slug: slugOf(key), title: FX_TITLES[key] ?? `${humanize(fam)}: ${humanize(head).toLowerCase()}` };
  }
  return null;
}

function zombie(kind: string, v: string): Place {
  return { section: "zombies", slug: `${kind}_${v}`, title: `${ZOMBIE_NAMES[kind]} ${v.toUpperCase()}` };
}
function gun(w: string, v: string): Place {
  return { section: "survivors", slug: `holding_${slugOf(w)}_${v}`, title: `Survivor holding ${w === "plain" ? "a pistol" : humanize(w).toLowerCase()}${v === "a" ? "" : ` (${v.toUpperCase()})`}` };
}
function weapon(w: string): Place {
  return { section: "weapons", slug: slugOf(w), title: humanize(w) };
}
function gear(g: string): Place {
  const k = GEAR_ALIASES[g] ?? g;
  return { section: "weapons", slug: slugOf(k), title: humanize(k) };
}

/** Prefer the plain frames on a card (not the sheen / vein / glow layers, a roof fan's loose layers, nor the emissive `_e` copies). */
const layer = (name: string): boolean => /_(sheen|vein|glow)\d*$|_e_|_e$|_vein|shadow|_x$|^zx_|^fan_(well|blades|top)_/.test(name);

/** Half a body (the Stalker's legs, drawn under its blow): never what a card shows. */
const half = (name: string): boolean => /^zx_stalker_[a-z]_legs\d+$/.test(name);

/** Folds the gallery's frames into items, in section order then title order. Every frame is in exactly one item. */
export function buildArtCatalog(frames: readonly GalleryFrame[]): ArtItem[] {
  const items = new Map<string, { section: SectionKey; title: string; frames: GalleryFrame[] }>();
  for (const f of frames) {
    const p = place(f.group, f.name) ?? { section: "other" as const, slug: slugOf(f.group), title: humanize(f.group) };
    const id = `${p.section}/${p.slug}`;
    const it = items.get(id);
    if (it) it.frames.push(f);
    else items.set(id, { section: p.section, title: p.title, frames: [f] });
  }
  const order = new Map(SECTIONS.map((s, i) => [s.key, i]));
  return [...items]
    .map(([id, it]) => {
      // the flat sources (`atlas_characters`, the unlit drawings the relit sheets are made from) only when nothing else
      const lit = it.frames.filter((f) => f.group !== "atlas_characters");
      const plain = (lit.length > 0 ? lit : it.frames).filter((f) => !layer(f.name));
      const whole = it.frames.filter((f) => !half(f.name));
      const pool = plain.length > 0 ? plain : whole.length > 0 ? whole : it.frames;
      // spread the preview over the item (the first, a middle one, the last…), not 4 neighbours of one loop
      const step = pool.length / Math.min(PREVIEW_FRAMES, pool.length);
      const preview = Array.from({ length: Math.min(PREVIEW_FRAMES, pool.length) }, (_, i) => (pool[Math.floor(i * step)] as GalleryFrame).id);
      return { id, section: it.section, title: it.title, frames: it.frames.map((f) => f.id), preview };
    })
    .sort((a, b) => (order.get(a.section) as number) - (order.get(b.section) as number) || a.title.localeCompare(b.title, "en", { numeric: true }));
}
