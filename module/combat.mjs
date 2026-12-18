/**
 * Battleboard combat (pp.56-62): Attack and Defend dice, Attack Score vs Defense Score,
 * core damage, critical hits and handicaps.
 */
import * as C from "./config.mjs";
import { rating, firstTarget, postCard, updateAs } from "./rolls.mjs";
const { SYSTEM_ID } = C;
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const signed = n => (n > 0 ? `+${n}` : n < 0 ? `${n}` : "+0");

/* ------------------------------------------------------------------ */
/*  Attack and Defend dice                                             */
/* ------------------------------------------------------------------ */
/** Roll 2d6 and place one in Attack and one in Defend. prefer: "attack" | "defend" | null (ask). */
export async function rollCombatDice(actor, { prefer = null } = {}) {
  const roll = await new Roll("2d6").evaluate();
  const [a, b] = roll.dice[0].results.map(r => r.result);
  const hi = Math.max(a, b), lo = Math.min(a, b);
  if (!prefer && hi !== lo) {
    prefer = await foundry.applications.api.DialogV2.wait({
      window: { title: `${actor.name}: Attack and Defend dice` }, rejectClose: false,
      content: `<div class="bnb-dialog"><p>You rolled <strong>${a}</strong> and <strong>${b}</strong>. Where does the higher die go?</p></div>`,
      buttons: [
        { action: "attack", label: `Attack ${hi} / Defend ${lo}`, icon: "fa-solid fa-paw" },
        { action: "defend", label: `Attack ${lo} / Defend ${hi}`, icon: "fa-solid fa-shield", default: true }
      ]
    });
    if (!prefer) prefer = "defend";
  }
  prefer ??= "defend";
  const attack = prefer === "attack" ? hi : lo, defend = prefer === "attack" ? lo : hi;
  await updateAs(actor.uuid, { "system.combat.attack": attack, "system.combat.defend": defend, "system.combat.rolled": true });
  await postCard(actor, { title: "Attack and Defend dice", rolls: [roll], body: `<div class="dice-pair"><span>Attack <strong>${attack}</strong></span><span>Defend <strong>${defend}</strong></span></div>` });
  return { attack, defend };
}

/** Start of a combatant's turn: Vulnerable markers clear, and the dice are rerolled on first use. */
export async function startTurn(actor) {
  if (!actor) return;
  await actor.update({ "system.combat.vulnerable": 0, "system.combat.rolled": false, "system.combat.attack": 0, "system.combat.defend": 0 });
  if (actor.statuses?.has("vulnerable")) await actor.toggleStatusEffect?.("vulnerable", { active: false });
}

async function addVulnerable(actor, n = 1) {
  const cur = actor.system.combat.vulnerable ?? 0;
  await updateAs(actor.uuid, { "system.combat.vulnerable": cur + n });
  if (!actor.statuses?.has("vulnerable")) await setStatus(actor.uuid, "vulnerable");
}

/* ------------------------------------------------------------------ */
/*  Tactics available to an actor                                      */
/* ------------------------------------------------------------------ */
const CREATURE_ATTACKS = {
  pounce: { label: "Pounce", code: "K", note: "Leaping attack at a foe ahead or one hex beyond. Damage = CON Rating; stun on 6.", dmg: "con", chance: 6, effect: "stunned" },
  shake: { label: "Shake", code: "B", note: "Dogs, the round after a successful Bite: double damage.", mult: 2 },
  napeBite: { label: "Nape Bite", code: "B", note: "From the rear only: automatic Hold; then extra damage each round until the victim escapes (1d6 + AGI vs 1d6 + STR) or the attacker loses half its HP.", effect: "held", auto: true },
  napeBite2: { label: "Nape Bite (Cougar, x2)", code: "B", note: "From the rear only: core damage x2 and automatic Hold; then 2d6 each round.", mult: 2, effect: "held", auto: true },
  doubleClaw: { label: "Double Claw (cats)", code: "C", note: "No move before or after: double core damage.", mult: 2 },
  hoofKick: { label: "Hoof-Kick", code: "K", note: "Any adjacent hex except straight ahead. Stun on 4-6.", chance: 4, effect: "stunned" },
  stomp: { label: "Stomp", code: "C", note: "Core damage +2 and a chance of Critical (6).", plus: 2, chance: 6, crit: true },
  butt: { label: "Butt", code: "B", note: "Straight ahead, up to two hexes with an intrinsic move. Confuse on 6.", chance: 6, effect: "confused" },
  hornGore: { label: "Horn Gore", code: "B", note: "Bulls and Bison: core damage +1 and a chance of Critical (6). Other hoofers: no +1.", plus: 1, chance: 6, crit: true },
  tuskGore: { label: "Tusk Gore", code: "B", note: "Five front hexes; always rolls on the Critical table. -2 MP on the next move.", crit: true, alwaysCrit: true },
  tailSlap: { label: "Tail-Slap", code: "K", note: "Like a Kick, any hex except straight ahead. Stun on 5-6.", chance: 5, effect: "stunned" },
  skewer: { label: "Skewer", code: "B", note: "Core damage and the target is Held. Not against armored targets.", effect: "held", auto: true },
  peckEyes: { label: "Peck Eyes", code: "B", note: "Against a disabled target facing the attacker: each success blinds one eye (Eye injury). Lowers the Defend die by one.", eyes: true },
  poisonBite: { label: "Poisonous Bite", code: "B", note: "Core damage and venom: hourly damage for six hours by species; a resistance check reduces it.", effect: "poisoned" },
  constrict: { label: "Constrict", code: "B", note: "After a successful Bite: 1d6 + STR vs the prey's 1d6 + CON; if higher, the prey's heart stops and it dies unless freed within two rounds.", effect: "held" },
  rend: { label: "Rend", code: "C", note: "Brute's raking attack (see the Bestiary entry)." },
  pawSwipe: { label: "Paw Swipe", code: "C", note: "Bear's swipe (see the Bestiary entry)." },
  aerial: { label: "Aerial Attack", code: "C", note: "Raptor strike from the air (see the Pursuit rules for the swoop)." }
};
const ATTACK_MATCH = [
  [/pounce/i, "pounce"], [/shake/i, "shake"], [/nape bite \(x2/i, "napeBite2"], [/nape bite/i, "napeBite"], [/hoof-kick/i, "hoofKick"],
  [/stomp/i, "stomp"], [/\bbutt\b/i, "butt"], [/horn gore/i, "hornGore"], [/tusk gore/i, "tuskGore"], [/tail-slap/i, "tailSlap"],
  [/skewer/i, "skewer"], [/peck eyes/i, "peckEyes"], [/poisonous bite/i, "poisonBite"], [/constrict/i, "constrict"], [/rend/i, "rend"],
  [/paw swipe/i, "pawSwipe"], [/aerial attack/i, "aerial"]
];

export function tacticsFor(actor) {
  const list = [];
  const base = ["claw", "bite", "kick"];
  let allowed = base;
  if (actor.type === "creature") {
    const al = actor.system.attackList;
    allowed = base.filter(k => al.includes(k));
  }
  if (actor.type === "character" && actor.system.profession === "trader") allowed = allowed.filter(k => k !== "bite");
  for (const k of allowed) for (const [ok, o] of Object.entries(C.TACTICS[k].options)) list.push({ key: `${k}.${ok}`, label: o.label === C.TACTICS[k].label ? `${o.label} [${C.TACTICS[k].code}]` : `${C.TACTICS[k].label}: ${o.label}`, group: "Regular" });
  if (actor.type === "character") {
    const s = actor.system, lvl = s.primaryLevel, p = s.profession;
    if (p === "fighter") {
      list.push({ key: "rip", label: "Rip [K] (target Held)", group: "Special" });
      if (lvl >= 6) for (const k of ["claw", "bite", "kick"]) list.push({ key: `killing.${k}`, label: `Killing Blow: ${C.TACTICS[k].label}`, group: "Special" });
    }
  } else {
    const sp = actor.system.special ?? "";
    for (const [rx, k] of ATTACK_MATCH) if (rx.test(sp) && !list.some(x => x.key === `x.${k}`)) list.push({ key: `x.${k}`, label: CREATURE_ATTACKS[k].label, group: "Special" });
    if (list.some(x => x.key === "x.napeBite2")) list.splice(list.findIndex(x => x.key === "x.napeBite"), 1);
    if (/\bcat\b|bobcat|lynx|ocelot|cougar/i.test(actor.name)) list.push({ key: "x.doubleClaw", label: CREATURE_ATTACKS.doubleClaw.label, group: "Special" });
  }
  return list;
}

function describe(key) {
  const [a, b] = key.split(".");
  if (C.TACTICS[a]) { const o = C.TACTICS[a].options[b]; return { base: a, opt: o, code: C.TACTICS[a].code, label: o.label, note: o.note ?? "" }; }
  if (a === "rip") return { base: "kick", opt: { crit: true, autoCrit: true }, code: "K", label: "Rip", note: "Target must be Held. Core damage plus an automatic Critical Hit roll." };
  if (a === "killing") return { base: b, opt: { mult: 2, killing: true }, code: C.TACTICS[b].code, label: `Killing Blow (${C.TACTICS[b].label})`, note: "Double damage. On a miss the Fighter is Vulnerable." };
  if (a === "x") { const o = CREATURE_ATTACKS[b]; return { base: o.code === "K" ? "kick" : o.code === "C" ? "claw" : "bite", opt: o, code: o.code, label: o.label, note: o.note }; }
  return null;
}

/* ------------------------------------------------------------------ */
/*  Attack                                                             */
/* ------------------------------------------------------------------ */
export async function attack(actor, { tactic = null, fast = false } = {}) {
  const tok = firstTarget();
  const target = tok?.actor ?? null;
  if (!target && !game.settings.get(SYSTEM_ID, "untargetedAttacks")) return ui.notifications.warn("Target the opponent first (T while hovering a token).");
  const foe = target?.name ?? "the defender";
  if (target && target === actor) return ui.notifications.warn("You cannot attack yourself.");
  const list = tacticsFor(actor);
  tactic ??= actor.system.combat.tactic;
  if (!list.some(t => t.key === tactic)) tactic = list[0]?.key ?? "claw.ps";
  let opts = { tactic, behind: false, mod: 0, first: false, table: "front" };
  if (!fast) {
    const groups = ["Regular", "Special"].map(g => {
      const items = list.filter(t => t.group === g);
      return items.length ? `<optgroup label="${g}">${items.map(t => `<option value="${t.key}" ${t.key === tactic ? "selected" : ""}>${esc(t.label)}</option>`).join("")}</optgroup>` : "";
    }).join("");
    const res = await foundry.applications.api.DialogV2.prompt({
      window: { title: `${actor.name} attacks ${target ? target.name : "(no target)"}` }, rejectClose: false, position: { width: 460 },
      content: `<div class="bnb-dialog">
        <label class="row"><span>Tactic</span><select name="tactic">${groups}</select></label>
        <label class="row check"><input type="checkbox" name="behind"> Attacking from behind the target (+1 AS, rear Critical table)</label>
        <label class="row check"><input type="checkbox" name="first"> First of two attacks (Double Attack, Box, Double Bite): keep the Attack die less 2</label>
        <label class="row"><span>Other AS modifier</span><input type="number" name="mod" value="0"></label>
        <p class="hint">AS = Attack die + AGI Rating; DS = Defend die + SPD Rating + defensive tactic. The attack hits on a tie.${target ? "" : " No token is targeted: the card gives the AS and damage, and the GM compares the AS with the defender's DS."}</p></div>`,
      ok: { label: "Attack", callback: (ev, btn) => new foundry.applications.ux.FormDataExtended(btn.form).object }
    });
    if (!res) return;
    opts = { tactic: res.tactic, behind: !!res.behind, mod: Number(res.mod) || 0, first: !!res.first };
  }
  opts.table = opts.behind ? "rear" : "front";
  const d = describe(opts.tactic);
  if (!d) return;
  if (actor.isOwner) await actor.update({ "system.combat.tactic": opts.tactic });

  // Attack die
  let A = actor.system.combat;
  if (!A.rolled) { await rollCombatDice(actor, { prefer: fast ? "attack" : null }); A = actor.system.combat; }
  if (A.attack <= 0) return ui.notifications.warn(`${actor.name} has no Attack die left this round.`);
  A = { ...A }; // snapshot: the update below changes the live data
  // Defend die
  let D = { ...(target?.system.combat ?? { defend: 0, defensive: "none", vulnerable: 0, rolled: true }) };
  let defNote = "";
  if (target && !D.rolled) {
    const r = await new Roll("2d6").evaluate();
    const [x, y] = r.dice[0].results.map(z => z.result);
    const hi = Math.max(x, y), lo = Math.min(x, y);
    D = { ...D, attack: lo, defend: hi };
    await updateAs(target.uuid, { "system.combat.attack": lo, "system.combat.defend": hi, "system.combat.rolled": true });
    defNote = `${esc(target.name)} rolls its dice on being attacked (${x}, ${y}); the higher goes to Defend.`;
  }

  const held = actor.statuses?.has("held") ? -2 : 0;
  const agi = rating(actor, "agi");
  const vuln = target ? (D.vulnerable ?? 0) + (C.DEFENSIVE[D.defensive]?.vulnerable ?? 0) : 0;
  const vulnBonus = game.settings.get(SYSTEM_ID, "vulnerableBonus");
  const AS = A.attack + agi + (opts.behind ? 1 : 0) + vuln * vulnBonus + held + opts.mod;
  const shock = target?.statuses?.has("shock");
  const defTactic = C.DEFENSIVE[D.defensive] ?? C.DEFENSIVE.none;
  const dsBonus = target?.type === "creature" ? (target.system.dsBonus ?? 0) : 0;
  const DS = !target ? null : shock ? 0 : D.defend + rating(target, "spd") + defTactic.ds + dsBonus;
  // Without a target the hit is unknown: damage is rolled and the GM compares the AS with the defender's DS.
  const hit = target ? AS >= DS : null;

  // Spend dice: attacker's Attack die; target's Defend die drops by one.
  await updateAs(actor.uuid, { "system.combat.attack": opts.first ? Math.max(0, A.attack - 2) : 0 });
  if (target) await updateAs(target.uuid, { "system.combat.defend": Math.max(0, D.defend - 1) });

  const asParts = [`Attack die ${A.attack}`, `AGI ${signed(agi)}`, opts.behind ? "behind +1" : "", vuln ? `Vulnerable ×${vuln} ${signed(vuln * vulnBonus)}` : "", held ? "Held -2" : "", opts.mod ? `mod ${signed(opts.mod)}` : ""].filter(Boolean).join(", ");
  const dsParts = !target ? "" : shock ? "In Shock: DS 0" : [`Defend die ${D.defend}`, `SPD ${signed(rating(target, "spd"))}`, defTactic.ds ? `${defTactic.label}` : "", dsBonus ? `shell ${signed(dsBonus)}` : ""].filter(Boolean).join(", ");
  let body = target
    ? `<div class="opposed"><div><span class="who">${esc(actor.name)}</span><span class="total">${AS}</span><span class="hint">AS: ${asParts}</span></div>
    <div class="vs">vs</div><div><span class="who">${esc(target.name)}</span><span class="total">${DS}</span><span class="hint">DS: ${dsParts}</span></div></div>
    <p class="verdict ${hit ? "good" : "bad"}">${hit ? "Hit" : "Miss"}</p>`
    : `<div class="check-line"><span class="total">${AS}</span><span class="vs">Attack Score vs the defender's DS</span></div>
    <p class="hint">AS: ${asParts}. Hits if the AS is at least the defender's Defend die + SPD Rating + defensive tactic${game.settings.get(SYSTEM_ID, "vulnerableBonus") ? ` (+${vulnBonus} per Vulnerable marker on the defender)` : ""}. Lower the defender's Defend die by one.</p>
    <p class="verdict">If it hits:</p>`;
  if (defNote) body += `<p class="hint">${defNote}</p>`;
  const rolls = [];
  const buttons = [];
  const o = d.opt ?? {};

  if (hit !== false) {
    // Damage
    const str = rating(actor, "str");
    let dmgRoll = null, dmg = 0, dmgText = "";
    if (o.damage === "cuff") { dmg = 1; dmgText = "Cuff: 1 point (non-hostile)."; }
    else if (o.dmg === "con") { dmg = Math.max(0, rating(actor, "con")); dmgText = `Pounce: CON Rating ${dmg}.`; }
    else {
      dmgRoll = await new Roll(`1d6 + ${str}`).evaluate(); rolls.push(dmgRoll);
      dmg = dmgRoll.total + (o.plus ?? 0);
      let mult = o.mult ?? 1;
      if (actor.type === "character" && actor.system.profession === "trader" && d.base === "claw" && actor.system.traits.sml.level >= 3) mult *= 2;
      dmg = Math.max(0, dmg) * mult;
      dmgText = `Core damage 1d6 (${dmgRoll.dice[0].results[0].result}) ${signed(str)} STR${o.plus ? ` +${o.plus}` : ""}${mult > 1 ? ` ×${mult}` : ""} = <strong>${dmg}</strong>.`;
    }
    const baseDmg = dmg;
    // Extra effect chance
    let crit = !!o.autoCrit || !!o.alwaysCrit;
    if (o.chance && !o.auto) {
      const c = await new Roll("1d6").evaluate(); rolls.push(c);
      const ok = c.total >= o.chance;
      body += `<p class="hint">Extra effect roll: ${c.total} (needs ${o.chance}+): ${ok ? "yes" : "no"}.</p>`;
      if (ok) {
        if (o.crit) crit = true;
        if (o.effect) buttons.push(statusButton(target, o.effect));
        if (d.label === "Push Back") body += "<p>The target is pushed one hex away.</p>";
        if (d.label === "Hop Forward") body += "<p>The attacker hops one hex away from the target.</p>";
      }
    } else if (o.effect) buttons.push(statusButton(target, o.effect));
    if (o.eyes) buttons.push(injuryButton(target, "eye", true));
    // Critical hit
    if (crit) {
      const table = o.dmg === "nonphysical" ? "nonphysical" : opts.table;
      const cr = await new Roll(`1d6 + ${str}`).evaluate(); rolls.push(cr);
      const res = C.critResult(cr.total, table);
      let critText = `Critical (${table === "rear" ? "rear" : "front"} table): ${cr.total} → ${res.text}`;
      if (res.bonus) dmg += res.bonus;
      if (res.bonusDie) { const b = await new Roll("1d6").evaluate(); rolls.push(b); dmg += b.total; critText += ` (${b.total})`; }
      if (res.special && o.special === "Bleeding") { buttons.push(statusButton(target, "bleeding")); critText += ": Bleeding"; }
      else if (res.special && o.special === "Vulnerable") { buttons.push(`<button type="button" data-card-action="vulnerable" ${who(target)}><i class="fa-solid fa-person-falling"></i> ${esc(target?.name ?? "Selected")}: Vulnerable</button>`); critText += ": defender Vulnerable"; }
      else if (res.special) { dmg += 1; critText += ": +1 damage"; }
      if (res.injury) {
        const l = await new Roll("1d6").evaluate(); rolls.push(l);
        const loc = C.injuryLocation(l.total, table);
        critText += `: ${C.INJURIES[loc].label} (${l.total}), ${C.TRAIT_ABBR[C.INJURIES[loc].trait]} Rating -1`;
        buttons.push(injuryButton(target, loc, res.permanent));
      }
      body += `<p class="crit">${critText}</p>`;
    }
    body += `<p>${dmgText}${dmg !== baseDmg ? ` With the critical: <strong>${dmg}</strong>.` : ""}</p>`;
    buttons.unshift(`<button type="button" data-card-action="damage" ${who(target)} data-amount="${dmg}"><i class="fa-solid fa-burst"></i> Apply ${dmg} to ${esc(target?.name ?? "selected tokens")}</button>`);
    if (!target && o.killing) body += "<p class=\"hint\">If the Killing Blow misses, the Fighter is Vulnerable until its next turn.</p>";
  } else if (o.killing) {
    await addVulnerable(actor, 1);
    body += "<p class=\"hint\">Killing Blow missed: the Fighter is Vulnerable until its next turn.</p>";
  }
  if (o.vulnerable) { await addVulnerable(actor, 1); body += `<p class="hint">${esc(actor.name)} is Vulnerable after this tactic.</p>`; }
  if (d.note) body += `<p class="hint">${esc(d.note)}</p>`;
  if (buttons.length) body += `<div class="card-buttons">${buttons.join("")}</div>`;
  await postCard(actor, { title: `${esc(d.label)} [${d.code}]${target ? ` → ${esc(target.name)}` : ""}`, body, rolls });
}

/** Card buttons act on the target, or on the tokens the clicking user has selected when there was no target. */
function who(target) { return target ? `data-uuid="${target.uuid}"` : `data-selected="1"`; }
function statusButton(target, id) {
  const h = C.HANDICAPS.find(x => x.id === id);
  return `<button type="button" data-card-action="status" ${who(target)} data-status="${id}"><i class="fa-solid fa-circle-exclamation"></i> ${esc(target?.name ?? "Selected")}: ${esc(h?.name ?? id)}</button>`;
}
function injuryButton(target, loc, permanent) {
  return `<button type="button" data-card-action="injury" ${who(target)} data-location="${loc}" data-permanent="${permanent ? 1 : 0}"><i class="fa-solid fa-bandage"></i> ${permanent ? "Permanent" : "Temporary"} ${esc(C.INJURIES[loc].label)} injury</button>`;
}

export async function addInjury(uuid, location, permanent) {
  const actor = await fromUuid(uuid);
  if (!actor) return;
  if (actor.type !== "character") return ui.notifications.info(`${actor.name}: ${permanent ? "permanent" : "temporary"} ${C.INJURIES[location].label} injury (${C.INJURIES[location].trait.toUpperCase()} -1). Adjust its sheet by hand.`);
  const list = foundry.utils.deepClone(actor._source.system.injuries ?? []);
  let note = "";
  if (!permanent) { const r = await new Roll("1d6").evaluate(); note = `Heals after ${r.total} days`; }
  list.push({ location, permanent: !!permanent, note });
  await updateAs(uuid, { "system.injuries": list });
}
export async function setStatus(uuid, id) {
  const actor = await fromUuid(uuid);
  if (!actor) return;
  if (actor.isOwner) return actor.toggleStatusEffect(id, { active: true });
  if (!game.users.activeGM) return ui.notifications.warn("No GM is connected to add that handicap.");
  game.socket.emit(`system.${SYSTEM_ID}`, { op: "status", uuid, id });
}
export async function markVulnerable(uuid) {
  const actor = await fromUuid(uuid);
  if (actor) await addVulnerable(actor, 1);
}
