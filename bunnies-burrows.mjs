/**
 * Bunnies & Burrows for Foundry VTT (V14).
 */
import * as C from "./module/config.mjs";
import { CharacterData, CreatureData, HerbData, GearData, AbilityData } from "./module/models.mjs";
import { BnBActor, BnBItem, BnBChatMessage, BnBCombat } from "./module/documents.mjs";
import { CharacterSheet, CreatureSheet, BnBItemSheet } from "./module/sheets.mjs";
import * as Fight from "./module/combat.mjs";
import * as Rolls from "./module/rolls.mjs";
import { importCompendia, offerImport } from "./module/compendia.mjs";

const ID = C.SYSTEM_ID;

Hooks.once("init", () => {
  console.log(`${ID} | Initializing Bunnies & Burrows`);
  CONFIG.Actor.documentClass = BnBActor;
  CONFIG.Item.documentClass = BnBItem;
  CONFIG.ChatMessage.documentClass = BnBChatMessage;
  CONFIG.Combat.documentClass = BnBCombat;
  CONFIG.Actor.dataModels = { character: CharacterData, creature: CreatureData };
  CONFIG.Item.dataModels = { herb: HerbData, gear: GearData, ability: AbilityData };
  CONFIG.Actor.trackableAttributes = { character: { bar: ["hp"], value: [] }, creature: { bar: ["hp"], value: [] } };
  CONFIG.Combat.initiative = { formula: "@initiative", decimals: 1 };
  CONFIG.statusEffects = C.HANDICAPS.map(h => ({ id: h.id, name: h.name, img: h.img }));
  if (CONFIG.specialStatusEffects) CONFIG.specialStatusEffects.DEFEATED = "dead";

  const DSC = foundry.applications.apps?.DocumentSheetConfig ?? globalThis.DocumentSheetConfig;
  const step = (label, fn) => { try { fn(); } catch (err) { console.error(`${ID} | ${label} failed`, err); } };
  step("character sheet", () => DSC.registerSheet(Actor, ID, CharacterSheet, { types: ["character"], makeDefault: true, label: "B&B Character" }));
  step("creature sheet", () => DSC.registerSheet(Actor, ID, CreatureSheet, { types: ["creature"], makeDefault: true, label: "B&B Creature" }));
  step("item sheet", () => DSC.registerSheet(Item, ID, BnBItemSheet, { makeDefault: true, label: "B&B Item" }));
  step("unregister core actor sheet", () => { const c = foundry.appv1?.sheets?.ActorSheet; if (c) DSC.unregisterSheet(Actor, "core", c); });
  step("unregister core item sheet", () => { const c = foundry.appv1?.sheets?.ItemSheet; if (c) DSC.unregisterSheet(Item, "core", c); });

  step("settings", () => registerSettings());
  game.bnb = { config: C, Fight, Rolls, importCompendia, attack: Fight.attack, check: Rolls.skillCheck, opposed: Rolls.opposed };
});

Hooks.once("ready", async () => {
  Rolls.registerSocket();
  if (game.user.isGM) await offerImport().catch(err => console.error(`${ID} | compendia`, err));
});

/* A combatant's turn begins: clear its Attack/Defend dice and Vulnerable markers (p.58, p.61). */
Hooks.on("updateCombat", (combat, changed) => {
  if (!game.user.isActiveGM || !combat.started) return;
  if (!("turn" in changed) && !("round" in changed)) return;
  const actor = combat.combatant?.actor;
  if (actor) Fight.startTurn(actor).catch(e => console.warn(`${ID} | start turn`, e));
});

/* The token HUD shows the handicap's rule as a tooltip. */
Hooks.on("renderTokenHUD", (hud, html) => {
  const root = html instanceof HTMLElement ? html : html[0];
  root?.querySelectorAll?.(".effect-control").forEach(el => {
    const h = C.HANDICAPS.find(x => x.id === el.dataset.statusId);
    if (h) el.dataset.tooltip = `${h.name}: ${h.text}`;
  });
});

function registerSettings() {
  game.settings.register(ID, "vulnerableBonus", {
    name: "Bonus to hit per Vulnerable marker",
    hint: "The rules give two values: +2 under Vulnerable Marker (p.59) and +1 in the handicap list (p.61).",
    scope: "world", config: true, type: Number, default: 2, choices: { 2: "+2 (Vulnerable Marker, p.59)", 1: "+1 (Handicaps, p.61)" }
  });
  game.settings.register(ID, "untargetedAttacks", {
    name: "Allow attacks without a target",
    hint: "On: with no token targeted, an attack rolls the Attack Score and damage, and the GM compares it with the defender's Defense Score. The card's buttons then apply to the selected token. Off: an attack needs a targeted token.",
    scope: "world", config: true, type: Boolean, default: true
  });
  game.settings.register(ID, "compendiaVersion", { scope: "world", config: false, type: String, default: "" });
  game.settings.registerMenu(ID, "importMenu", {
    name: "Compendia", label: "Build Compendia", hint: "Create or rebuild the Herbal and Bestiary compendia from the system's data.",
    icon: "fa-solid fa-book", type: ImportLauncher, restricted: true
  });
}
class ImportLauncher extends foundry.applications.api.ApplicationV2 {
  async render() { await importCompendia({ confirm: true }); return this; }
}
