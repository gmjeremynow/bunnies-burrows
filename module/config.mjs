/**
 * Rules tables for Bunnies & Burrows (Frog God Games, 2018).
 * Page numbers are the printed page numbers of the rulebook.
 */
export const SYSTEM_ID = "bunnies-burrows";

export const TRAITS = ["str", "spd", "int", "agi", "con", "mys", "sml", "cha"];
export const TRAIT_LABELS = {
  str: "Strength", spd: "Speed", int: "Intelligence", agi: "Agility",
  con: "Constitution", mys: "Mysticism", sml: "Smell", cha: "Charisma"
};
export const TRAIT_ABBR = Object.fromEntries(TRAITS.map(k => [k, k.toUpperCase()]));
/** What each rating is used for (character cards). */
export const TRAIT_USES = {
  str: "Damage, jumping, carrying",
  spd: "Defense, initiative, movement, climbing, swimming",
  int: "Spotting predators, traps and pests; freeing trapped friends",
  agi: "Attack, carrying in fur, disarming traps, constructions",
  con: "Hit points, resisting disease and poison",
  mys: "Shock saves, sensing danger, detecting lies",
  sml: "Food, herbs, scent marks, tracking",
  cha: "Languages, persuasion, stories"
};

/** Base bonus and maximum level for a trait value (p.6). */
export function traitBand(value) {
  const v = Number(value) || 0;
  if (v >= 18) return { bonus: 3, max: 8 };
  if (v >= 16) return { bonus: 2, max: 7 };
  if (v >= 13) return { bonus: 1, max: 6 };
  if (v >= 7) return { bonus: 0, max: 5 };
  return { bonus: 0, max: 4 };
}

/** Difficulty ladder (p.27). A check succeeds when 1d6 + rating exceeds the DV. */
export const DV_LADDER = [
  { dv: 2, label: "Trivial" }, { dv: 4, label: "Easy" }, { dv: 6, label: "Moderate" },
  { dv: 8, label: "Hard" }, { dv: 10, label: "Expert" }, { dv: 12, label: "Virtuoso" }
];

/* ------------------------------------------------------------------ */
/*  Species (p.19)                                                     */
/* ------------------------------------------------------------------ */
// dice: number of d6 rolled for each trait, in order STR SPD INT AGI CON MYS SML CHA
export const SPECIES = {
  rabbit:     { label: "Rabbit",     dice: [3, 3, 3, 3, 3, 3, 3, 3], hp: [8, 5],  language: "rabbits",  profession: null,       climb: "", dig: "" },
  raccoon:    { label: "Raccoon",    dice: [4, 3, 3, 3, 3, 2, 3, 2], hp: [15, 7], language: "ramblers", profession: "bandit",   climb: "Can climb trees", dig: "Good digger" },
  jackrabbit: { label: "Jackrabbit", dice: [3, 4, 3, 2, 3, 3, 2, 3], hp: [8, 5],  language: "rabbits",  profession: "herald",   climb: "Cannot climb trees", dig: "Good digger" },
  chipmunk:   { label: "Chipmunk",   dice: [2, 3, 4, 3, 2, 3, 3, 3], hp: [5, 3],  language: "chatters", profession: "spy",      climb: "Climbs trees, including canopy", dig: "Weak digger" },
  skunk:      { label: "Skunk",      dice: [3, 3, 3, 4, 3, 3, 2, 2], hp: [10, 6], language: "weasels",  profession: "burglar",  climb: "Cannot climb trees", dig: "Good digger" },
  porcupine:  { label: "Porcupine",  dice: [3, 2, 3, 2, 4, 3, 3, 3], hp: [18, 8], language: "nibblers", profession: "guardian", climb: "Climbs any tree trunk without a check", dig: "Weak digger" },
  opossum:    { label: "Opossum",    dice: [3, 2, 2, 3, 3, 4, 3, 3], hp: [10, 6], language: "grubbers", profession: "shaman",   climb: "Can climb trees", dig: "Good digger" },
  armadillo:  { label: "Armadillo",  dice: [2, 3, 2, 3, 3, 3, 4, 3], hp: [10, 6], language: "grubbers", profession: "trader",   climb: "Cannot climb trees", dig: "Exceptional digger" },
  squirrel:   { label: "Gray Squirrel", dice: [3, 3, 3, 3, 2, 2, 3, 4], hp: [6, 4], language: "chatters", profession: "grifter", climb: "Climbs trees, including canopy", dig: "Weak digger" }
};
// The species table prints "d6" for the squirrel's STR, but the Grifter text (p.25) says only CON and MYS are 2d6
// and the other traits are 3d6, so STR is 3d6 here.

/* ------------------------------------------------------------------ */
/*  Professions and special abilities (pp.8-25)                        */
/* ------------------------------------------------------------------ */
// when: pursuit | combat | general.  roll: an opposed or DV check the sheet can make.
//   roll.self: trait used by the character; roll.vs: target trait (opposed) or roll.dv: fixed DV
//   uses: key in system.daily that is spent
export const PROFESSIONS = {
  fighter: { label: "Fighter", primary: "str", species: "rabbit", abilities: [
    { name: "Vault (Minor obstacles)", level: 1, when: "pursuit", text: "Leap over a Minor obstacle and keep running; advances 2 hexes for 1 movement point. One tactical use." },
    { name: "Rip", level: 1, when: "combat", text: "Against a foe you are Holding (after a Bite and Hold), rake with the hind legs: core damage plus an automatic Critical Hit roll.", attack: "rip" },
    { name: "Vault (Major obstacles)", level: 3, when: "pursuit", text: "Vault also clears Major obstacles." },
    { name: "Double Attack", level: 3, when: "combat", text: "Make a second attack of the same type in place of the move. Second attack uses the Attack die less 2; if it falls to 0 there is no second attack.", attack: "double" },
    { name: "Killing Blow", level: 6, when: "combat", text: "One Claw, Kick or Bite for double damage. If it misses, no damage and you are Vulnerable until your next turn. Cannot be combined with Double Attack.", attack: "killing" }
  ]},
  runner: { label: "Runner", primary: "spd", species: "rabbit", abilities: [
    { name: "Combo", level: 1, when: "pursuit", text: "Combine any two basic pursuit tactics in one maneuver for one tactical use." },
    { name: "Speed Burst", level: 1, when: "combat", text: "Take an extra full move at any time, even outside your turn. Costs 1 HP.", cost: 1 },
    { name: "Dodge and Attack", level: 3, when: "combat", text: "Attack and Dodge together. A hit raises your Defend die by 1 (max 6); a miss lowers it by 1." },
    { name: "Intercept", level: 6, when: "combat", text: "Run into a friend's hex as they are attacked and take the attack yourself, defending with 1d6 + SPD.", roll: { self: "spd", vs: "agi" } }
  ]},
  scout: { label: "Scout", primary: "int", species: "rabbit", abilities: [
    { name: "Flash Tail", level: 1, when: "pursuit", text: "As the Target entering an obstacle, flash the tail: the Pursuer loses track and must switch targets or stop a full round. One tactical use." },
    { name: "Keen Spotting", level: 1, when: "general", text: "Use INT Rating (not Base Bonus) for passive spotting of ordinary predators, trap clues and pests. An active examination always finds pests. Add INT Base Bonus to SML Rating when reading scent marks." },
    { name: "Evaluate Opponent", level: 1, when: "combat", text: "Spend a combat action to learn one foe's STR, SPD and AGI Ratings, current HP, and a predator's age class.", evaluate: true },
    { name: "Spot Stalkers and Cryptics", level: 3, when: "general", text: "Passive spotting also finds Stalker and Cryptic predators." },
    { name: "Understand Man-Things", level: 6, when: "general", text: "May try to work out the function of man-things." }
  ]},
  maverick: { label: "Maverick", primary: "agi", species: "rabbit", abilities: [
    { name: "Tumble", level: 1, when: "pursuit", text: "At the start of the round, tumble and dash off in any direction at full movement. One tactical use." },
    { name: "Deep Fur", level: 1, when: "general", text: "Carries small items in the fur up to AGI Rating." },
    { name: "Steal Item", level: 3, when: "combat", text: "In place of an attack, take a random item from a foe's fur. 1d6 + AGI vs 1d6 + INT. On a failure a 1 in 6 chance the item drops. Defense -2 for a round either way.", roll: { self: "agi", vs: "int" } },
    { name: "Three-Legged Carry", level: 3, when: "general", text: "Carry one extra mouth-sized item against the chest at half speed." },
    { name: "Grasp Man-Things", level: 6, when: "general", text: "Grip and use one-handed human tools with paws and mouth." }
  ]},
  empath: { label: "Empath", primary: "con", species: "rabbit", abilities: [
    { name: "Second Wind", level: 1, when: "pursuit", text: "Gain 2 extra hexes of movement (or give them to a fugitive in the same or an adjacent hex) for 1 HP. One tactical use.", cost: 1 },
    { name: "Empathic Heal", level: 1, when: "combat", text: "Heal an ally (not yourself) 1d6 HP automatically. Costs you 2 HP out of combat, 3 HP in combat. Also stops ongoing poison on 4-6.", heal: true },
    { name: "Hardy Healing", level: 1, when: "general", text: "Heal two HP per CON Rating per sleep; recover from poison and shock after one round." },
    { name: "Empathic Hurt", level: 3, when: "combat", text: "1d6 + CON vs adjacent foe's 1d6 + CON. On success the foe takes CON Base Bonus damage and you heal 1 HP. Not a physical attack.", roll: { self: "con", vs: "con" }, hurt: true },
    { name: "Restore to Life", level: 6, when: "general", text: "Return a Mostly Dead rabbit to 1 HP. 1d6 + CON vs DV by time dead; you take damage equal to the DV each try.", restore: true }
  ]},
  seer: { label: "Seer", primary: "mys", species: "rabbit", abilities: [
    { name: "Feign Disease", level: 1, when: "pursuit", text: "Act frightfully sick. A Pursuer that is not a carrion eater stops to investigate or switches target; if it investigates, MYS check vs its 1d6 + MYS. One tactical use.", roll: { self: "mys", vs: "mys" } },
    { name: "Trance", level: 1, when: "general", text: "Ten minutes of stillness for a vision. Words of question per day up to MYS Rating; the GM rolls 1d6 + MYS secretly.", uses: "trance", trance: true },
    { name: "Shock Resistance", level: 1, when: "general", text: "A Seer recovers from shock after one round." },
    { name: "Luck", level: 3, when: "general", text: "Give a reroll of any skill check (or a combat roll from an adjacent hex), up to MYS Rating times a day. The new roll stands.", uses: "luck" },
    { name: "Tempt Fate", level: 6, when: "general", text: "Once a day, try to change an event the party took part in: MYS Rating vs a DV the GM sets and tells you. Failure brings backlash.", uses: "tempt", tempt: true }
  ]},
  herbalist: { label: "Herbalist", primary: "sml", species: "rabbit", abilities: [
    { name: "Disperse Herb", level: 1, when: "pursuit", text: "Throw a dispersible prepared herb while running; it fills your hex and the 3 hexes behind you until your next turn. Uses a sprig; can be repeated." },
    { name: "Apply Herbs", level: 1, when: "combat", text: "Apply a contact herb to an ally automatically, or to a foe with an attack roll; throw area herbs two hexes ahead." },
    { name: "Advanced Preparation", level: 3, when: "general", text: "Prepare herbs that need more than one stage." },
    { name: "Remodel Herbs", level: 6, when: "general", text: "Change an herb's effect by adding preparations, or research new effects." }
  ]},
  storyteller: { label: "Storyteller", primary: "cha", species: "rabbit", abilities: [
    { name: "Encourage", level: 1, when: "pursuit", text: "Rabbits within 2 hexes (not yourself, not non-rabbits) move 2 extra hexes at once. One tactical use." },
    { name: "Many Tongues", level: 1, when: "general", text: "Learn two languages per point of CHA Rating." },
    { name: "Confuse", level: 3, when: "combat", text: "Call out a distraction: 1d6 + CHA vs a foe's 1d6 + INT. Success: it cannot attack next round. Failure: a random friend nearest it is confused instead.", roll: { self: "cha", vs: "int" } },
    { name: "Enthrall", level: 6, when: "general", text: "Out of combat, 1d6 + CHA vs 1d6 + INT (-2 per extra target). The enthralled follow you until hurt below half HP or until either sleeps. Must share a language.", roll: { self: "cha", vs: "int" } }
  ]},
  bandit: { label: "Bandit", primary: "str", species: "raccoon", abilities: [
    { name: "Intimidate", level: 1, when: "pursuit", text: "Within 2 hexes of the Pursuer, turn and snarl: it must stop beside you or switch targets. Standing your ground needs a STR check over its 1d6 + MYS.", roll: { self: "str", vs: "mys" } },
    { name: "Intruder Mode", level: 1, when: "general", text: "+2 to AGI Rating against man-thing obstacles (trash can lids, doggie doors). Declared in place of other activity." },
    { name: "Double Bite", level: 3, when: "combat", text: "Two Bites in place of attack and move; the second only if the first hits.", attack: "doubleBite" },
    { name: "Bipedal Carry", level: 6, when: "general", text: "Carry a large object or animal while walking upright." }
  ]},
  herald: { label: "Herald", primary: "spd", species: "jackrabbit", abilities: [
    { name: "Jump Kick (pursuit)", level: 1, when: "pursuit", text: "Kick back at an adjacent Pursuer behind you without slowing: 1d6 + AGI vs its 1d6 + SPD for normal damage, or feint to cut its next move by 2. No limit per pursuit.", roll: { self: "agi", vs: "spd" } },
    { name: "Dash Without Tiring", level: 1, when: "general", text: "Run at full speed out of combat indefinitely, without exhaustion or hunger." },
    { name: "Box", level: 3, when: "combat", text: "Two Claw or Cuff attacks; the second only if the first hits, with the Attack die less 2. No move after.", attack: "box" },
    { name: "Jump Kick (combat)", level: 6, when: "combat", text: "Against a foe two hexes ahead: hop one hex closer and Kick. Miss: Vulnerable until your next turn.", attack: "jumpKick" }
  ]},
  spy: { label: "Spy", primary: "int", species: "chipmunk", abilities: [
    { name: "Quick Conceal", level: 1, when: "pursuit", text: "Dart into an obstacle within two hexes and freeze. In a Minor obstacle, INT check vs the predator's 1d6 + INT each round it is near; in a Major one, never found.", roll: { self: "int", vs: "int" } },
    { name: "Automatic Stealth", level: 1, when: "general", text: "Moves stealthily at full speed with no check. Two extra small items in cheek pouches." },
    { name: "Facing Change Bonus", level: 1, when: "combat", text: "Free facing change at the start or end of movement; turn in intermediate hexes for 1 extra MP each." },
    { name: "Double Jump", level: 3, when: "combat", text: "Replace action and move with two full moves with a facing change between. End in a bush or tree and you are hidden." },
    { name: "Find Hidden Entry", level: 6, when: "general", text: "Automatically find hidden entries such as tunnel plugs or camouflaged burrows." }
  ]},
  burglar: { label: "Burglar", primary: "agi", species: "skunk", abilities: [
    { name: "Spray", level: 1, when: "pursuit", text: "Spray backward while running: a Pursuer in or entering that hex next round loses 3 speed for a round. Once per pursuit." },
    { name: "Manipulation Bonus", level: 1, when: "general", text: "+2 to AGI Rating for opening small containers; can reach into openings as small as a bottle neck." },
    { name: "Power Spray", level: 3, when: "combat", text: "Handstand spray 3 hexes ahead. Each creature there resists 1d6 + CON vs 1d6 + CON: success, -1 speed for two rounds; failure, -3 speed and -1 to hit for two rounds. Once per combat, three times a day.", roll: { self: "con", vs: "con" }, uses: "spray" },
    { name: "Disassemble Man-Things", level: 6, when: "general", text: "Take apart a man-thing: 1d6 + AGI vs a DV the GM sets.", roll: { self: "agi", dv: true } }
  ]},
  guardian: { label: "Guardian", primary: "con", species: "porcupine", abilities: [
    { name: "Bristle", level: 1, when: "pursuit", text: "Stop and bristle. A Pursuer entering an adjacent hex must stop or switch targets; one that enters your hex is stuck by 1d6 quills (2 damage, -1 or -2 AGI)." },
    { name: "Throw Quills", level: 3, when: "combat", text: "Against one adjacent attacker: if it bites or claws you this round it is stuck by 1d6 quills (2 damage; Quilled). Three times a day.", uses: "quills", quills: true },
    { name: "Provide Antibiotic", level: 6, when: "general", text: "Strike an ailing animal with 1d6 quills (2 damage) and roll CON Rating + quills vs the disease's virulence. Repeatable.", antibiotic: true }
  ]},
  shaman: { label: "Shaman", primary: "mys", species: "opossum", abilities: [
    { name: "Feign Death", level: 1, when: "pursuit", text: "With the enemy more than 2 hexes away, play dead: 1d6 + MYS vs its 1d6 + SML (not against carrion eaters). Can be tried more than once.", roll: { self: "mys", vs: "sml" } },
    { name: "Rapid Breeding", level: 1, when: "general", text: "3d6 young in 12 days; while joeys ride in the pouch, MYS Rating is 1 higher." },
    { name: "Determine Function", level: 3, when: "general", text: "Sense what a man-thing or odd construction is for: 1d6 + MYS vs a DV the GM sets.", roll: { self: "mys", dv: true } },
    { name: "Implant Thoughts", level: 6, when: "general", text: "Ten minutes of focus: 1d6 + MYS vs the target's 1d6 + MYS (+1 DV per 100 m beyond 100 m). Plants an image, scent, feeling or urge.", roll: { self: "mys", vs: "mys" } }
  ]},
  trader: { label: "Trader", primary: "sml", species: "armadillo", abilities: [
    { name: "Roll Up", level: 1, when: "pursuit", text: "Curl into an armored ball: hits are reduced by 5 HP. Cannot move or act except to unroll. A predator that does no damage in two hits gives up." },
    { name: "Natural Armor", level: 1, when: "combat", text: "Physical hits are reduced by 3 HP (not herbs, poison or Empathic Hurt). Cannot Bite." },
    { name: "Find Hidden", level: 1, when: "general", text: "Automatically finds anything aromatic within one hex, even buried or behind a plug." },
    { name: "Walk Underwater or Raft", level: 3, when: "general", trait: "con", text: "Walk underwater holding breath for CON Rating minutes, or float as a raft for an animal of equal or lower CON Rating. (Needs CON Level 3.)" },
    { name: "Double Claw Damage", level: 3, when: "combat", text: "Claw attacks do double damage." },
    { name: "Immunity", level: 6, when: "general", text: "Immune to diseases and pests." }
  ]},
  grifter: { label: "Grifter", primary: "cha", species: "squirrel", abilities: [
    { name: "Tree Dash", level: 1, when: "pursuit", text: "Dash up a tree (Major obstacle) within six hexes with no enemy between. Most pursuers switch targets; Pine Martens, Ringtails, Goshawks and Owls may follow." },
    { name: "Leap Acrobatically", level: 1, when: "combat", text: "Leap between tree canopies up to two hexes apart, or to an elevated feature within two hexes, ignoring what lies between. Whole move." },
    { name: "Taunt", level: 1, when: "combat", text: "1d6 + CHA vs a ground foe's 1d6 + INT: it stops what it is doing and moves its full move toward you. Not repeatable on the same foe after a success.", roll: { self: "cha", vs: "int" } },
    { name: "Facing Change Bonus", level: 1, when: "combat", text: "Free facing change at the start or end of movement; turn in intermediate hexes for 1 extra MP each." },
    { name: "Lie and Cheat", level: 3, when: "general", text: "Checks to detect your lies always fail." },
    { name: "Count to Seven", level: 6, when: "general", text: "Can count to seven (anything more is a thousand)." }
  ]}
};
export const RABBIT_PROFESSIONS = ["fighter", "runner", "scout", "maverick", "empath", "seer", "herbalist", "storyteller"];

/* ------------------------------------------------------------------ */
/*  Languages (p.17)                                                   */
/* ------------------------------------------------------------------ */
export const LANGUAGES = {
  rabbits: "Rabbits", dogs: "Dogs", cats: "Cats", weasels: "Weasels", chatters: "Chatters", nibblers: "Nibblers",
  grubbers: "Grubbers", ramblers: "Ramblers", hoofers: "Hoofers", raptors: "Raptors", perchers: "Perchers",
  strutters: "Strutters", waders: "Waders", coldies: "Coldies", fishies: "Fishies", crawlies: "Crawlies"
};

/* ------------------------------------------------------------------ */
/*  Basic pursuit tactics (pp.49-50)                                   */
/* ------------------------------------------------------------------ */
export const PURSUIT_TACTICS = {
  speedBurst: { label: "Speed Burst", text: "Advance one extra hex. As a Reaction when the Pursuer lands in your hex: 1d6 + SPD must beat its 1d6 + INT.", reaction: { self: "spd", vs: "int" } },
  zigZag: { label: "Zig-Zag", text: "Target only, Pursuer within 3 hexes: its next move is cut to 2 hexes." },
  dustUp: { label: "Dust Up", text: "From a hex the Pursuer could reach next turn: it cannot use a tactic on its next turn." },
  jink: { label: "Jink", text: "Target only, Pursuer within 3 hexes: rotate the Pursuer one hexside (odd right, even left).", jink: true },
  passBetween: { label: "Pass Between", text: "Non-target passing between Pursuer and Target: on 4-6 the Pursuer switches to you.", d6: 4 },
  twist: { label: "Twist", text: "With movement 3 or more, turn one extra hexside before moving." },
  freeze: { label: "Freeze", text: "A Raptor within 5 hexes overflies you by one hex. As a Reaction: 1d6 + INT must beat its 1d6 + INT.", reaction: { self: "int", vs: "int" } },
  lastDitch: { label: "Last Ditch", text: "Target on the board edge: a daring escape. Random trait (1-2 SPD, 3-4 INT, 5-6 CON), DV 6. Affects fugitives within 1 hex.", lastDitch: true }
};

/* ------------------------------------------------------------------ */
/*  Combat tactics (pp.61-62)                                          */
/* ------------------------------------------------------------------ */
// options: key -> { label, chance (d6 minimum for the extra effect), effect, vulnerable (attacker), damage }
export const TACTICS = {
  claw: { label: "Claw", code: "C", arc: "any of the three hexes ahead", options: {
    ps: { label: "Claw" },
    cuff: { label: "Cuff", damage: "cuff", note: "One point of damage, not hostile. Attacker is Wary." },
    vicious: { label: "Vicious Claw", chance: 6, crit: true, vulnerable: true, note: "Chance of Critical on 6; attacker is Vulnerable." }
  }},
  bite: { label: "Bite", code: "B", arc: "the hex directly ahead", options: {
    ps: { label: "Bite" },
    hold: { label: "Bite and Hold", chance: 5, effect: "held", vulnerable: true, note: "Hold on 5-6; attacker is Vulnerable." },
    vicious: { label: "Vicious Bite", chance: 6, crit: true, special: "Bleeding", vulnerable: true, note: "Chance of Critical on 6 (special: Bleeding); attacker is Vulnerable." }
  }},
  kick: { label: "Kick", code: "K", arc: "any of the three hexes behind", options: {
    ps: { label: "Kick", chance: 6, crit: true, special: "Vulnerable", note: "Chance of Critical on 6 (special: defender Vulnerable)." },
    push: { label: "Push Back", chance: 6, note: "On 6 push the target one hex away." },
    hop: { label: "Hop Forward", chance: 6, note: "On 6 hop one hex away from the target." }
  }}
};
export const DEFENSIVE = {
  none: { label: "None", ds: 0 },
  dodge: { label: "Dodge (+2)", ds: 2 },
  pause: { label: "Use Pause (+1)", ds: 1 },
  flee: { label: "Flee (+3)", ds: 3 },
  submit: { label: "Submit (doubly Vulnerable)", ds: 0, vulnerable: 2 },
  feignDeath: { label: "Feign Death", ds: 0 },
  feignDisease: { label: "Feign Disease", ds: 0 }
};

/** Critical hit tables (p.59-60). Roll 1d6 + STR Rating. */
export function critResult(total, table) {
  const odd = total % 2 === 1;
  if (odd) return { text: "+1 damage", bonus: 1 };
  if (table === "nonphysical") {
    if ([2, 10].includes(total)) return { text: "Double duration" };
    if ([4, 12].includes(total)) return { text: "Special handicap (if none, +1 damage)", special: true };
    if ([6, 14].includes(total)) return { text: "Triple duration" };
    if (total === 8) return { text: "Permanent until cured" };
    return { text: "+1 damage", bonus: 1 };
  }
  if ([2, 10].includes(total)) return { text: "+1d6 damage", bonusDie: true };
  if ([4, 12].includes(total)) return { text: "Special handicap (if none, +1 damage)", special: true };
  if ([6, 14, 8].includes(total)) {
    const permanent = total === 8;
    return { text: `${permanent ? "Permanent" : "Temporary"} injury`, injury: true, permanent, table };
  }
  return { text: "+1 damage", bonus: 1 };
}
/** Injury location by 1d6 for the front and rear tables. */
export function injuryLocation(d, table) {
  if (table === "rear") return d <= 2 ? "ear" : "hindleg";
  return ({ 1: "ear", 2: "nose", 3: "jaw", 4: "eye", 5: "foreleg", 6: "foreleg" })[d];
}
/** Injuries and the rating each one lowers (pp.60-61). */
export const INJURIES = {
  jaw: { label: "Jaw / Teeth", trait: "str" },
  hindleg: { label: "Hind leg", trait: "spd" },
  eye: { label: "Eye", trait: "int" },
  foreleg: { label: "Foreleg", trait: "agi" },
  disease: { label: "Persistent Disease", trait: "con" },
  trauma: { label: "Emotional Trauma", trait: "mys" },
  nose: { label: "Nose", trait: "sml" },
  ear: { label: "Ear", trait: "cha" }
};

/** Restore to Life difficulty by time dead (p.14). */
export const RESTORE_DV = [
  { label: "Up to 1 minute", dv: 5 }, { label: "1-10 minutes", dv: 7 }, { label: "11-30 minutes", dv: 9 },
  { label: "31-60 minutes", dv: 11 }, { label: "Less than a day", dv: 13 }, { label: "Up to 2 days", dv: 15 }
];

/* ------------------------------------------------------------------ */
/*  Handicaps as token status effects (pp.60-61)                       */
/* ------------------------------------------------------------------ */
export const HANDICAPS = [
  { id: "ants", name: "Ants", img: "icons/svg/acid.svg", text: "3 HP a round on the nest; then 1 less each round, or stops on grooming. +1 MP to leave." },
  { id: "asleep", name: "Asleep", img: "icons/svg/sleep.svg", text: "No movement or action for 1d6 rounds; wakes on taking damage." },
  { id: "bleeding", name: "Bleeding", img: "icons/svg/blood.svg", text: "Bleeding wound." },
  { id: "confused", name: "Confused", img: "icons/svg/daze.svg", text: "No attack for a round; moves in a random direction." },
  { id: "diseased", name: "Diseased", img: "icons/svg/biohazard.svg", text: "Has the effect of the disease." },
  { id: "enthralled", name: "Enthralled", img: "icons/svg/heal.svg", text: "Acts as an ally of the Storyteller." },
  { id: "fascinated", name: "Fascinated", img: "icons/svg/eye.svg", text: "For 1d6 rounds moves one hex toward the source each round and cannot attack it." },
  { id: "held", name: "Held", img: "icons/svg/net.svg", text: "No movement, no Dodge, -2 to all actions until free." },
  { id: "shock", name: "In Shock", img: "icons/svg/paralysis.svg", text: "No movement or action, DS is 0. Save each round: 1d6 + MYS over 4." },
  { id: "poisoned", name: "Poisoned", img: "icons/svg/poison.svg", text: "-1 MP (another -1 at half HP); 1 damage a round; save each turn 1d6 + CON over the poison value." },
  { id: "quilled", name: "Quilled (1-3)", img: "icons/svg/pierced.svg", text: "AGI Rating -1 until quills are removed after combat." },
  { id: "quilledMany", name: "Quilled (4+)", img: "icons/svg/pierced.svg", text: "AGI Rating -2 until quills are removed after combat." },
  { id: "sneezing", name: "Sneezing", img: "icons/svg/windmill.svg", text: "No attacks; the GM moves you one random hex each turn, 1d6 rounds." },
  { id: "sprayed", name: "Sprayed", img: "icons/svg/degen.svg", text: "-3 MP, recovering 1 each round." },
  { id: "stunned", name: "Stunned", img: "icons/svg/stoned.svg", text: "No movement or attack for one round." },
  { id: "vulnerable", name: "Vulnerable", img: "icons/svg/downgrade.svg", text: "Attacks against you gain a bonus to hit (track the count on the Combat tab)." },
  { id: "rolledUp", name: "Rolled Up", img: "icons/svg/shield.svg", text: "Armored ball: physical hits reduced by 5. No movement or action except to unroll." },
  { id: "hidden", name: "Hidden", img: "icons/svg/invisible.svg", text: "Concealed." },
  { id: "unconscious", name: "Unconscious", img: "icons/svg/unconscious.svg", text: "HP at 0." },
  { id: "dead", name: "Dead", img: "icons/svg/skull.svg", text: "HP below 0 and not healed within ten minutes." }
];

export const CREATURE_GROUPS = {
  Chaser: "Predator: Chaser", Stalker: "Predator: Stalker", Cryptic: "Predator: Cryptic", Brute: "Predator: Brute", Raptor: "Predator: Raptor",
  Neutral: "Neutral animal", Human: "Human", Folklore: "Beast of folklore", Rabbit: "Rabbit (NPC)", Other: "Other"
};
