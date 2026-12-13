// The descent map: nine depths of branching rooms ending at the Hollow
// Furnace. Every run rolls a fresh layout — elites guard relics, campfires
// mend or temper, and the road you skip is gone for good.

export const NODE_META = {
  battle: { icon: '⚔️', label: 'Battle' },
  elite: { icon: '💀', label: 'Elite' },
  rest: { icon: '🔥', label: 'Campfire' },
  event: { icon: '❓', label: 'Mystery' },
  shop: { icon: '🪙', label: 'Peddler' },
  treasure: { icon: '🎁', label: 'Cache' },
  boss: { icon: '🏭', label: 'The Furnace' },
};

export const FLOORS = 9; // depths 0..7 of rooms, depth 8 is the boss

function pickType(floor, rng) {
  if (floor === 0) return 'battle';
  if (floor === FLOORS - 2) return rng() < 0.72 ? 'rest' : 'shop';
  const roll = rng();
  if (floor >= 3 && roll < 0.16) return 'elite';
  if (roll < 0.52) return 'battle';
  if (roll < 0.66) return 'event';
  if (roll < 0.78) return 'rest';
  if (roll < 0.9) return 'shop';
  return 'treasure';
}

/**
 * Build the branching map. Nodes carry normalized x (0..1) and their floor;
 * edges link each node to one or two nodes on the next depth down.
 */
export function generateMap(rng) {
  const rows = [];
  let id = 0;
  for (let floor = 0; floor < FLOORS - 1; floor++) {
    const count = floor === 0 ? 3 : 2 + Math.floor(rng() * 3); // 2..4 rooms
    const row = [];
    for (let i = 0; i < count; i++) {
      const spread = count === 1 ? 0.5 : 0.14 + (0.72 * i) / (count - 1);
      row.push({
        id: id++, floor, type: pickType(floor, rng),
        x: Math.min(0.92, Math.max(0.08, spread + (rng() - 0.5) * 0.07)),
        next: [], done: false,
      });
    }
    rows.push(row);
  }
  const boss = { id: id++, floor: FLOORS - 1, type: 'boss', x: 0.5, next: [], done: false };
  rows.push([boss]);

  for (let floor = 0; floor < FLOORS - 1; floor++) {
    const row = rows[floor];
    const below = rows[floor + 1];
    for (const node of row) {
      const sorted = [...below].sort((a, b) => Math.abs(a.x - node.x) - Math.abs(b.x - node.x));
      node.next.push(sorted[0].id);
      if (sorted[1] && rng() < 0.45) node.next.push(sorted[1].id);
    }
    // Guarantee every room below is reachable from somewhere.
    for (const target of below) {
      if (!row.some((n) => n.next.includes(target.id))) {
        const nearest = [...row].sort((a, b) => Math.abs(a.x - target.x) - Math.abs(b.x - target.x))[0];
        nearest.next.push(target.id);
      }
    }
  }
  const nodes = rows.flat();
  return { rows, nodes, byId: new Map(nodes.map((n) => [n.id, n])) };
}

/** Which nodes may be entered from the current position (null = run start). */
export function reachableNodes(map, currentId) {
  if (currentId === null) return map.rows[0];
  const current = map.byId.get(currentId);
  return current.next.map((id) => map.byId.get(id));
}

export const EVENTS = [
  {
    id: 'shrine', icon: '⛩️', title: 'Shrine of Cinders',
    body: 'A soot-black shrine smoulders in an alcove. Its offering bowl is empty, its flame patient.',
    choices: [
      { label: 'Offer 25 gold', detail: 'Heal 14 HP.', cost: 25, effect: { heal: 14 } },
      { label: 'Take the flame', detail: 'Gain a random relic. Lose 6 HP.', effect: { relic: true, selfHarm: 6 } },
      { label: 'Walk on', detail: 'Nothing happens.', effect: {} },
    ],
  },
  {
    id: 'fountain', icon: '⛲', title: 'The Black Fountain',
    body: 'Water dark as ink wells up between cracked tiles. It smells of rain and old coins.',
    choices: [
      { label: 'Drink deeply', detail: 'Heal 10 HP.', effect: { heal: 10 } },
      { label: 'Fish for coins', detail: 'Gain 45 gold. 50% chance to lose 5 HP.', effect: { gold: 45, gambleHarm: 5 } },
      { label: 'Walk on', detail: 'Nothing happens.', effect: {} },
    ],
  },
  {
    id: 'smith', icon: '⚒️', title: 'The Blind Smith',
    body: '"I can temper one card by sound alone," the smith rasps, holding out a scarred hand.',
    choices: [
      { label: 'Accept the tempering', detail: 'Upgrade a random card in your deck.', effect: { upgradeRandom: true } },
      { label: 'Pay for a lesson', detail: 'Pay 40 gold. Add a rare card to your deck.', cost: 40, effect: { rareCard: true } },
      { label: 'Walk on', detail: 'Nothing happens.', effect: {} },
    ],
  },
  {
    id: 'statue', icon: '🗿', title: 'Statue of the First Keeper',
    body: 'Her lantern still burns after a hundred years. Beneath it, a plaque: "Take light. Leave weight."',
    choices: [
      { label: 'Take the light', detail: 'Gain 8 Max HP.', effect: { maxHp: 8 } },
      { label: 'Leave a card', detail: 'Remove a random card from your deck. Gain 30 gold.', effect: { removeRandom: true, gold: 30 } },
      { label: 'Walk on', detail: 'Nothing happens.', effect: {} },
    ],
  },
];
