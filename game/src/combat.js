// The combat engine: energy, draw/discard piles, Block, Burn, Weak,
// Vulnerable, Strength, Reflect and Powers. Pure state transitions — the
// renderer in main.js turns the emitted fx events into animation.

import { CARD_DEFS, cardFx } from './cards.js';
import { spawnEnemy, rollIntent } from './enemies.js';

export function shuffle(list, rng) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function startCombat(run, enemyDefIds, floor, rng) {
  run.block = 0;
  run.strength = 0;
  run.weak = 0;
  run.vulnerable = 0;
  run.burn = 0;
  run.reflect = run.relics.includes('thornBracelet') ? 2 : 0;
  if (run.relics.includes('ironSoles')) run.block += 4;
  const combat = {
    enemies: enemyDefIds.map((id) => spawnEnemy(id, floor, rng)),
    drawPile: shuffle(run.deck, rng),
    hand: [],
    discardPile: [],
    exhaustPile: [],
    energy: 3,
    maxEnergy: 3,
    turn: 0,
    powers: { ironbark: 0, smolder: 0, undying: 0 },
    over: false,
    won: false,
  };
  for (const enemy of combat.enemies) rollIntent(enemy, rng);
  return combat;
}

export function drawCards(combat, count, rng) {
  let drawn = 0;
  for (let i = 0; i < count; i++) {
    if (combat.drawPile.length === 0) {
      if (combat.discardPile.length === 0) break;
      combat.drawPile = shuffle(combat.discardPile, rng);
      combat.discardPile = [];
    }
    combat.hand.push(combat.drawPile.pop());
    drawn++;
  }
  return drawn;
}

/** Damage after Strength / Weak / Vulnerable modifiers. */
export function modifiedDamage(base, attacker, defender) {
  let dmg = base + (attacker.strength ?? 0);
  if (attacker.weak > 0) dmg = Math.floor(dmg * 0.75);
  if (defender.vulnerable > 0) dmg = Math.floor(dmg * 1.5);
  return Math.max(0, dmg);
}

export function damageEnemy(run, combat, enemy, raw, fx, opts = {}) {
  if (enemy.hp <= 0) return 0;
  let dmg = raw;
  if (!opts.ignoreBlock && enemy.block > 0) {
    const absorbed = Math.min(enemy.block, dmg);
    enemy.block -= absorbed;
    dmg -= absorbed;
    if (absorbed > 0) fx('block', enemy.id, `🛡️ ${absorbed}`);
  }
  enemy.hp -= dmg;
  if (dmg > 0) fx(opts.burnTick ? 'burn' : 'dmg', enemy.id, `${dmg}`);
  if (enemy.hp <= 0) {
    enemy.hp = 0;
    fx('death', enemy.id, enemy.name);
    run.stats.kills++;
  }
  return dmg;
}

export function damageHero(run, combat, raw, fx, opts = {}) {
  let dmg = raw;
  if (!opts.ignoreBlock && run.block > 0) {
    const absorbed = Math.min(run.block, dmg);
    run.block -= absorbed;
    dmg -= absorbed;
    if (absorbed > 0) fx('block', 'hero', `🛡️ ${absorbed}`);
  }
  run.hp -= dmg;
  if (dmg > 0) fx(opts.burnTick ? 'burn' : 'hurt', 'hero', `${dmg}`);
  if (run.hp <= 0 && combat && combat.powers.undying > 0) {
    run.hp = combat.powers.undying;
    combat.powers.undying = 0;
    fx('heal', 'hero', `Undying Wick! +${run.hp}`);
  }
  if (run.hp < 0) run.hp = 0;
  return dmg;
}

export function healHero(run, amount, fx) {
  const healed = Math.min(run.maxHp - run.hp, amount);
  run.hp += healed;
  if (healed > 0) fx('heal', 'hero', `+${healed}`);
  return healed;
}

function livingEnemies(combat) {
  return combat.enemies.filter((e) => e.hp > 0);
}

/** Resolve a played card. Caller has already paid its energy cost. */
export function resolveCard(run, combat, card, targetId, rng, fx) {
  const def = CARD_DEFS[card.defId];
  const f = cardFx(card);
  const targets = def.target === 'all'
    ? livingEnemies(combat)
    : def.target === 'enemy'
      ? combat.enemies.filter((e) => e.id === targetId && e.hp > 0)
      : [];

  if (f.selfHarm) damageHero(run, combat, f.selfHarm, fx, { ignoreBlock: true });
  if (f.selfVulnerable) { run.vulnerable += f.selfVulnerable; fx('status', 'hero', 'Vulnerable'); }
  if (f.energy) { combat.energy += f.energy; fx('status', 'hero', `+${f.energy} Energy`); }
  if (f.block) { run.block += f.block; fx('block', 'hero', `🛡️ +${f.block}`); }
  if (f.reflect) { run.reflect += f.reflect; fx('status', 'hero', `Reflect ${run.reflect}`); }
  if (f.heal && !f.healFromBurn && def.type !== 'power') healHero(run, f.heal, fx);

  if (f.power === 'ironbark') { combat.powers.ironbark += f.block; fx('status', 'hero', 'Ironbark Stance'); }
  if (f.power === 'smolder') { combat.powers.smolder += f.burn; fx('status', 'hero', 'Smolder'); }
  if (f.power === 'strength') { run.strength += f.strength; fx('status', 'hero', `+${f.strength} Strength`); }
  if (f.power === 'undying') { combat.powers.undying = f.heal; fx('status', 'hero', 'Undying Wick'); }

  for (const enemy of targets) {
    if (f.burn && def.type !== 'power') {
      enemy.burn += f.burn;
      fx('status', enemy.id, `🔥 Burn ${enemy.burn}`);
    }
    if (f.vulnerable) { enemy.vulnerable += f.vulnerable; fx('status', enemy.id, 'Vulnerable'); }
    if (f.weak) { enemy.weak += f.weak; fx('status', enemy.id, 'Weak'); }
    if (f.doubleBurn && enemy.burn > 0) {
      enemy.burn *= 2;
      fx('status', enemy.id, `🔥 Burn ${enemy.burn}!`);
    }
    if (f.dmg) {
      const hits = f.hits ?? 1;
      for (let h = 0; h < hits && enemy.hp > 0; h++) {
        let base = f.dmg;
        if (f.bonusVsBurn && enemy.burn > 0) base += f.bonusVsBurn;
        damageEnemy(run, combat, enemy, modifiedDamage(base, run, enemy), fx);
      }
    }
    if (f.healFromBurn && enemy.burn > 0) healHero(run, enemy.burn, fx);
  }

  if (f.draw) drawCards(combat, f.draw, rng);
  run.stats.cardsPlayed++;
}

/** Start of the player's turn: Block fades, Burn ticks, Powers fire, draw 5. */
export function beginPlayerTurn(run, combat, rng, fx) {
  combat.turn++;
  run.block = 0;
  if (combat.powers.ironbark > 0) {
    run.block += combat.powers.ironbark;
    fx('block', 'hero', `🛡️ +${combat.powers.ironbark}`);
  }
  if (combat.powers.smolder > 0) {
    for (const enemy of livingEnemies(combat)) {
      enemy.burn += combat.powers.smolder;
      fx('status', enemy.id, `🔥 Burn ${enemy.burn}`);
    }
  }
  if (run.burn > 0) {
    damageHero(run, combat, run.burn, fx, { ignoreBlock: true, burnTick: true });
    run.burn = Math.max(0, run.burn - 1);
  }
  combat.energy = combat.maxEnergy
    + (combat.turn === 1 && run.relics.includes('brassLantern') ? 1 : 0);
  drawCards(combat, 5, rng);
}

/** End of the player's turn: hand is discarded, debuffs tick down. */
export function endPlayerTurn(run, combat) {
  combat.discardPile.push(...combat.hand);
  combat.hand = [];
  if (run.weak > 0) run.weak--;
  if (run.vulnerable > 0) run.vulnerable--;
}

/**
 * One enemy acts on its telegraphed intent. Returns a log line describing
 * what happened. Burn ticks before the enemy moves.
 */
export function enemyActs(run, combat, enemy, rng, fx) {
  if (enemy.hp <= 0) return null;
  enemy.block = 0;
  if (enemy.burn > 0) {
    const tick = enemy.burn + (run.relics.includes('emberAmulet') ? 1 : 0);
    damageEnemy(run, combat, enemy, tick, fx, { ignoreBlock: true, burnTick: true });
    enemy.burn = Math.max(0, enemy.burn - 1);
    if (enemy.hp <= 0) return `${enemy.name} burns away to ash.`;
  }
  const m = enemy.intent;
  let log = '';
  const strike = (base) => {
    const dmg = modifiedDamage(base, enemy, run);
    damageHero(run, combat, dmg, fx);
    if (run.reflect > 0 && enemy.hp > 0) {
      damageEnemy(run, combat, enemy, run.reflect, fx, { ignoreBlock: true });
    }
    return dmg;
  };
  switch (m.kind) {
    case 'attack': {
      const hits = m.hits ?? 1;
      let total = 0;
      for (let h = 0; h < hits; h++) total += strike(m.dmg);
      if (m.weak) { run.weak += m.weak; fx('status', 'hero', 'Weak'); }
      if (m.vulnerable) { run.vulnerable += m.vulnerable; fx('status', 'hero', 'Vulnerable'); }
      if (m.burn) { run.burn += m.burn; fx('status', 'hero', `🔥 Burn ${run.burn}`); }
      log = `${enemy.name} attacks for ${total}.`;
      break;
    }
    case 'drain': {
      const dealt = strike(m.dmg);
      const healed = Math.min(enemy.maxHp - enemy.hp, m.heal);
      enemy.hp += healed;
      if (healed > 0) fx('heal', enemy.id, `+${healed}`);
      log = `${enemy.name} drains ${dealt} HP and mends itself.`;
      break;
    }
    case 'defend':
      enemy.block += m.block;
      fx('block', enemy.id, `🛡️ +${m.block}`);
      log = `${enemy.name} braces behind ash and iron.`;
      break;
    case 'defendBuff':
      enemy.block += m.block;
      enemy.strength += m.strength;
      fx('block', enemy.id, `🛡️ +${m.block}`);
      fx('status', enemy.id, `+${m.strength} Strength`);
      log = `${enemy.name} fortifies and grows stronger.`;
      break;
    case 'buff':
      enemy.strength += m.strength;
      fx('status', enemy.id, `+${m.strength} Strength`);
      log = `${enemy.name} stokes its inner fire.`;
      break;
    case 'debuff': {
      if (m.weak) { run.weak += m.weak; fx('status', 'hero', 'Weak'); }
      if (m.vulnerable) { run.vulnerable += m.vulnerable; fx('status', 'hero', 'Vulnerable'); }
      if (m.burn) { run.burn += m.burn; fx('status', 'hero', `🔥 Burn ${run.burn}`); }
      log = `${enemy.name} curses you with ash and gloom.`;
      break;
    }
    case 'summon': {
      if (livingEnemies(combat).length < 3) {
        const imp = spawnEnemy(m.summon, run.floor, rng);
        rollIntent(imp, rng);
        combat.enemies.push(imp);
        fx('status', imp.id, 'Summoned!');
        log = `${enemy.name} calls an Ash Imp from the pyre.`;
      } else {
        log = `${enemy.name} shrieks, but the pyre is spent.`;
      }
      break;
    }
    default:
      log = `${enemy.name} hesitates.`;
  }
  if (enemy.weak > 0) enemy.weak--;
  if (enemy.vulnerable > 0) enemy.vulnerable--;
  if (enemy.hp > 0) rollIntent(enemy, rng);
  return log;
}

export function combatOutcome(run, combat) {
  if (run.hp <= 0) return 'lost';
  if (combat.enemies.every((e) => e.hp <= 0)) return 'won';
  return null;
}

/** Roll card reward choices, weighted by rarity; deeper floors, richer picks. */
export function rollCardRewards(run, pool, rng, count) {
  const weights = { common: 62, uncommon: 30, rare: 8 + run.floor };
  const picks = [];
  let guard = 0;
  while (picks.length < count && guard++ < 200) {
    const total = pool.reduce((s, id) => s + (weights[CARD_DEFS[id].rarity] ?? 10), 0);
    let roll = rng() * total;
    let chosen = pool[0];
    for (const id of pool) {
      roll -= weights[CARD_DEFS[id].rarity] ?? 10;
      if (roll <= 0) { chosen = id; break; }
    }
    if (!picks.includes(chosen)) picks.push(chosen);
  }
  return picks;
}
