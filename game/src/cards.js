// Card definitions for Ember Deck. Every card is an original design built
// around three verbs: burn (damage over time), block (timed defence), and
// stoking (energy/draw engines that reward a lean deck).
//
// A definition carries base numbers and upgraded numbers; text templates use
// {d} damage, {b} block, {n} a generic amount, {h} hits. `fx` lists the
// effect fields the combat engine reads.

export const CARD_DEFS = {
  // ---- starter deck ----
  emberJab: {
    name: 'Ember Jab', cost: 1, type: 'attack', rarity: 'starter', target: 'enemy', icon: '🔥',
    art: 'linear-gradient(160deg,#7a2c10,#3d1406)',
    text: 'Deal <b>{d}</b> damage.',
    base: { dmg: 7 }, up: { dmg: 10 },
  },
  ashWard: {
    name: 'Ash Ward', cost: 1, type: 'skill', rarity: 'starter', target: 'none', icon: '🛡️',
    art: 'linear-gradient(160deg,#274b57,#12262c)',
    text: 'Gain <b>{b}</b> <span class="kw">Block</span>.',
    base: { block: 6 }, up: { block: 9 },
  },
  kindle: {
    name: 'Kindle', cost: 1, type: 'skill', rarity: 'starter', target: 'enemy', icon: '🕯️',
    art: 'linear-gradient(160deg,#8a4d12,#402204)',
    text: 'Apply <b>{n}</b> <span class="kw">Burn</span>.',
    base: { burn: 3 }, up: { burn: 5 },
  },
  lanternSwing: {
    name: 'Lantern Swing', cost: 2, type: 'attack', rarity: 'starter', target: 'enemy', icon: '🏮',
    art: 'linear-gradient(160deg,#6e3410,#331806)',
    text: 'Deal <b>{d}</b> damage. Draw <b>1</b> card.',
    base: { dmg: 9, draw: 1 }, up: { dmg: 13, draw: 1 },
  },

  // ---- common rewards ----
  cinderFlurry: {
    name: 'Cinder Flurry', cost: 1, type: 'attack', rarity: 'common', target: 'enemy', icon: '✨',
    art: 'linear-gradient(160deg,#8a3410,#401a05)',
    text: 'Deal <b>{d}</b> damage <b>{h}</b> times.',
    base: { dmg: 3, hits: 3 }, up: { dmg: 4, hits: 3 },
  },
  glassDagger: {
    name: 'Glass Dagger', cost: 0, type: 'attack', rarity: 'common', target: 'enemy', icon: '🗡️',
    art: 'linear-gradient(160deg,#4a5a6e,#1c2733)',
    text: 'Deal <b>{d}</b> damage. <span class="kw">Exhaust</span>.',
    base: { dmg: 7, exhaust: true }, up: { dmg: 11, exhaust: true },
  },
  quickstep: {
    name: 'Quickstep', cost: 0, type: 'skill', rarity: 'common', target: 'none', icon: '👣',
    art: 'linear-gradient(160deg,#2e5a4a,#122a20)',
    text: 'Gain <b>{b}</b> <span class="kw">Block</span>. Draw <b>1</b> card.',
    base: { block: 3, draw: 1 }, up: { block: 5, draw: 1 },
  },
  crackedBell: {
    name: 'Cracked Bell', cost: 1, type: 'skill', rarity: 'common', target: 'enemy', icon: '🔔',
    art: 'linear-gradient(160deg,#5a4a7a,#241a38)',
    text: 'Apply <b>{n}</b> <span class="kw">Vulnerable</span>. Draw <b>1</b> card.',
    base: { vulnerable: 2, draw: 1 }, up: { vulnerable: 3, draw: 1 },
  },
  splinterShot: {
    name: 'Splinter Shot', cost: 1, type: 'attack', rarity: 'common', target: 'enemy', icon: '🏹',
    art: 'linear-gradient(160deg,#6e4a1e,#33200a)',
    text: 'Deal <b>{d}</b> damage. If the target is <span class="kw">Burning</span>, deal <b>{n}</b> more.',
    base: { dmg: 5, bonusVsBurn: 6 }, up: { dmg: 7, bonusVsBurn: 9 },
  },
  bulwark: {
    name: 'Bulwark', cost: 2, type: 'skill', rarity: 'common', target: 'none', icon: '🧱',
    art: 'linear-gradient(160deg,#3d5a6e,#182a36)',
    text: 'Gain <b>{b}</b> <span class="kw">Block</span>.',
    base: { block: 14 }, up: { block: 19 },
  },
  weakeningSmoke: {
    name: 'Weakening Smoke', cost: 1, type: 'skill', rarity: 'common', target: 'all', icon: '🌫️',
    art: 'linear-gradient(160deg,#4a4460,#201c30)',
    text: 'Apply <b>{n}</b> <span class="kw">Weak</span> to ALL enemies.',
    base: { weak: 2 }, up: { weak: 3 },
  },
  stoke: {
    name: 'Stoke the Coals', cost: 0, type: 'skill', rarity: 'common', target: 'none', icon: '♨️',
    art: 'linear-gradient(160deg,#9a4d0e,#471f04)',
    text: 'Gain <b>{n}</b> Energy. <span class="kw">Exhaust</span>.',
    base: { energy: 1, exhaust: true }, up: { energy: 2, exhaust: true },
  },

  // ---- uncommon rewards ----
  backdraft: {
    name: 'Backdraft', cost: 2, type: 'attack', rarity: 'uncommon', target: 'all', icon: '🌋',
    art: 'linear-gradient(160deg,#8a2410,#3d0f05)',
    text: 'Deal <b>{d}</b> damage to ALL enemies.',
    base: { dmg: 10 }, up: { dmg: 14 },
  },
  ashenGuard: {
    name: 'Ashen Guard', cost: 1, type: 'skill', rarity: 'uncommon', target: 'none', icon: '🌑',
    art: 'linear-gradient(160deg,#3a4a55,#161e24)',
    text: 'Gain <b>{b}</b> <span class="kw">Block</span>. Draw <b>1</b> card.',
    base: { block: 8, draw: 1 }, up: { block: 11, draw: 1 },
  },
  fanFlames: {
    name: 'Fan the Flames', cost: 1, type: 'attack', rarity: 'uncommon', target: 'enemy', icon: '🪭',
    art: 'linear-gradient(160deg,#a83c10,#4a1a05)',
    text: 'Deal <b>{d}</b> damage. Double the target\'s <span class="kw">Burn</span>.',
    base: { dmg: 4, doubleBurn: true }, up: { dmg: 7, doubleBurn: true },
  },
  secondWind: {
    name: 'Second Wind', cost: 1, type: 'skill', rarity: 'uncommon', target: 'none', icon: '🍃',
    art: 'linear-gradient(160deg,#2e6e4a,#12301e)',
    text: 'Heal <b>{n}</b> HP. Draw <b>2</b> cards. <span class="kw">Exhaust</span>.',
    base: { heal: 4, draw: 2, exhaust: true }, up: { heal: 7, draw: 2, exhaust: true },
  },
  coalHeart: {
    name: 'Coal Heart', cost: 0, type: 'skill', rarity: 'uncommon', target: 'none', icon: '🖤',
    art: 'linear-gradient(160deg,#5a1e2e,#260a12)',
    text: 'Lose <b>3</b> HP. Gain <b>{n}</b> Energy and draw <b>2</b> cards. <span class="kw">Exhaust</span>.',
    base: { selfHarm: 3, energy: 2, draw: 2, exhaust: true },
    up: { selfHarm: 3, energy: 3, draw: 2, exhaust: true },
  },
  heavyAnvil: {
    name: 'Heavy Anvil', cost: 2, type: 'attack', rarity: 'uncommon', target: 'enemy', icon: '⚒️',
    art: 'linear-gradient(160deg,#555c66,#22262c)',
    text: 'Deal <b>{d}</b> damage. Gain <b>1</b> <span class="kw">Vulnerable</span>.',
    base: { dmg: 19, selfVulnerable: 1 }, up: { dmg: 26, selfVulnerable: 1 },
  },
  wardOfEmbers: {
    name: 'Ward of Embers', cost: 2, type: 'skill', rarity: 'uncommon', target: 'none', icon: '🔆',
    art: 'linear-gradient(160deg,#7a4d14,#382205)',
    text: 'Gain <b>{b}</b> <span class="kw">Block</span> and <b>{n}</b> <span class="kw">Reflect</span>.',
    base: { block: 10, reflect: 3 }, up: { block: 14, reflect: 4 },
  },
  ironbark: {
    name: 'Ironbark Stance', cost: 1, type: 'power', rarity: 'uncommon', target: 'none', icon: '🌲',
    art: 'linear-gradient(160deg,#33523a,#14241a)',
    text: 'Gain <b>{b}</b> <span class="kw">Block</span>. <span class="kw">Power</span>: gain <b>{b}</b> <span class="kw">Block</span> each turn.',
    base: { power: 'ironbark', block: 3 }, up: { power: 'ironbark', block: 5 },
  },
  smolder: {
    name: 'Smolder', cost: 1, type: 'power', rarity: 'uncommon', target: 'none', icon: '💨',
    art: 'linear-gradient(160deg,#6e3a5a,#2e1626)',
    text: '<span class="kw">Power</span>: at the start of your turn, apply <b>{n}</b> <span class="kw">Burn</span> to ALL enemies.',
    base: { power: 'smolder', burn: 2 }, up: { power: 'smolder', burn: 3 },
  },

  // ---- rare rewards ----
  moltenCore: {
    name: 'Molten Core', cost: 2, type: 'power', rarity: 'rare', target: 'none', icon: '☄️',
    art: 'linear-gradient(160deg,#a83c0e,#4a1c04)',
    text: '<span class="kw">Power</span>: gain <b>{n}</b> <span class="kw">Strength</span>.',
    base: { power: 'strength', strength: 2 }, up: { power: 'strength', strength: 3 },
  },
  emberNova: {
    name: 'Ember Nova', cost: 3, type: 'attack', rarity: 'rare', target: 'all', icon: '💥',
    art: 'linear-gradient(160deg,#b84d10,#571f04)',
    text: 'Deal <b>{d}</b> damage and apply <b>{n}</b> <span class="kw">Burn</span> to ALL enemies.',
    base: { dmg: 16, burn: 3 }, up: { dmg: 22, burn: 4 },
  },
  undyingWick: {
    name: 'Undying Wick', cost: 2, type: 'power', rarity: 'rare', target: 'none', icon: '🕯️',
    art: 'linear-gradient(160deg,#8a6a1e,#3d2c08)',
    text: '<span class="kw">Power</span>: the first time you would die this combat, heal <b>{n}</b> HP instead.',
    base: { power: 'undying', heal: 15 }, up: { power: 'undying', heal: 24 },
  },
  phoenixStrike: {
    name: 'Phoenix Strike', cost: 2, type: 'attack', rarity: 'rare', target: 'enemy', icon: '🦅',
    art: 'linear-gradient(160deg,#b85a14,#572806)',
    text: 'Deal <b>{d}</b> damage. Heal HP equal to the target\'s <span class="kw">Burn</span>.',
    base: { dmg: 12, healFromBurn: true }, up: { dmg: 16, healFromBurn: true },
  },
};

export const REWARD_POOL = Object.keys(CARD_DEFS).filter(
  (id) => CARD_DEFS[id].rarity !== 'starter',
);

let nextUid = 1;
export function makeCard(defId, upgraded = false) {
  return { uid: nextUid++, defId, upgraded };
}

export function starterDeck() {
  const deck = [];
  for (let i = 0; i < 4; i++) deck.push(makeCard('emberJab'));
  for (let i = 0; i < 4; i++) deck.push(makeCard('ashWard'));
  deck.push(makeCard('kindle'));
  deck.push(makeCard('lanternSwing'));
  return deck;
}

/** Effective numbers for a card instance (upgraded values win). */
export function cardFx(card) {
  const def = CARD_DEFS[card.defId];
  return card.upgraded ? { ...def.base, ...def.up } : { ...def.base };
}

export function cardName(card) {
  const def = CARD_DEFS[card.defId];
  return card.upgraded ? `${def.name}+` : def.name;
}

/** Rendered rules text with the instance's numbers filled in. */
export function cardText(card) {
  const def = CARD_DEFS[card.defId];
  const fx = cardFx(card);
  const n = fx.burn ?? fx.vulnerable ?? fx.weak ?? fx.energy ?? fx.heal ?? fx.reflect ?? fx.strength ?? fx.bonusVsBurn ?? '';
  return def.text
    .replaceAll('{d}', String(fx.dmg ?? ''))
    .replaceAll('{b}', String(fx.block ?? ''))
    .replaceAll('{h}', String(fx.hits ?? ''))
    .replaceAll('{n}', String(n));
}

export const RELICS = {
  brassLantern: {
    name: 'Brass Lantern', icon: '🏮',
    text: 'Start each combat with 1 extra Energy on your first turn.',
  },
  emberAmulet: {
    name: 'Ember Amulet', icon: '📿',
    text: 'Your Burn ticks for 1 extra damage.',
  },
  ironSoles: {
    name: 'Iron Soles', icon: '🥾',
    text: 'Gain 4 Block at the start of each combat.',
  },
  sootCloak: {
    name: 'Soot Cloak', icon: '🧥',
    text: 'Heal 3 HP after each combat.',
  },
  gildedTongs: {
    name: 'Gilded Tongs', icon: '🗜️',
    text: 'Card rewards offer 4 choices instead of 3.',
  },
  heartOfCoal: {
    name: 'Heart of Coal', icon: '❤️‍🔥',
    text: 'Gain 12 Max HP and heal 12.',
  },
  thornBracelet: {
    name: 'Thorn Bracelet', icon: '🌹',
    text: 'Start each combat with 2 Reflect.',
  },
  luckyCinder: {
    name: 'Lucky Cinder', icon: '🍀',
    text: 'Enemies drop 40% more gold.',
  },
};

export const POTIONS = {
  firePotion: { name: 'Fire Potion', icon: '🧪', text: 'Deal 14 damage to a random enemy.' },
  wardPotion: { name: 'Ward Potion', icon: '⚗️', text: 'Gain 12 Block.' },
  vigorPotion: { name: 'Vigor Potion', icon: '🍶', text: 'Gain 2 Energy and draw 2 cards.' },
  mendingPotion: { name: 'Mending Potion', icon: '🫙', text: 'Heal 10 HP.' },
};
