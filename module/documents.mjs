import * as C from "./config.mjs";
import * as Fight from "./combat.mjs";
import * as Rolls from "./rolls.mjs";
const { SYSTEM_ID } = C;

/* ================================================================== */
/*  Actor                                                               */
/* ================================================================== */
const RENAMED = new Map();

export class BnBActor extends Actor {
  async _preCreate(data, options, user) {
    const allowed = await super._preCreate(data, options, user);
    if (allowed === false) return false;
    const update = {};
    if (data.prototypeToken?.displayBars === undefined) update["prototypeToken.displayBars"] = CONST.TOKEN_DISPLAY_MODES?.OWNER_HOVER ?? 30;
    if (data.prototypeToken?.bar1?.attribute === undefined) update["prototypeToken.bar1.attribute"] = "hp";
    if (!data.img || data.img === "icons/svg/mystery-man.svg") update.img = this.type === "creature" ? "icons/svg/pawprint.svg" : "icons/svg/mystery-man.svg";
    if (this.type === "character") {
      if (data.prototypeToken?.actorLink === undefined) update["prototypeToken.actorLink"] = true;
      if (data.prototypeToken?.disposition === undefined) update["prototypeToken.disposition"] = CONST.TOKEN_DISPOSITIONS.FRIENDLY;
    } else if (data.prototypeToken?.disposition === undefined) {
      const g = data.system?.group ?? "Neutral";
      update["prototypeToken.disposition"] = ["Chaser", "Stalker", "Cryptic", "Brute", "Raptor"].includes(g) ? CONST.TOKEN_DISPOSITIONS.HOSTILE : CONST.TOKEN_DISPOSITIONS.NEUTRAL;
    }
    this.updateSource(update);
  }

  async _preUpdate(changes, options, user) {
    const allowed = await super._preUpdate(changes, options, user);
    if (allowed === false) return false;
    // Renaming the actor renames its prototype token, and its tokens on scenes that still show the old name.
    if (!this.isToken && typeof changes.name === "string" && changes.name !== this.name && changes.prototypeToken?.name === undefined) {
      const protoName = this.prototypeToken?.name ?? "";
      if (this.type === "character" || !protoName || protoName === this.name) foundry.utils.setProperty(changes, "prototypeToken.name", changes.name);
      options.bnbOldName = this.name;
      RENAMED.set(this.id, this.name);
    }
    // A non-rabbit species has a single profession.
    const sp = changes.system?.details?.species;
    if (this.type === "character" && sp && C.SPECIES[sp]) {
      const fixed = C.SPECIES[sp].profession;
      const prof = changes.system?.profession ?? this.system.profession;
      if (fixed) foundry.utils.setProperty(changes, "system.profession", fixed);
      else if (!C.RABBIT_PROFESSIONS.includes(prof)) foundry.utils.setProperty(changes, "system.profession", "fighter");
    }
  }

  _onUpdate(changed, options, userId) {
    super._onUpdate(changed, options, userId);
    if (userId !== game.user?.id || typeof changed.name !== "string") return;
    const oldName = options.bnbOldName ?? RENAMED.get(this.id), newName = changed.name;
    RENAMED.delete(this.id);
    if (oldName === undefined || this.isToken || this.pack) return;
    for (const scene of game.scenes ?? []) {
      const updates = scene.tokens
        .filter(t => t.actorId === this.id && (t.actorLink ? (this.type === "character" || t.name === oldName) : t.name === oldName))
        .filter(t => t.canUserModify(game.user, "update"))
        .map(t => ({ _id: t.id, name: newName }));
      if (updates.length) scene.updateEmbeddedDocuments("Token", updates).catch(e => console.warn(`${SYSTEM_ID} | token rename`, e));
    }
  }
}

/* ================================================================== */
/*  Item                                                                */
/* ================================================================== */
const ITEM_ICONS = { herb: "icons/svg/oak.svg", gear: "icons/svg/item-bag.svg", ability: "icons/svg/upgrade.svg" };
export class BnBItem extends Item {
  async _preCreate(data, options, user) {
    const allowed = await super._preCreate(data, options, user);
    if (allowed === false) return false;
    if (!data.img || data.img === "icons/svg/item-bag.svg") this.updateSource({ img: ITEM_ICONS[this.type] ?? "icons/svg/item-bag.svg" });
  }
}

/* ================================================================== */
/*  Chat cards                                                          */
/* ================================================================== */
export class BnBChatMessage extends ChatMessage {
  async renderHTML(options = {}) {
    const html = await super.renderHTML(options);
    html.querySelectorAll("[data-card-action]").forEach(btn => btn.addEventListener("click", ev => this.#onCardAction(ev)));
    return html;
  }
  async #onCardAction(event) {
    event.preventDefault();
    const btn = event.currentTarget;
    btn.disabled = true;
    try {
      const d = btn.dataset;
      // Cards from untargeted attacks act on the tokens the clicking user has selected.
      let uuids = d.uuid ? [d.uuid] : [];
      if (d.selected) {
        uuids = [...new Set((canvas?.tokens?.controlled ?? []).map(t => t.actor?.uuid).filter(Boolean))];
        if (!uuids.length) return ui.notifications.warn("Select the defender's token first, then click the button.");
      }
      for (const uuid of uuids) {
        const actor = await fromUuid(uuid);
        switch (d.cardAction) {
          case "damage": await Rolls.applyDamage(actor, Number(d.amount) || 0, { physical: true }); break;
          case "herbdamage": await Rolls.applyDamage(actor, Number(d.amount) || 0, { physical: false }); break;
          case "heal": await Rolls.applyDamage(actor, Number(d.amount) || 0, { heal: true }); break;
          case "status": await Fight.setStatus(uuid, d.status); break;
          case "vulnerable": await Fight.markVulnerable(uuid); break;
          case "injury": await Fight.addInjury(uuid, d.location, d.permanent === "1"); break;
        }
      }
    } finally {
      btn.disabled = false;
    }
  }
}

/* ================================================================== */
/*  Combat: initiative is SPD Rating, highest first (p.57)              */
/* ================================================================== */
export class BnBCombat extends Combat {
  async rollInitiative(ids, { updateTurn = true } = {}) {
    ids = typeof ids === "string" ? [ids] : ids;
    const updates = [];
    for (const id of ids) {
      const c = this.combatants.get(id);
      if (!c?.isOwner || !c.actor) continue;
      const spd = c.actor.system.initiative ?? 0;
      // Ties: player characters act before GM characters (p.57). The aggressor's +1 in the first round is added by hand.
      updates.push({ _id: c.id, initiative: spd + (c.hasPlayerOwner ? 0.5 : 0) });
    }
    if (!updates.length) return this;
    const current = this.combatant?.id;
    await this.updateEmbeddedDocuments("Combatant", updates);
    if (updateTurn && current) { const turn = this.turns.findIndex(t => t.id === current); if (turn >= 0) await this.update({ turn }); }
    return this;
  }
}
