# Bunnies & Burrows for Foundry VTT

A game system for **Bunnies & Burrows** (Frog God Games, 2018 edition) on Foundry VTT v14.

## What it does

**Characters** (rabbits and the eight non-rabbit species)
- Character creation: roll traits with the species' dice (2d6/3d6/4d6), apply +2 or +1/+1/+1 (not to 2d6 traits), pick the profession, place the second starting AP.
- Traits laid out like the official character card: Value, Base Bonus, eight Level boxes (shaded past the maximum level), Rating.
- Advancement Points: click the next Level box to spend AP (Level N costs N); undo refunds.
- Hit points by species (8 + BB, then 5 + BB per CON level for rabbits; the species table for others).
- Injuries lower the matching Rating; Quilled lowers AGI. Temporary modifiers per trait for herbs.
- Derived: combat MP (SPD Rating + 2), roving and running moves, jump, fur carrying (Maverick: AGI Rating; Spy cheek pouches), pursuit tactic uses (SPD Rating, max 6), basic tactics known (INT or MYS Rating), languages (CHA Rating; Storyteller ×2).
- Skill checks (1d6 + Rating must exceed the DV; Trivial 2 to Virtuoso 12; BB checks; private rolls), shock saves, poison and disease resistance, sleep healing with cecotropes, daily limits.
- Profession special abilities for all 16 professions, unlocked by Primary Trait level, with their rolls (Empathic Heal/Hurt, Restore to Life, Trance, Luck, Tempt Fate, Confuse, Taunt, Steal Item, Feign Death, Implant Thoughts, Throw Quills, Provide Antibiotic and more).
- Basic pursuit tactics with use tracking, Reactions (Speed Burst, Freeze), Jink, Pass Between and Last Ditch.

**Combat** (the Combat Tactics Card)
- Attack and Defend dice: roll 2d6 and choose where the higher die goes. Defenders roll on first being attacked.
- Attack Score = Attack die + AGI Rating (+1 from behind, + Vulnerable markers, -2 if Held) vs Defense Score = Defend die + SPD Rating + Dodge/Pause/Flee. Ties hit.
- Claw, Bite, Kick with every preset and option (Cuff, Vicious Claw, Bite and Hold, Vicious Bite, Push Back, Hop Forward), Fighter Rip and Killing Blow, predator attacks (Pounce, Shake, Nape Bite, Hoof-Kick, Stomp, Butt, Horn Gore, Tusk Gore, Tail-Slap, Skewer, Peck Eyes and others).
- Core damage 1d6 + STR Rating, critical hit tables (front, rear, non-physical) with injury locations, armor (Trader 3, Rolled Up 5), Defend die drops after each attack, Vulnerable markers clear at the start of each turn.
- Attacks without a targeted token (world setting, on by default): the card gives the Attack Score and damage, and its buttons act on the selected token.
- Chat-card buttons to apply damage, healing, handicaps and injuries; the GM applies changes to tokens a player does not own.
- Initiative = SPD Rating, player characters first on ties.
- The handicaps (Ants, Asleep, Confused, Held, In Shock, Poisoned, Quilled, Sneezing, Sprayed, Stunned, Vulnerable, Rolled Up and others) replace Foundry's status effects.

**Compendia** (built in the world on first launch)
- *Herbal of Black Adder*: 82 named herbs with odor clarity, quality, tone, effect class, trait, habitat, source, preparation, delivery and effect; damage and healing herbs roll their formulas with the preparer's SML.
- *Bestiary*: 188 predators, neutral animals, humans and beasts of folklore with Spot DV, iPD or FD/Flee DV, MP, HP, Ratings and special abilities.

## Rules choices

- The species table prints "d6" for the Gray Squirrel's STR; the Grifter text says only CON and MYS are 2d6, so STR uses 3d6.
- Vulnerable is +2 to hit (p.59) by default; a setting switches to the +1 in the handicap list (p.61).
- The critical tables list totals up to 14; higher odd totals give +1 damage, and higher even totals (16+) are not listed, so they also give +1 damage here.
- The aggressor's +1 initiative in the first round is added by hand on the tracker.
- Pursuit boards, battleboards and mini-games are played on scenes; the system tracks the tactics and rolls, not the board.

## Rights

Bunnies & Burrows is a trademark of Steve Jackson Games, licensed to Frog God Games. Game rules © B. Dennis Sustare and Scott R. Robinson. This is an unofficial fan implementation for personal use; the compendium data comes from the rulebook's quick reference tables.
