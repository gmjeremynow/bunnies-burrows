/**
 * Skill checks, opposed checks, saves, healing, advancement and character creation.
 */
import * as C from "./config.mjs";
const { SYSTEM_ID } = C;
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const signed = n => (n > 0 ? `+${n}` : n < 0 ? `${n}` : "+0");

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */
/** Rating for any actor (character: level + bonus + mods; creature: listed rating + mod). */
export function rating(actor, key) {
  const t = actor?.system?.traits?.[key];
  if (!t) return 0;
  return actor.type === "character" ? t.rating : t.total;
}
export function baseBonus(actor, key) {
  const t = actor?.system?.traits?.[key];
  if (!t) return 0;
  return actor.type === "character" ? t.bonus : t.total;
}
export function firstTarget() {
  const t = game.user.targets?.first?.() ?? [...(game.user.targets ?? [])][0];
  return t?.actor ? t : null;
}
export async function postCard(actor, { title, body = "", rolls = [], whisperGM = false, flavor = "" }) {
  const msg = {
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="bnb-card"><header class="card-title">${title}</header>${flavor ? `<p class="card-flavor">${flavor}</p>` : ""}${body}</div>`,
    rolls
  };
  if (whisperGM) { msg.whisper = ChatMessage.getWhisperRecipients("GM"); msg.blind = true; }
  else ChatMessage.applyMode(msg);
  return ChatMessage.create(msg);
}
function dieFace(roll) { return `<span class="die-face">${roll.dice?.[0]?.results?.map(r => r.result).join(", ") ?? roll.total}</span>`; }

/** Run updates that the user may not own through the GM (socket). */
export async function updateAs(uuid, data) {
  const doc = await fromUuid(uuid);
  if (!doc) return;
  if (doc.isOwner) return doc.update(data);
  if (!game.users.activeGM) return ui.notifications.warn("No GM is connected to apply that change.");
  game.socket.emit(`system.${SYSTEM_ID}`, { op: "update", uuid, data });
}
export function registerSocket() {
  game.socket.on(`system.${SYSTEM_ID}`, async payload => {
    if (!game.user.isActiveGM) return;
    if (payload?.op === "update") { const doc = await fromUuid(payload.uuid); if (doc) await doc.update(payload.data); }
    if (payload?.op === "status") { const doc = await fromUuid(payload.uuid); if (doc) await doc.toggleStatusEffect(payload.id, { active: true }); }
    if (payload?.op === "damage") { const doc = await fromUuid(payload.uuid); if (doc) await applyDamage(doc, payload.amount, payload.options); }
  });
}

/* ------------------------------------------------------------------ */
/*  Skill check: 1d6 + Rating must exceed the DV (p.27)                */
/* ------------------------------------------------------------------ */
export async function skillCheck(actor, key, { dv = null, mod = 0, bb = false, fast = false, label = "", secret = false } = {}) {
  if (!fast) {
    const res = await checkDialog(actor, key, { dv, mod, bb, label });
    if (!res) return;
    ({ dv, mod, bb, secret } = res);
  }
  dv ??= 6;
  const base = bb ? baseBonus(actor, key) : rating(actor, key);
  const roll = await new Roll(`1d6 + ${base} + ${mod}`).evaluate();
  const ok = roll.total > dv;
  const what = label || `${C.TRAIT_LABELS[key]} ${bb ? "Base Bonus" : ""} check`;
  const body = `<div class="check-line"><span class="total ${ok ? "good" : "bad"}">${roll.total}</span>
    <span class="vs">vs DV ${dv}</span><span class="verdict ${ok ? "good" : "bad"}">${ok ? "Success" : "Failure"}</span></div>
    <p class="hint">1d6 (${dieFace(roll)}) ${signed(base)} ${C.TRAIT_ABBR[key]} ${bb ? "Base Bonus" : "Rating"}${mod ? ` ${signed(mod)} modifier` : ""}. Must exceed the DV.</p>`;
  await postCard(actor, { title: esc(what), body, rolls: [roll], whisperGM: secret });
  return { roll, ok };
}

async function checkDialog(actor, key, { dv, mod, bb, label }) {
  const opts = C.DV_LADDER.map(d => `<option value="${d.dv}" ${d.dv === (dv ?? 6) ? "selected" : ""}>${d.label} (DV ${d.dv})</option>`).join("");
  const content = `<div class="bnb-dialog">
    <p><strong>${esc(label || C.TRAIT_LABELS[key])}</strong>: 1d6 + ${C.TRAIT_ABBR[key]} Rating (${signed(rating(actor, key))}) must exceed the DV.</p>
    <label class="row"><span>Difficulty</span><select name="ladder">${opts}<option value="custom">Other</option></select></label>
    <label class="row"><span>Other DV</span><input type="number" name="dv" value="${dv ?? ""}" placeholder="—"></label>
    <label class="row"><span>Modifier</span><input type="number" name="mod" value="${mod || 0}"></label>
    <label class="row check"><input type="checkbox" name="bb" ${bb ? "checked" : ""}> Base Bonus check (BB, not Rating)</label>
    <label class="row check"><input type="checkbox" name="secret"> Private roll (GM only)</label></div>`;
  return foundry.applications.api.DialogV2.prompt({
    window: { title: `${C.TRAIT_LABELS[key]} check` }, content, rejectClose: false,
    ok: { label: "Roll", callback: (ev, btn) => {
      const fd = new foundry.applications.ux.FormDataExtended(btn.form).object;
      const custom = fd.dv !== null && fd.dv !== "" && !Number.isNaN(Number(fd.dv));
      return { dv: custom ? Number(fd.dv) : Number(fd.ladder) || 6, mod: Number(fd.mod) || 0, bb: !!fd.bb, secret: !!fd.secret };
    } }
  });
}

/* ------------------------------------------------------------------ */
/*  Opposed check: 1d6 + Rating vs 1d6 + Rating                        */
/* ------------------------------------------------------------------ */
export async function opposed(actor, selfKey, vsKey, { target = null, label = "", mod = 0, vsMod = 0, note = "" } = {}) {
  target ??= firstTarget()?.actor ?? null;
  const a = rating(actor, selfKey) + mod;
  const r1 = await new Roll(`1d6 + ${a}`).evaluate();
  let body;
  const rolls = [r1];
  if (target) {
    const b = rating(target, vsKey) + vsMod;
    const r2 = await new Roll(`1d6 + ${b}`).evaluate();
    rolls.push(r2);
    const win = r1.total > r2.total, tie = r1.total === r2.total;
    body = `<div class="opposed"><div><span class="who">${esc(actor.name)}</span><span class="total">${r1.total}</span><span class="hint">1d6 (${dieFace(r1)}) ${signed(a)} ${C.TRAIT_ABBR[selfKey]}</span></div>
      <div class="vs">vs</div><div><span class="who">${esc(target.name)}</span><span class="total">${r2.total}</span><span class="hint">1d6 (${dieFace(r2)}) ${signed(b)} ${C.TRAIT_ABBR[vsKey]}</span></div></div>
      <p class="verdict ${win ? "good" : tie ? "" : "bad"}">${win ? `${esc(actor.name)} succeeds` : tie ? "Tie: the GM decides" : `${esc(actor.name)} fails`}</p>`;
  } else {
    body = `<div class="check-line"><span class="total">${r1.total}</span><span class="vs">vs 1d6 + ${C.TRAIT_ABBR[vsKey]} Rating of the opponent</span></div>
      <p class="hint">1d6 (${dieFace(r1)}) ${signed(a)} ${C.TRAIT_ABBR[selfKey]}. No target selected: the GM rolls the opponent.</p>`;
  }
  if (note) body += `<p class="hint">${esc(note)}</p>`;
  await postCard(actor, { title: esc(label || `${C.TRAIT_ABBR[selfKey]} vs ${C.TRAIT_ABBR[vsKey]}`), body, rolls });
  return rolls;
}

/* ------------------------------------------------------------------ */
/*  Saves                                                              */
/* ------------------------------------------------------------------ */
export async function shockSave(actor, { value = 4 } = {}) {
  const r = rating(actor, "mys");
  const roll = await new Roll(`1d6 + ${r}`).evaluate();
  const ok = roll.total > value;
  let extra = "";
  if (!ok) {
    const dur = await new Roll("1d6").evaluate();
    extra = `<p>Motionless for <strong>${dur.total}</strong> combat rounds (or 10 minutes out of combat). ${actor.type === "character" && actor.system.profession === "seer" ? "A Seer recovers after one round." : ""}</p>`;
    await actor.toggleStatusEffect?.("shock", { active: true });
  }
  await postCard(actor, { title: "Shock save", rolls: [roll], body: `<div class="check-line"><span class="total ${ok ? "good" : "bad"}">${roll.total}</span><span class="vs">vs Shock Value ${value}</span><span class="verdict ${ok ? "good" : "bad"}">${ok ? "Steady" : "In Shock"}</span></div>
    <p class="hint">1d6 (${dieFace(roll)}) ${signed(r)} MYS Rating must exceed the Shock Value.</p>${extra}` });
}

export async function resist(actor, kind = "poison") {
  const presets = kind === "poison"
    ? `<option value="4">Ordinary plant toxin (DV 4)</option><option value="6" selected>Animal toxin or poisonous herb (DV 6)</option>`
    : `<option value="4">Mild (DV 4)</option><option value="6" selected>Moderate (DV 6)</option><option value="8">Severe (DV 8)</option>`;
  const dv = await foundry.applications.api.DialogV2.prompt({
    window: { title: kind === "poison" ? "Resist poison" : "Resist disease" }, rejectClose: false,
    content: `<div class="bnb-dialog"><p>1d6 + CON Rating (${signed(rating(actor, "con"))}) must exceed the DV.${kind === "poison" ? " A success halves the poison's effect." : ""}</p>
      <label class="row"><span>DV</span><select name="p">${presets}<option value="x">Other</option></select></label>
      <label class="row"><span>Other DV</span><input type="number" name="dv"></label></div>`,
    ok: { label: "Roll", callback: (ev, btn) => { const o = new foundry.applications.ux.FormDataExtended(btn.form).object; return o.p === "x" ? Number(o.dv) || 6 : Number(o.p); } }
  });
  if (dv == null) return;
  return skillCheck(actor, "con", { dv, fast: true, label: kind === "poison" ? "Resist poison" : "Resist disease" });
}

/* ------------------------------------------------------------------ */
/*  Healing and the day                                                */
/* ------------------------------------------------------------------ */
export async function sleep(actor) {
  const s = actor.system;
  const per = s.profession === "empath" ? 2 : 1;
  const base = Math.max(0, rating(actor, "con")) * per;
  const ceco = s.dailyMax.cecotropes - s.daily.cecotropes;
  const res = await foundry.applications.api.DialogV2.prompt({
    window: { title: "Sleep (4 hours)" }, rejectClose: false,
    content: `<div class="bnb-dialog"><p>Heals ${per > 1 ? "two HP" : "one HP"} per CON Rating: <strong>${base} HP</strong>. Twice a day at most.</p>
      <label class="row"><span>Extra from cecotropes (up to ${Math.max(0, ceco)} left today)</span><input type="number" name="ceco" value="0" min="0" max="${Math.max(0, ceco)}"></label></div>`,
    ok: { label: "Sleep", callback: (ev, btn) => Math.max(0, Math.min(Math.max(0, ceco), Number(new foundry.applications.ux.FormDataExtended(btn.form).object.ceco) || 0)) }
  });
  if (res == null) return;
  const before = s.hp.value;
  const after = Math.min(s.hp.max, before + base + res);
  await actor.update({ "system.hp.value": after, "system.daily.cecotropes": s.daily.cecotropes + res });
  await postCard(actor, { title: "Sleep", body: `<p>Heals ${after - before} HP (${before} → ${after} of ${s.hp.max}).</p>` });
}

export async function newDay(actor) {
  await actor.update({ "system.daily": { luck: 0, trance: 0, tempt: 0, spray: 0, quills: 0, cecotropes: 0 } });
  ui.notifications.info(`${actor.name}: daily limits reset.`);
}

/* ------------------------------------------------------------------ */
/*  Damage                                                             */
/* ------------------------------------------------------------------ */
export async function applyDamage(actor, amount, { physical = true, heal = false } = {}) {
  if (!actor) return;
  if (!actor.isOwner) {
    if (!game.users.activeGM) return ui.notifications.warn("No GM is connected to apply that change.");
    return game.socket.emit(`system.${SYSTEM_ID}`, { op: "damage", uuid: actor.uuid, amount, options: { physical, heal } });
  }
  const s = actor.system;
  let dmg = Number(amount) || 0, note = "";
  if (!heal && physical && dmg > 0) {
    let armor = actor.type === "character" ? s.armor : s.armor;
    if (actor.statuses?.has("rolledUp")) armor = Math.max(armor, 5);
    if (armor) { note = ` (armor -${armor})`; dmg = Math.max(0, dmg - armor); }
  }
  const before = s.hp.value;
  const after = heal ? Math.min(s.hp.max, before + dmg) : before - dmg;
  await actor.update({ "system.hp.value": after });
  if (!heal && dmg > 0 && actor.statuses?.has("asleep")) await actor.toggleStatusEffect?.("asleep", { active: false });
  if (after <= 0 && before > 0) await actor.toggleStatusEffect?.("unconscious", { active: true, overlay: after === 0 });
  if (after > 0 && before <= 0) await actor.toggleStatusEffect?.("unconscious", { active: false });
  ui.notifications.info(`${actor.name}: ${heal ? "healed" : "takes"} ${dmg}${note}. HP ${before} → ${after}${after < 0 ? " (dying: dies within ten minutes unless healed above 0)" : after === 0 ? " (unconscious)" : ""}.`);
}

/* ------------------------------------------------------------------ */
/*  Advancement (p.6)                                                  */
/* ------------------------------------------------------------------ */
export async function raiseTrait(actor, key) {
  const s = actor.system, t = s.traits[key];
  const cost = t.level + 1;
  if (t.level >= t.max) return ui.notifications.warn(`${C.TRAIT_LABELS[key]} is at its maximum level (${t.max}) for a value of ${t.value}.`);
  if (s.ap.unspent < cost) return ui.notifications.warn(`Level ${cost} in ${C.TRAIT_LABELS[key]} costs ${cost} AP; ${s.ap.unspent} unspent.`);
  await actor.update({ [`system.traits.${key}.level`]: cost, "system.ap.unspent": s.ap.unspent - cost });
  // Constitution levels add hit points to the current total as well as the maximum.
  if (key === "con") {
    const sp = C.SPECIES[s.details.species] ?? C.SPECIES.rabbit;
    await actor.update({ "system.hp.value": actor.system.hp.value + sp.hp[1] + t.bonus });
  }
  await postCard(actor, { title: "Advancement", body: `<p>${C.TRAIT_LABELS[key]} rises to Level ${cost} for ${cost} AP.</p>${newAbilities(actor, key, cost)}` });
}
export async function lowerTrait(actor, key) {
  const s = actor.system, t = s.traits[key];
  if (t.level <= 0) return;
  const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: "Undo advancement" }, rejectClose: false,
    content: `<p>Lower ${C.TRAIT_LABELS[key]} to Level ${t.level - 1} and refund ${t.level} AP?</p>` });
  if (ok) await actor.update({ [`system.traits.${key}.level`]: t.level - 1, "system.ap.unspent": s.ap.unspent + t.level });
}
function newAbilities(actor, key, level) {
  const prof = C.PROFESSIONS[actor.system.profession];
  if (!prof) return "";
  const got = prof.abilities.filter(a => a.level === level && ((a.trait ?? prof.primary) === key));
  return got.length ? `<p><strong>New:</strong> ${got.map(a => esc(a.name)).join(", ")}</p>` : "";
}

/* ------------------------------------------------------------------ */
/*  Character creation (pp.6-7, 19)                                    */
/* ------------------------------------------------------------------ */
export async function createCharacter(actor) {
  const s = actor.system;
  const spOpts = Object.entries(C.SPECIES).map(([k, v]) => `<option value="${k}" ${k === s.details.species ? "selected" : ""}>${v.label}${v.profession ? ` (${C.PROFESSIONS[v.profession].label})` : ""}</option>`).join("");
  const step1 = await foundry.applications.api.DialogV2.prompt({
    window: { title: "New character: species" }, rejectClose: false,
    content: `<div class="bnb-dialog"><p>Choose the animal first: the number of dice for each trait depends on it. This replaces the traits, levels, AP and HP on this sheet.</p>
      <label class="row"><span>Species</span><select name="species">${spOpts}</select></label></div>`,
    ok: { label: "Roll traits", callback: (ev, btn) => new foundry.applications.ux.FormDataExtended(btn.form).object.species }
  });
  if (!step1) return;
  const sp = C.SPECIES[step1];
  const rolls = [], values = {};
  for (const [i, k] of C.TRAITS.entries()) {
    const r = await new Roll(`${sp.dice[i]}d6`).evaluate();
    rolls.push(r); values[k] = r.total;
  }
  const allowed = C.TRAITS.filter((k, i) => sp.dice[i] !== 2);
  const traitOpts = (list, sel) => list.map(k => `<option value="${k}" ${k === sel ? "selected" : ""}>${C.TRAIT_ABBR[k]} (${values[k]})</option>`).join("");
  const profs = sp.profession ? [sp.profession] : C.RABBIT_PROFESSIONS;
  const best = profs.slice().sort((a, b) => values[C.PROFESSIONS[b].primary] - values[C.PROFESSIONS[a].primary])[0];
  const profOpts = profs.map(p => `<option value="${p}" ${p === best ? "selected" : ""}>${C.PROFESSIONS[p].label} (${C.TRAIT_ABBR[C.PROFESSIONS[p].primary]} ${values[C.PROFESSIONS[p].primary]})</option>`).join("");
  const rolledRow = C.TRAITS.map((k, i) => `<td><strong>${values[k]}</strong><br><span class="hint">${sp.dice[i]}d6</span></td>`).join("");
  const step2 = await foundry.applications.api.DialogV2.prompt({
    window: { title: `New ${sp.label}` }, rejectClose: false, position: { width: 520 },
    content: `<div class="bnb-dialog">
      <table class="rolled"><tr>${C.TRAITS.map(k => `<th>${C.TRAIT_ABBR[k]}</th>`).join("")}</tr><tr>${rolledRow}</tr></table>
      <p class="hint">Adjust once: +2 to one trait, or +1 to three different traits${sp.profession ? " (not to a 2d6 trait)" : ""}.</p>
      <label class="row"><span>Adjustment</span><select name="adj"><option value="two">+2 to one trait</option><option value="three">+1 to three traits</option></select></label>
      <label class="row"><span>+2 trait</span><select name="a2">${traitOpts(allowed, allowed[0])}</select></label>
      <label class="row"><span>+1 traits</span><span class="inline"><select name="b1">${traitOpts(allowed, allowed[0])}</select><select name="b2">${traitOpts(allowed, allowed[1])}</select><select name="b3">${traitOpts(allowed, allowed[2])}</select></span></label>
      <label class="row"><span>Profession</span><select name="prof">${profOpts}</select></label>
      <label class="row"><span>Second starting AP</span><select name="second"><option value="">Save it for later</option>${traitOpts(C.TRAITS, "")}</select></label>
      <p class="hint">The first AP goes to the profession's Primary Trait (Level 1). The second may raise one other trait to Level 1 or be kept.</p></div>`,
    ok: { label: "Create", callback: (ev, btn) => new foundry.applications.ux.FormDataExtended(btn.form).object }
  });
  if (!step2) return;
  const add = Object.fromEntries(C.TRAITS.map(k => [k, 0]));
  if (step2.adj === "two") add[step2.a2] += 2;
  else {
    const picks = [step2.b1, step2.b2, step2.b3];
    if (new Set(picks).size !== 3) return ui.notifications.warn("Choose three different traits for +1 each.");
    picks.forEach(k => add[k] += 1);
  }
  const prof = C.PROFESSIONS[step2.prof];
  const second = step2.second && step2.second !== prof.primary ? step2.second : "";
  const traits = Object.fromEntries(C.TRAITS.map(k => [k, { value: values[k] + add[k], level: (k === prof.primary || k === second) ? 1 : 0, mod: 0 }]));
  const con = C.traitBand(traits.con.value).bonus;
  const hpMax = sp.hp[0] + con + traits.con.level * (sp.hp[1] + con);
  const languages = Object.fromEntries(Object.keys(C.LANGUAGES).map(k => [k, k === "rabbits" || k === sp.language]));
  await actor.update({
    "system.details.species": step1, "system.profession": step2.prof, "system.traits": traits,
    "system.ap": { earned: 2, unspent: second ? 0 : 1 }, "system.hp": { value: hpMax, max: hpMax, override: false },
    "system.languages": languages, "system.injuries": [], "system.pursuit.used": 0
  });
  await postCard(actor, { title: `${esc(actor.name)}: a new ${esc(sp.label)} ${esc(prof.label)}`, rolls,
    body: `<table class="rolled"><tr>${C.TRAITS.map(k => `<th>${C.TRAIT_ABBR[k]}</th>`).join("")}</tr><tr>${C.TRAITS.map(k => `<td>${traits[k].value}${add[k] ? `<span class="hint"> (${signed(add[k])})</span>` : ""}</td>`).join("")}</tr></table>
      <p>Primary Trait ${C.TRAIT_ABBR[prof.primary]} Level 1${second ? `, ${C.TRAIT_ABBR[second]} Level 1` : ", 1 AP saved"}. HP ${hpMax}.</p>` });
}

/* ------------------------------------------------------------------ */
/*  Pursuit tactics (pp.49-50)                                         */
/* ------------------------------------------------------------------ */
export async function useTactic(actor, key, { reaction = false } = {}) {
  const s = actor.system, tac = C.PURSUIT_TACTICS[key];
  if (!tac) return;
  if (s.tacticsLeft <= 0) return ui.notifications.warn(`${actor.name} has no tactical uses left this pursuit.`);
  await actor.update({ "system.pursuit.used": s.pursuit.used + 1 });
  const left = Math.max(0, actor.system.tacticsLeft);
  const tail = `<p class="hint">Tactical uses left this pursuit: ${left}.</p>`;
  if (reaction && tac.reaction) return opposed(actor, tac.reaction.self, tac.reaction.vs, { label: `${tac.label} (Reaction)`, note: `${tac.text} Uses left: ${left}.` });
  if (tac.jink) {
    const r = await new Roll("1d6").evaluate();
    return postCard(actor, { title: "Jink", rolls: [r], body: `<p>The Pursuer turns one hexside to the <strong>${r.total % 2 ? "right" : "left"}</strong> (${r.total}).</p>${tail}` });
  }
  if (tac.d6) {
    const r = await new Roll("1d6").evaluate();
    const ok = r.total >= tac.d6;
    return postCard(actor, { title: tac.label, rolls: [r], body: `<p class="verdict ${ok ? "good" : "bad"}">${r.total}: ${ok ? "the Pursuer switches to you" : "the Pursuer is not distracted"}.</p>${tail}` });
  }
  if (tac.lastDitch) {
    const r = await new Roll("1d6").evaluate();
    const key2 = r.total <= 2 ? "spd" : r.total <= 4 ? "int" : "con";
    await postCard(actor, { title: "Last Ditch", rolls: [r], body: `<p>Trait for the attempt (${r.total}): <strong>${C.TRAIT_LABELS[key2]}</strong>.</p>${tail}` });
    return skillCheck(actor, key2, { dv: 6, fast: true, label: "Last Ditch" });
  }
  return postCard(actor, { title: esc(tac.label), body: `<p>${esc(tac.text)}</p>${tail}` });
}

/* ------------------------------------------------------------------ */
/*  Profession abilities                                               */
/* ------------------------------------------------------------------ */
export async function useAbility(actor, ab) {
  const s = actor.system;
  if (ab.uses) {
    const max = s.dailyMax[ab.uses] ?? 0, used = s.daily[ab.uses] ?? 0;
    if (ab.uses !== "trance" && used >= max) return ui.notifications.warn(`${ab.name}: no uses left today (${max} a day).`);
  }
  if (ab.cost) await applyDamage(actor, ab.cost, { physical: false });
  if (ab.heal) return empathicHeal(actor);
  if (ab.hurt) return empathicHurt(actor);
  if (ab.restore) return restoreToLife(actor);
  if (ab.trance) return trance(actor);
  if (ab.tempt) return temptFate(actor);
  if (ab.evaluate) return evaluate(actor);
  if (ab.quills) {
    await actor.update({ "system.daily.quills": s.daily.quills + 1 });
    return postCard(actor, { title: "Throw Quills", body: `<p>${esc(ab.text)}</p><p class="hint">Uses today: ${s.daily.quills + 1} of 3.</p>` });
  }
  if (ab.antibiotic) {
    const q = await new Roll("1d6").evaluate();
    const r = rating(actor, "con");
    return postCard(actor, { title: "Provide Antibiotic", rolls: [q], body: `<p>${q.total} quills: the patient takes 2 damage. Cure check <strong>${r + q.total}</strong> (CON Rating ${signed(r)} + ${q.total} quills) vs the disease's virulence.</p>` });
  }
  if (ab.uses && ab.uses !== "trance") await actor.update({ [`system.daily.${ab.uses}`]: (s.daily[ab.uses] ?? 0) + 1 });
  if (ab.roll?.vs) return opposed(actor, ab.roll.self, ab.roll.vs, { label: ab.name, note: ab.text });
  if (ab.roll?.dv) return skillCheck(actor, ab.roll.self, { label: ab.name });
  return postCard(actor, { title: esc(ab.name), body: `<p>${esc(ab.text)}</p>` });
}

async function empathicHeal(actor) {
  const target = firstTarget()?.actor;
  const inCombat = !!game.combat?.started && game.combat.combatants.some(c => c.actorId === actor.id);
  const cost = inCombat ? 3 : 2;
  if (target?.id === actor.id) return ui.notifications.warn("An Empath cannot heal itself.");
  const r = await new Roll("1d6").evaluate();
  await applyDamage(actor, cost, { physical: false });
  const btn = target ? `<button type="button" data-card-action="heal" data-uuid="${target.uuid}" data-amount="${r.total}"><i class="fa-solid fa-heart"></i> Heal ${esc(target.name)} ${r.total}</button>` : "";
  const p = await new Roll("1d6").evaluate();
  return postCard(actor, { title: "Empathic Heal", rolls: [r, p], body: `<p>Heals <strong>${r.total}</strong> HP${target ? ` on ${esc(target.name)}` : ""}. The Empath takes ${cost}.</p>
    <p class="hint">Against ongoing poison: ${p.total} ${p.total >= 4 ? "stops it" : "does not stop it"} (4-6).</p><div class="card-buttons">${btn}</div>` });
}
async function empathicHurt(actor) {
  const t = firstTarget()?.actor;
  const [r1, r2] = await opposed(actor, "con", "con", { target: t, label: "Empathic Hurt", note: "Success: the foe takes damage equal to the Empath's CON Base Bonus, and the Empath heals 1 HP. Not a physical attack." });
  if (t && r2 && r1.total > r2.total) {
    const dmg = actor.system.traits.con.bonus;
    if (dmg > 0) {
      await applyDamage(t, dmg, { physical: false });
      await applyDamage(actor, 1, { heal: true });
    } else ui.notifications.info("CON Base Bonus is 0: no damage, so no healing.");
  }
}
async function restoreToLife(actor) {
  const opts = C.RESTORE_DV.map(d => `<option value="${d.dv}">${d.label} (DV ${d.dv})</option>`).join("");
  const dv = await foundry.applications.api.DialogV2.prompt({ window: { title: "Restore to Life" }, rejectClose: false,
    content: `<div class="bnb-dialog"><p>The body must be intact. Once every five minutes; the Empath takes damage equal to the DV each attempt.</p><label class="row"><span>Time dead</span><select name="dv">${opts}</select></label></div>`,
    ok: { label: "Attempt", callback: (ev, btn) => Number(new foundry.applications.ux.FormDataExtended(btn.form).object.dv) } });
  if (!dv) return;
  const res = await skillCheck(actor, "con", { dv, fast: true, label: "Restore to Life" });
  await applyDamage(actor, dv, { physical: false });
  if (res?.ok) await postCard(actor, { title: "Restore to Life", body: "<p>The rabbit returns with 1 HP. Permanent injuries and diseases remain.</p>" });
}
async function trance(actor) {
  const s = actor.system;
  const left = s.dailyMax.trance - s.daily.trance;
  const words = await foundry.applications.api.DialogV2.prompt({ window: { title: "Trance" }, rejectClose: false,
    content: `<div class="bnb-dialog"><p>Words left today: <strong>${left}</strong> (MYS Rating ${s.dailyMax.trance}). Ten minutes of stillness; a disturbance still spends the words.</p>
      <label class="row"><span>Question</span><input type="text" name="q"></label></div>`,
    ok: { label: "Enter trance", callback: (ev, btn) => String(new foundry.applications.ux.FormDataExtended(btn.form).object.q ?? "").trim() } });
  if (!words) return;
  const n = words.split(/\s+/).filter(Boolean).length;
  if (n > left) return ui.notifications.warn(`That question is ${n} words; ${left} left today.`);
  await actor.update({ "system.daily.trance": s.daily.trance + n });
  await postCard(actor, { title: "Trance", body: `<p>“${esc(words)}” (${n} word${n > 1 ? "s" : ""}). The answer comes in the same number of words.</p>` });
  const r = rating(actor, "mys");
  const roll = await new Roll(`1d6 + ${r}`).evaluate();
  return postCard(actor, { title: `Trance roll: ${esc(actor.name)}`, whisperGM: true, rolls: [roll],
    body: `<div class="check-line"><span class="total">${roll.total}</span><span class="vs">vs your DV</span></div><p class="hint">1d6 (${dieFace(roll)}) ${signed(r)} MYS. Above the DV: a true vision. Otherwise: an obscure false one.</p>` });
}
async function temptFate(actor) {
  const dv = await foundry.applications.api.DialogV2.prompt({ window: { title: "Tempt Fate" }, rejectClose: false,
    content: `<div class="bnb-dialog"><p>The GM sets the DV and tells you before the attempt. MYS Rating is compared with it (no die). Failure brings backlash.</p><label class="row"><span>DV</span><input type="number" name="dv" value="4"></label></div>`,
    ok: { label: "Tempt Fate", callback: (ev, btn) => Number(new foundry.applications.ux.FormDataExtended(btn.form).object.dv) } });
  if (dv == null) return;
  await actor.update({ "system.daily.tempt": actor.system.daily.tempt + 1 });
  const r = rating(actor, "mys");
  // The rule compares MYS Rating with the DV; "exceeds" follows the general skill check rule.
  const ok = r > dv;
  await postCard(actor, { title: "Tempt Fate", body: `<div class="check-line"><span class="total ${ok ? "good" : "bad"}">${r}</span><span class="vs">MYS Rating vs DV ${dv}</span><span class="verdict ${ok ? "good" : "bad"}">${ok ? "Fate bends" : "Backlash"}</span></div>` });
}
async function evaluate(actor) {
  const t = firstTarget()?.actor;
  if (!t) return ui.notifications.warn("Target one opponent to evaluate.");
  const s = t.system;
  const body = `<p>${esc(t.name)}: STR ${rating(t, "str")}, SPD ${rating(t, "spd")}, AGI ${rating(t, "agi")}; HP ${s.hp.value} of ${s.hp.max}${s.age ? `; age class ${esc(s.age)}` : ""}.</p>`;
  await postCard(actor, { title: "Evaluate Opponent", body });
}

/* ------------------------------------------------------------------ */
/*  Herbs                                                              */
/* ------------------------------------------------------------------ */
export async function useHerb(actor, item) {
  const s = item.system;
  if (s.quantity <= 0) return ui.notifications.warn(`No ${item.name} left.`);
  const target = firstTarget()?.actor ?? null;
  const rolls = [];
  let body = `<p><strong>${esc(s.delivery || "Use")}</strong>: ${esc(s.effect)}</p>`;
  if (!s.prepared) body += `<p class="hint">Not marked as prepared: an unprepared herb has no herbal effect.</p>`;
  const buttons = [];
  if (s.formula && s.kind !== "none") {
    const r = await new Roll(s.formula, { sml: s.preparerSml }).evaluate();
    rolls.push(r);
    body += `<p>${s.kind === "heal" ? "Healing" : "Damage"}: <strong>${r.total}</strong> <span class="hint">(${esc(s.formula)}${/@sml/.test(s.formula) ? `, preparer's SML ${s.preparerSml}` : ""})</span></p>`;
    const who = target ?? actor;
    buttons.push(`<button type="button" data-card-action="${s.kind === "heal" ? "heal" : "herbdamage"}" data-uuid="${who.uuid}" data-amount="${r.total}"><i class="fa-solid fa-leaf"></i> ${s.kind === "heal" ? "Heal" : "Apply"} ${r.total} ${s.kind === "heal" ? "to" : "on"} ${esc(who.name)}</button>`);
  }
  if (buttons.length) body += `<div class="card-buttons">${buttons.join("")}</div>`;
  await item.update({ "system.quantity": s.quantity - 1 });
  return postCard(actor, { title: esc(item.name), flavor: `${esc(s.effectClass)} herb · ${esc(s.trait)} · ${esc(s.clarity)} ${esc(s.quality)} ${esc(s.tone)}`, body, rolls });
}
