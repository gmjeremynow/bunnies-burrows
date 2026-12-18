import * as C from "./config.mjs";
import * as Fight from "./combat.mjs";
import * as Rolls from "./rolls.mjs";
const { SYSTEM_ID } = C;

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2, ItemSheetV2 } = foundry.applications.sheets;
const TextEditor = { enrichHTML: (...a) => (foundry.applications.ux?.TextEditor?.implementation ?? globalThis.TextEditor).enrichHTML(...a) };
const signed = n => (n > 0 ? `+${n}` : n < 0 ? `${n}` : "0");
const choices = (obj, cur) => Object.entries(obj).map(([value, label]) => ({ value, label, selected: String(value) === String(cur) }));
const CARRY = { fur: "In fur", mouth: "In mouth", cheek: "Cheek pouch", container: "In a container", stored: "Stored at the warren" };

function mountEditors(root, doc, context) {
  const PM = foundry.applications?.elements?.HTMLProseMirrorElement;
  if (!PM?.create) return;
  for (const slot of root.querySelectorAll(".pm-slot[data-pm-name]")) {
    const name = slot.dataset.pmName;
    try {
      const el = PM.create({ name, value: foundry.utils.getProperty(doc._source, name) ?? "", enriched: context[slot.dataset.pmEnriched] ?? "",
        toggled: true, collaborate: false, documentUUID: doc.uuid });
      slot.replaceChildren(el);
    } catch (err) { console.warn(`${SYSTEM_ID} | editor for ${name}`, err); }
  }
}

/* ================================================================== */
/*  Shared actor sheet                                                  */
/* ================================================================== */
class BnBActorSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["bunnies-burrows", "sheet", "actor"],
    form: { submitOnChange: true },
    window: { resizable: true },
    actions: {
      sheetTab: BnBActorSheet.#onTab,
      check: function (event, target) { return Rolls.skillCheck(this.actor, target.dataset.trait, { fast: event.shiftKey, dv: event.shiftKey ? 6 : null }); },
      opposedCheck: function (event, target) { return Rolls.opposed(this.actor, target.dataset.trait, target.dataset.trait); },
      shock: function () { return Rolls.shockSave(this.actor); },
      resistPoison: function () { return Rolls.resist(this.actor, "poison"); },
      resistDisease: function () { return Rolls.resist(this.actor, "disease"); },
      combatDice: function (event) { return Fight.rollCombatDice(this.actor, { prefer: event.shiftKey ? "attack" : null }); },
      attack: function (event, target) { return Fight.attack(this.actor, { tactic: target.dataset.tactic ?? null, fast: event.shiftKey }); },
      clearDice: function () { return Fight.startTurn(this.actor); },
      itemCreate: BnBActorSheet.#onItemCreate,
      itemEdit: function (event, target) { this.#item(target)?.sheet.render(true); },
      itemDelete: BnBActorSheet.#onItemDelete,
      itemUse: function (event, target) { const it = this.#item(target); if (it?.type === "herb") return Rolls.useHerb(this.actor, it);
        if (it?.type === "ability" && it.system.selfTrait && it.system.vsTrait) return Rolls.opposed(this.actor, it.system.selfTrait, it.system.vsTrait, { label: it.name });
        if (it?.type === "ability" && it.system.selfTrait && it.system.dv) return Rolls.skillCheck(this.actor, it.system.selfTrait, { dv: it.system.dv, label: it.name });
        if (it) return BnBActorSheet.#postItem(this.actor, it); },
      damage: BnBActorSheet.#onDamage
    }
  };
  _tab = "main";

  async _prepareContext(options) {
    const ctx = await super._prepareContext(options);
    const actor = this.actor;
    ctx.actor = actor;
    ctx.system = actor.system;
    ctx.isGM = game.user.isGM;
    ctx.tab = this._tab;
    const byType = t => actor.items.filter(i => i.type === t).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
    ctx.herbs = byType("herb").map(i => ({ item: i, s: i.system, carry: CARRY[i.system.carried] }));
    ctx.gear = byType("gear").map(i => ({ item: i, s: i.system, carry: CARRY[i.system.carried] }));
    ctx.abilityItems = byType("ability");
    ctx.tactics = Fight.tacticsFor(actor).map(t => ({ ...t, selected: t.key === actor.system.combat.tactic }));
    ctx.defensive = choices(Object.fromEntries(Object.entries(C.DEFENSIVE).map(([k, v]) => [k, v.label])), actor.system.combat.defensive);
    ctx.handicaps = C.HANDICAPS.filter(h => actor.statuses?.has(h.id));
    ctx.vulnBonus = game.settings.get(SYSTEM_ID, "vulnerableBonus");
    return ctx;
  }

  _onRender(context, options) {
    super._onRender(context, options);
    mountEditors(this.element, this.actor, context);
    this.#applyTab();
    this.element.querySelectorAll("[data-item-field]").forEach(el => {
      el.addEventListener("change", ev => {
        ev.stopPropagation();
        const item = this.actor.items.get(el.closest("[data-item-id]")?.dataset.itemId);
        if (!item) return;
        const value = el.type === "checkbox" ? el.checked : (el.dataset.dtype === "Number" ? Number(el.value) || 0 : el.value);
        item.update({ [el.dataset.itemField]: value });
      });
    });
  }
  #applyTab() {
    const root = this.element;
    root.querySelectorAll(".sheet-tabs [data-tab]").forEach(b => b.classList.toggle("active", b.dataset.tab === this._tab));
    root.querySelectorAll(".tab-body[data-tab]").forEach(s => s.classList.toggle("active", s.dataset.tab === this._tab));
  }
  static #onTab(event, target) { this._tab = target.dataset.tab; this.#applyTab(); }
  #item(target) { return this.actor.items.get(target.closest("[data-item-id]")?.dataset.itemId); }
  static async #onItemCreate(event, target) {
    const type = target.dataset.type;
    const [it] = await this.actor.createEmbeddedDocuments("Item", [{ name: `New ${type}`, type, system: {} }]);
    it?.sheet.render(true);
  }
  static async #onItemDelete(event, target) {
    const item = this.#item(target);
    if (!item) return;
    const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: "Delete" }, rejectClose: false, content: `<p>Delete ${foundry.utils.escapeHTML(item.name)}?</p>` });
    if (ok) await item.delete();
  }
  static async #postItem(actor, item) {
    const desc = await TextEditor.enrichHTML(item.system.description ?? "", { relativeTo: item });
    return Rolls.postCard(actor, { title: foundry.utils.escapeHTML(item.name), body: desc || "" });
  }
  static async #onDamage(event, target) {
    const heal = target.dataset.heal === "1";
    const n = await foundry.applications.api.DialogV2.prompt({ window: { title: heal ? "Heal" : "Take damage" }, rejectClose: false,
      content: `<div class="bnb-dialog"><label class="row"><span>${heal ? "Healing" : "Damage"}</span><input type="number" name="n" value="1" autofocus></label>${heal ? "" : `<label class="row check"><input type="checkbox" name="phys" checked> Physical (armor applies)</label>`}</div>`,
      ok: { label: "Apply", callback: (ev, btn) => new foundry.applications.ux.FormDataExtended(btn.form).object } });
    if (!n) return;
    return Rolls.applyDamage(this.actor, Number(n.n) || 0, { heal, physical: !!n.phys });
  }
}

/* ================================================================== */
/*  Character                                                           */
/* ================================================================== */
export class CharacterSheet extends BnBActorSheet {
  static DEFAULT_OPTIONS = {
    classes: ["bunnies-burrows", "sheet", "actor", "character"],
    position: { width: 860, height: 820 },
    actions: {
      raise: function (event, target) { return Rolls.raiseTrait(this.actor, target.dataset.trait); },
      lower: function (event, target) { return Rolls.lowerTrait(this.actor, target.dataset.trait); },
      newCharacter: function () { return Rolls.createCharacter(this.actor); },
      sleep: function () { return Rolls.sleep(this.actor); },
      newDay: function () { return Rolls.newDay(this.actor); },
      tactic: function (event, target) { return Rolls.useTactic(this.actor, target.dataset.key, { reaction: target.dataset.reaction === "1" }); },
      resetPursuit: function () { return this.actor.update({ "system.pursuit.used": 0 }); },
      ability: function (event, target) {
        const prof = C.PROFESSIONS[this.actor.system.profession];
        const ab = prof?.abilities[Number(target.dataset.index)];
        if (!ab) return;
        const key = ab.trait ?? prof.primary;
        if (this.actor.system.traits[key].level < ab.level) return ui.notifications.warn(`${ab.name} needs ${C.TRAIT_ABBR[key]} Level ${ab.level}.`);
        return Rolls.useAbility(this.actor, ab);
      },
      addInjury: function () { const l = foundry.utils.deepClone(this.actor._source.system.injuries); l.push({ location: "ear", permanent: false, note: "" }); return this.actor.update({ "system.injuries": l }); },
      removeInjury: function (event, target) { const l = foundry.utils.deepClone(this.actor._source.system.injuries); l.splice(Number(target.dataset.index), 1); return this.actor.update({ "system.injuries": l }); }
    }
  };
  static PARTS = { sheet: { template: `systems/${SYSTEM_ID}/templates/actor/character.hbs`, scrollable: [".tab-scroll"] } };

  async _prepareContext(options) {
    const ctx = await super._prepareContext(options);
    const s = this.actor.system;
    const sp = C.SPECIES[s.details.species] ?? C.SPECIES.rabbit;
    ctx.species = choices(Object.fromEntries(Object.entries(C.SPECIES).map(([k, v]) => [k, v.label])), s.details.species);
    const profKeys = sp.profession ? [sp.profession] : C.RABBIT_PROFESSIONS;
    ctx.professions = profKeys.map(k => ({ value: k, label: C.PROFESSIONS[k].label, selected: k === s.profession }));
    ctx.speciesNotes = [sp.climb, sp.dig].filter(Boolean).join(" · ");
    ctx.traits = C.TRAITS.map((k, i) => {
      const t = s.traits[k];
      return {
        key: k, label: C.TRAIT_LABELS[k], abbr: C.TRAIT_ABBR[k], value: t.value, bonus: t.bonus, max: t.max, level: t.level, mod: t.mod,
        rating: t.rating, injury: t.injury, status: t.status, primary: k === s.primary, dice: `${sp.dice[i]}d6`, uses: C.TRAIT_USES[k],
        cost: t.nextCost, canRaise: t.level < t.max && s.ap.unspent >= t.nextCost, atMax: t.level >= t.max, over: t.overMax,
        boxes: Array.from({ length: 8 }, (_, j) => ({ n: j + 1, filled: j < t.level, locked: j >= t.max, next: j === t.level && j < t.max }))
      };
    });
    ctx.languages = Object.entries(C.LANGUAGES).map(([k, label]) => ({ key: k, label, checked: s.languages[k], own: k === "rabbits" || k === s.ownLanguage }));
    ctx.pursuit = Object.entries(C.PURSUIT_TACTICS).map(([k, t]) => ({ key: k, label: t.label, text: t.text, known: s.pursuit.known[k], reaction: !!t.reaction }));
    ctx.injuries = s.injuries.map((inj, i) => ({ ...inj, i, locations: choices(Object.fromEntries(Object.entries(C.INJURIES).map(([k, v]) => [k, `${v.label} (${C.TRAIT_ABBR[v.trait]} -1)`])), inj.location) }));
    const prof = C.PROFESSIONS[s.profession];
    ctx.abilities = (prof?.abilities ?? []).map((a, i) => {
      const lvl = s.traits[a.trait ?? prof.primary].level;
      const ready = lvl >= a.level;
      const daily = a.uses ? { used: s.daily[a.uses], max: s.dailyMax[a.uses] } : null;
      return { ...a, index: i, ready, whenLabel: { pursuit: "Pursuit", combat: "Combat", general: "Any time" }[a.when], daily,
        reqText: `${C.TRAIT_ABBR[a.trait ?? prof.primary]} Level ${a.level}`,
        rollText: a.roll?.vs ? `1d6 + ${C.TRAIT_ABBR[a.roll.self]} vs 1d6 + ${C.TRAIT_ABBR[a.roll.vs]}` : a.roll?.dv ? `1d6 + ${C.TRAIT_ABBR[a.roll.self]} vs DV` : "" };
    });
    ctx.profLabel = prof?.label ?? "";
    ctx.primaryLabel = C.TRAIT_LABELS[s.primary];
    ctx.langOver = s.languagesKnown > s.languageLimit;
    ctx.tacticsOver = s.basicTacticKnown > s.basicTacticLimit;
    ctx.fresh = C.TRAITS.every(k => s.traits[k].level === 0) && s.ap.earned === 0;
    ctx.combatTraits = ["agi", "spd", "str"].map(k => ({ abbr: C.TRAIT_ABBR[k], label: C.TRAIT_LABELS[k], bonus: s.traits[k].bonus, rating: s.traits[k].rating }));
    ctx.enrichedBio = await TextEditor.enrichHTML(s.details.biography, { relativeTo: this.actor });
    ctx.enrichedNotes = await TextEditor.enrichHTML(s.details.notes, { relativeTo: this.actor });
    ctx.dailyRows = [
      ["luck", "Luck"], ["trance", "Trance words"], ["tempt", "Tempt Fate"], ["spray", "Power Spray"], ["quills", "Throw Quills"], ["cecotropes", "Cecotrope HP"]
    ].filter(([k]) => s.dailyMax[k] > 0).map(([k, label]) => ({ key: k, label, used: s.daily[k], max: s.dailyMax[k] }));
    ctx.furCount = this.actor.items.filter(i => ["herb", "gear"].includes(i.type) && i.system.carried === "fur").reduce((n, i) => n + (i.system.quantity || 0), 0);
    ctx.furOver = ctx.furCount > s.fur;
    return ctx;
  }
}

/* ================================================================== */
/*  Creature                                                            */
/* ================================================================== */
export class CreatureSheet extends BnBActorSheet {
  static DEFAULT_OPTIONS = {
    classes: ["bunnies-burrows", "sheet", "actor", "creature"],
    position: { width: 720, height: 740 }
  };
  static PARTS = { sheet: { template: `systems/${SYSTEM_ID}/templates/actor/creature.hbs`, scrollable: [".tab-scroll"] } };
  async _prepareContext(options) {
    const ctx = await super._prepareContext(options);
    const s = this.actor.system;
    ctx.groups = choices(C.CREATURE_GROUPS, s.group);
    ctx.traits = C.TRAITS.map(k => ({ key: k, abbr: C.TRAIT_ABBR[k], label: C.TRAIT_LABELS[k], rating: s.traits[k].rating, mod: s.traits[k].mod, total: s.traits[k].total }));
    ctx.isPredator = ["Chaser", "Stalker", "Cryptic", "Brute", "Raptor"].includes(s.group);
    ctx.enrichedDesc = await TextEditor.enrichHTML(s.description, { relativeTo: this.actor });
    ctx.enrichedNotes = await TextEditor.enrichHTML(s.notes, { relativeTo: this.actor });
    return ctx;
  }
}

/* ================================================================== */
/*  Items                                                               */
/* ================================================================== */
export class BnBItemSheet extends HandlebarsApplicationMixin(ItemSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["bunnies-burrows", "sheet", "item"],
    position: { width: 560, height: 580 },
    form: { submitOnChange: true },
    window: { resizable: true }
  };
  static PARTS = { sheet: { template: `systems/${SYSTEM_ID}/templates/item/item.hbs`, scrollable: [".tab-scroll"] } };
  async _prepareContext(options) {
    const ctx = await super._prepareContext(options);
    const item = this.item, s = item.system;
    ctx.item = item; ctx.system = s;
    ctx.is = { herb: item.type === "herb", gear: item.type === "gear", ability: item.type === "ability" };
    ctx.carry = choices(CARRY, s.carried);
    ctx.kinds = choices({ none: "No roll", damage: "Damage", heal: "Healing" }, s.kind);
    ctx.gearKinds = choices({ item: "Item", food: "Food", container: "Container", manthing: "Man-thing" }, s.kind);
    ctx.whens = choices({ general: "Any time", pursuit: "Pursuit", combat: "Combat" }, s.when);
    ctx.traitOpts = choices({ "": "None", ...C.TRAIT_ABBR }, s.selfTrait);
    ctx.vsOpts = choices({ "": "None", ...C.TRAIT_ABBR }, s.vsTrait);
    ctx.enrichedDesc = await TextEditor.enrichHTML(s.description ?? "", { relativeTo: item });
    return ctx;
  }
  _onRender(context, options) { super._onRender(context, options); mountEditors(this.element, this.item, context); }
}
