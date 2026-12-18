/**
 * TypeDataModels for every Actor and Item type.
 */
import * as C from "./config.mjs";

const f = foundry.data.fields;
const int = (initial = 0, opts = {}) => new f.NumberField({ required: true, integer: true, initial, ...opts });
const str = (initial = "", opts = {}) => new f.StringField({ required: true, blank: true, initial, ...opts });
const html = () => new f.HTMLField({ required: true, blank: true, initial: "" });
const bool = (initial = false) => new f.BooleanField({ required: true, initial });

/** Rating modifiers from token handicaps. */
function statusMods(actor) {
  const has = id => actor?.statuses?.has?.(id);
  const mods = Object.fromEntries(C.TRAITS.map(k => [k, 0]));
  if (has("quilled")) mods.agi -= 1;
  if (has("quilledMany")) mods.agi -= 2;
  return mods;
}
function mpMods(actor, hp, hpMax) {
  const has = id => actor?.statuses?.has?.(id);
  let m = 0;
  if (has("poisoned")) m -= hp <= Math.floor(hpMax / 2) ? 2 : 1;
  return m;
}

/* ================================================================== */
/*  Character                                                           */
/* ================================================================== */
export class CharacterData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      details: new f.SchemaField({
        species: str("rabbit", { choices: Object.keys(C.SPECIES) }),
        gender: str(""),
        player: str(""),
        age: int(1, { min: 0 }),
        warren: str(""),
        biography: html(),
        notes: html()
      }),
      profession: str("fighter", { choices: Object.keys(C.PROFESSIONS) }),
      traits: new f.SchemaField(Object.fromEntries(C.TRAITS.map(k => [k, new f.SchemaField({
        value: int(10, { min: 0, max: 30 }),
        level: int(0, { min: 0, max: 8 }),
        mod: int(0)
      })]))),
      hp: new f.SchemaField({ value: int(8), max: int(8, { min: 0 }), override: bool(false) }),
      ap: new f.SchemaField({ earned: int(0, { min: 0 }), unspent: int(0, { min: 0 }) }),
      languages: new f.SchemaField(Object.fromEntries(Object.keys(C.LANGUAGES).map(k => [k, bool(k === "rabbits")]))),
      pursuit: new f.SchemaField({
        known: new f.SchemaField(Object.fromEntries(Object.keys(C.PURSUIT_TACTICS).map(k => [k, bool(false)]))),
        used: int(0, { min: 0 })
      }),
      injuries: new f.ArrayField(new f.SchemaField({
        location: str("ear", { choices: Object.keys(C.INJURIES) }),
        permanent: bool(false),
        note: str("")
      })),
      combat: new f.SchemaField({
        attack: int(0, { min: 0, max: 6 }),
        defend: int(0, { min: 0, max: 6 }),
        tactic: str("claw"),
        defensive: str("none"),
        vulnerable: int(0, { min: 0 }),
        rolled: bool(false),
        special1: str(""),
        special2: str("")
      }),
      daily: new f.SchemaField({ luck: int(0, { min: 0 }), trance: int(0, { min: 0 }), tempt: int(0, { min: 0 }), spray: int(0, { min: 0 }), quills: int(0, { min: 0 }), cecotropes: int(0, { min: 0 }) })
    };
  }

  prepareDerivedData() {
    const sp = C.SPECIES[this.details.species] ?? C.SPECIES.rabbit;
    const prof = C.PROFESSIONS[this.profession];
    this.speciesLabel = sp.label;
    this.professionLabel = prof?.label ?? "";
    this.primary = prof?.primary ?? "str";
    const smod = statusMods(this.parent);
    const injuryCount = Object.fromEntries(C.TRAITS.map(k => [k, 0]));
    for (const inj of this.injuries) { const t = C.INJURIES[inj.location]?.trait; if (t) injuryCount[t]++; }
    for (const k of C.TRAITS) {
      const t = this.traits[k];
      const band = C.traitBand(t.value);
      t.bonus = band.bonus;
      t.max = band.max;
      t.injury = injuryCount[k];
      t.status = smod[k];
      t.rating = t.level + band.bonus + t.mod - injuryCount[k] + smod[k];
      t.nextCost = t.level + 1;
      t.overMax = t.level > band.max;
    }
    // MYS +1 for a Shaman with joeys is a manual trait modifier.
    const con = this.traits.con;
    const [base, per] = sp.hp;
    this.hpFormulaText = `${base} + ${con.bonus} + ${con.level} × (${per} + ${con.bonus})`;
    this.hpCalc = Math.max(0, base + con.bonus + con.level * (per + con.bonus));
    if (!this.hp.override) this.hp.max = this.hpCalc;
    const T = this.traits;
    this.mp = Math.max(1, T.spd.rating + 2 + mpMods(this.parent, this.hp.value, this.hp.max));
    this.roving = 2 + T.spd.bonus;
    this.running = this.roving + 2;
    this.jump = Math.max(0, T.str.rating + 1);
    this.fur = this.profession === "maverick" ? Math.max(0, T.agi.rating) : T.agi.bonus + 1;
    this.cheek = this.profession === "spy" ? 2 : 0;
    this.carryKg = Math.max(0, T.str.rating) * 0.5;
    this.tacticUses = Math.min(6, Math.max(0, T.spd.rating));
    this.tacticsLeft = Math.max(0, this.tacticUses - this.pursuit.used);
    this.basicTacticLimit = Math.max(0, T.int.rating, T.mys.rating);
    this.basicTacticKnown = Object.values(this.pursuit.known).filter(Boolean).length;
    const ownLang = sp.language;
    const perCha = this.profession === "storyteller" ? 2 : 1;
    this.languageLimit = Math.max(0, T.cha.rating) * perCha;
    this.languagesKnown = Object.entries(this.languages).filter(([k, v]) => v && k !== "rabbits" && k !== ownLang).length;
    this.ownLanguage = ownLang;
    this.initiative = T.spd.rating;
    this.primaryLevel = this.traits[this.primary].level;
    // daily limits
    this.dailyMax = {
      luck: this.profession === "seer" && T.mys.level >= 3 ? Math.max(0, T.mys.rating) : 0,
      trance: this.profession === "seer" ? Math.max(0, T.mys.rating) : 0,
      tempt: this.profession === "seer" && T.mys.level >= 6 ? 1 : 0,
      spray: this.profession === "burglar" && T.agi.level >= 3 ? 3 : 0,
      quills: this.profession === "guardian" && T.con.level >= 3 ? 3 : 0,
      cecotropes: con.bonus + 1
    };
    this.armor = this.profession === "trader" ? 3 : 0;
  }
}

/* ================================================================== */
/*  Creature: predators, neutrals, humans, beasts of folklore, NPCs     */
/* ================================================================== */
export class CreatureData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      group: str("Neutral", { choices: Object.keys(C.CREATURE_GROUPS) }),
      category: str(""),
      traits: new f.SchemaField(Object.fromEntries(C.TRAITS.map(k => [k, new f.SchemaField({ rating: int(1), mod: int(0) })]))),
      hp: new f.SchemaField({ value: int(10), max: int(10, { min: 0 }) }),
      mp: int(2, { min: 0 }),
      spotDV: int(4),
      ipd: new f.NumberField({ required: false, nullable: true, integer: true, initial: null }),
      fd: new f.NumberField({ required: false, nullable: true, integer: true, initial: null }),
      fleeDV: new f.NumberField({ required: false, nullable: true, integer: true, initial: null }),
      armor: int(0, { min: 0 }),
      dsBonus: int(0),
      attacks: str("bite"),
      special: str(""),
      language: str(""),
      age: str(""),
      combat: new f.SchemaField({
        attack: int(0, { min: 0, max: 6 }),
        defend: int(0, { min: 0, max: 6 }),
        tactic: str("bite"),
        defensive: str("none"),
        vulnerable: int(0, { min: 0 }),
        rolled: bool(false)
      }),
      description: html(),
      notes: html()
    };
  }
  prepareDerivedData() {
    const smod = statusMods(this.parent);
    for (const k of C.TRAITS) { const t = this.traits[k]; t.rating = t.rating ?? 0; t.total = t.rating + t.mod + smod[k]; }
    this.initiative = this.traits.spd.total;
    this.attackList = String(this.attacks || "").split(/[,;]/).map(s => s.trim().toLowerCase()).filter(Boolean);
  }
}

/* ================================================================== */
/*  Items                                                               */
/* ================================================================== */
export class HerbData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      number: int(0, { min: 0 }),
      clarity: str(""), effectClass: str(""), trait: str(""), habitat: str(""),
      source: str(""), part: str(""), quality: str(""), tone: str(""),
      prep: str(""), delivery: str(""), effect: str(""),
      formula: str(""), kind: str("none", { choices: ["none", "damage", "heal"] }),
      prepared: bool(false), preparerSml: int(0), quantity: int(1, { min: 0 }),
      carried: str("fur", { choices: ["fur", "mouth", "cheek", "container", "stored"] }),
      description: html()
    };
  }
}
export class GearData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      quantity: int(1, { min: 0 }),
      carried: str("fur", { choices: ["fur", "mouth", "cheek", "container", "stored"] }),
      kind: str("item", { choices: ["item", "food", "container", "manthing"] }),
      description: html()
    };
  }
}
export class AbilityData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      when: str("general", { choices: ["pursuit", "combat", "general"] }),
      selfTrait: str("", { choices: ["", ...C.TRAITS] }),
      vsTrait: str("", { choices: ["", ...C.TRAITS] }),
      dv: int(0),
      damage: str(""),
      description: html()
    };
  }
}
