// Ember Deck — Descent into the Ashen Deep.
// A complete roguelike deckbuilder: descend nine depths of branching rooms,
// draft cards after every fight, read enemy intents, and douse the Hollow
// Furnace before your lantern goes out. No assets, no network: every sprite
// is inline SVG, every sound is synthesized, every card is data.

import {
  CARD_DEFS, REWARD_POOL, RELICS, POTIONS,
  makeCard, starterDeck, cardName, cardText,
} from './cards.js';
import { ENEMY_DEFS, encounterFor, intentLabel, spriteSvg } from './enemies.js';
import { NODE_META, FLOORS, EVENTS, generateMap, reachableNodes } from './map.js';
import {
  startCombat, drawCards, resolveCard, beginPlayerTurn, endPlayerTurn,
  enemyActs, combatOutcome, rollCardRewards, damageEnemy, healHero, shuffle,
} from './combat.js';
import { sfx, setMuted, isMuted } from './audio.js';

// ------------------------------------------------------------------- utils
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const params = new URLSearchParams(location.search);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;');

// ------------------------------------------------------------------- state
let rng = mulberry32(1);
let screen = 'title'; // title | map | combat | reward | rest | event | shop | treasure | dead | victory
let run = null;
let combat = null;
let selectedUid = null;
let busy = false;
let combatLog = '';
let pendingReward = null;
let pendingEvent = null;
let eventResult = null;
let shopStock = null;
let restMode = 'choose';
let treasureLoot = null;
let lastHandTurn = -1;
let fxStagger = 0;
const pendingShakes = new Set();

function newRun(seed) {
  rng = mulberry32(seed);
  run = {
    seed, hp: 80, maxHp: 80, gold: 99,
    deck: starterDeck(), relics: [], potions: ['firePotion', null],
    map: generateMap(rng), currentNodeId: null, floor: 0,
    block: 0, strength: 0, weak: 0, vulnerable: 0, burn: 0, reflect: 0,
    stats: { kills: 0, cardsPlayed: 0, goldEarned: 0, combats: 0, floorsCleared: 0 },
  };
  combat = null;
  selectedUid = null;
  busy = false;
}

// ---------------------------------------------------------------------- fx
const fxLayer = document.getElementById('fx-layer');
function fx(kind, target, text) {
  const el = document.querySelector(`[data-fighter="${target}"]`);
  const rect = el ? el.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 3, width: 0 };
  const node = document.createElement('div');
  const cls = {
    dmg: 'fn-dmg', hurt: 'fn-hurt', burn: 'fn-hurt', block: 'fn-block',
    heal: 'fn-heal', status: 'fn-status', death: 'fn-status',
  }[kind] ?? 'fn-status';
  node.className = `float-num ${cls}`;
  node.textContent = kind === 'death' ? '💀' : text;
  node.style.left = `${rect.left + rect.width / 2 + (Math.random() - 0.5) * 44}px`;
  node.style.top = `${rect.top + 66}px`;
  node.style.animationDelay = `${fxStagger * 90}ms`;
  fxStagger++;
  fxLayer.appendChild(node);
  setTimeout(() => node.remove(), 1400 + fxStagger * 90);
  if (kind === 'dmg' || kind === 'hurt' || kind === 'burn') pendingShakes.add(String(target));
  if (kind === 'dmg') sfx.hit();
  if (kind === 'hurt') sfx.hurt();
  if (kind === 'burn') sfx.burn();
  if (kind === 'block') sfx.block();
  if (kind === 'heal') sfx.heal();
}
function flushFx() {
  fxStagger = 0;
  for (const target of pendingShakes) {
    const el = document.querySelector(`[data-fighter="${target}"]`);
    if (el) el.classList.add('hit');
  }
  pendingShakes.clear();
}
function banner(text) {
  const node = document.createElement('div');
  node.className = 'turn-banner';
  node.textContent = text;
  document.getElementById('stage').appendChild(node);
  setTimeout(() => node.remove(), 1200);
}

// ------------------------------------------------------------------ pieces
function cardHtml(card, { playable = true, selected = false, dealIn = false, keyHint = null, extraClass = '' } = {}) {
  const def = CARD_DEFS[card.defId];
  const rot = extraClass.includes('fan') ? '' : '';
  return `
  <button class="card ${def.type} rarity-${def.rarity} ${playable ? '' : 'unplayable'} ${selected ? 'selected' : ''} ${dealIn ? 'deal-in' : ''} ${extraClass}"
    data-card-uid="${card.uid}" ${rot} title="${esc(def.name)}">
    <span class="cost">${def.cost}</span>
    <span class="cname">${esc(def.name)}${card.upgraded ? '<span class="up">+</span>' : ''}</span>
    <span class="cart" style="background:${def.art}">${def.icon}</span>
    <span class="ctype"><span class="rar-${def.rarity}">${def.rarity}</span> · ${def.type}</span>
    <span class="ctext">${cardText(card)}</span>
    ${keyHint ? `<span class="key-hint">${keyHint}</span>` : ''}
  </button>`;
}

function statusPills(who, isHero) {
  const pills = [];
  if (who.burn > 0) pills.push(`<span class="status-pill st-burn" title="Burn: takes this much damage at the start of its turn, then Burn decreases by 1">🔥 Burn ${who.burn}</span>`);
  if (who.weak > 0) pills.push(`<span class="status-pill st-weak" title="Weak: attacks deal 25% less damage">💜 Weak ${who.weak}</span>`);
  if (who.vulnerable > 0) pills.push(`<span class="status-pill st-vuln" title="Vulnerable: takes 50% more attack damage">🎯 Vulnerable ${who.vulnerable}</span>`);
  if (who.strength > 0) pills.push(`<span class="status-pill st-str" title="Strength: attacks deal this much extra damage">💪 Strength ${who.strength}</span>`);
  if (isHero && who.reflect > 0) pills.push(`<span class="status-pill st-reflect" title="Reflect: attackers take this much damage back">🪞 Reflect ${who.reflect}</span>`);
  if (isHero && combat) {
    if (combat.powers.ironbark > 0) pills.push(`<span class="status-pill st-power" title="Ironbark Stance">🌲 Ironbark ${combat.powers.ironbark}</span>`);
    if (combat.powers.smolder > 0) pills.push(`<span class="status-pill st-power" title="Smolder">💨 Smolder ${combat.powers.smolder}</span>`);
    if (combat.powers.undying > 0) pills.push(`<span class="status-pill st-power" title="Undying Wick">🕯️ Undying ${combat.powers.undying}</span>`);
  }
  return `<div class="status-row">${pills.join('')}</div>`;
}

function renderTopbar() {
  const bar = document.getElementById('topbar');
  if (!run) {
    bar.innerHTML = `<div class="logo">EMBER DECK<small>DESCENT INTO THE ASHEN DEEP</small></div>`;
    return;
  }
  const hpPct = Math.max(0, (run.hp / run.maxHp) * 100);
  bar.innerHTML = `
    <div class="logo">EMBER DECK<small>DESCENT INTO THE ASHEN DEEP</small></div>
    <div class="hud">
      <span class="stat"><span class="heart">♥</span>
        <span class="hpbar"><i style="width:${hpPct}%"></i><span>${run.hp} / ${run.maxHp}</span></span>
      </span>
      <span class="stat coin">🪙 ${run.gold}</span>
      <span class="stat floor">Depth ${Math.min(run.floor + 1, FLOORS)} of ${FLOORS}</span>
      <span class="relic-row">${run.relics.map((id) => `<span class="relic" title="${esc(RELICS[id].name)} — ${esc(RELICS[id].text)}">${RELICS[id].icon}</span>`).join('')}</span>
      <span class="relic-row">${run.potions.map((id, i) => id
        ? `<button class="potion" data-potion="${i}" title="${esc(POTIONS[id].name)} — ${esc(POTIONS[id].text)}${screen === 'combat' ? ' (click to use)' : ''}">${POTIONS[id].icon}</button>`
        : '<span class="potion empty">🧪</span>').join('')}</span>
    </div>
    <div class="top-actions">
      <button class="chip-btn" data-action="deck">🃏 Deck (${run.deck.length})</button>
      <button class="chip-btn" data-action="help">? How to play</button>
      <button class="chip-btn" data-action="mute">${isMuted() ? '🔇' : '🔊'}</button>
    </div>`;
  bar.querySelector('[data-action="deck"]').onclick = () => showDeckOverlay('Your Deck', run.deck);
  bar.querySelector('[data-action="help"]').onclick = showHelpOverlay;
  bar.querySelector('[data-action="mute"]').onclick = () => { setMuted(!isMuted()); renderTopbar(); };
  bar.querySelectorAll('[data-potion]').forEach((btn) => {
    btn.onclick = () => usePotion(Number(btn.dataset.potion));
  });
}

// ------------------------------------------------------------------ screens
function render() {
  renderTopbar();
  const stage = document.getElementById('stage');
  const views = {
    title: viewTitle, map: viewMap, combat: viewCombat, reward: viewReward,
    rest: viewRest, event: viewEvent, shop: viewShop, treasure: viewTreasure,
    dead: viewDead, victory: viewVictory,
  };
  stage.innerHTML = views[screen]();
  bindScreen();
  flushFx();
}

function viewTitle() {
  return `
  <section class="screen center-screen">
    <div class="title-lantern">🏮</div>
    <h1 class="game-title">EMBER DECK</h1>
    <p class="game-subtitle">— Descent into the Ashen Deep —</p>
    <p class="sub" style="max-width:620px;color:var(--ink-dim);line-height:1.65">
      The Hollow Furnace has swallowed the sun. You are the last Lantern Keeper,
      descending nine depths with a deck of ember cards. Draft your deck room by
      room, read every enemy's intent, and douse the Furnace before your light dies.
    </p>
    <button class="big-btn" data-action="start">BEGIN THE DESCENT</button>
    <div class="howto">
      <b>How to play:</b> each turn you have <b>3 Energy</b> and draw <b>5 cards</b>.
      Click a card to play it — attack cards then ask for a target. Enemies telegraph
      their next move above their heads: <b>⚔️ attack</b>, <b>🛡️ defend</b>, <b>☠️ debuff</b>.
      <b>Block</b> fades at the start of your turn, <b>Burn</b> ticks every turn, and HP
      carries between fights — so rest at campfires, hunt elites for relics, and
      build a deck that burns brighter than the dark. Keys <b>1–9</b> play cards,
      <b>E</b> ends the turn.
    </div>
    <p class="seed-line">A complete roguelike deckbuilder · branching map · 23 cards · 8 relics · one very large furnace</p>
  </section>`;
}

function viewMap() {
  const reachable = new Set(reachableNodes(run.map, run.currentNodeId).map((n) => n.id));
  const yFor = (floor) => 5.5 + (floor / (FLOORS - 1)) * 88;
  let edges = '';
  for (const node of run.map.nodes) {
    for (const nextId of node.next) {
      const target = run.map.byId.get(nextId);
      const taken = node.done && target.done;
      const open = node.id === run.currentNodeId && reachable.has(nextId);
      edges += `<line class="map-edge ${taken ? 'taken' : ''} ${open ? 'open' : ''}"
        x1="${node.x * 100}" y1="${yFor(node.floor)}" x2="${target.x * 100}" y2="${yFor(target.floor)}"
        vector-effect="non-scaling-stroke"/>`;
    }
  }
  const nodes = run.map.nodes.map((node) => {
    const meta = NODE_META[node.type];
    const cls = [
      'map-node', node.type,
      node.done ? 'done' : '',
      node.id === run.currentNodeId ? 'here' : '',
      reachable.has(node.id) ? 'reachable' : '',
    ].join(' ');
    return `<button class="${cls}" data-node="${node.id}"
      style="left:${node.x * 100}%;top:${yFor(node.floor)}%"
      title="${meta.label} — depth ${node.floor + 1}">${meta.icon}<small>${node.type === 'boss' ? 'Boss' : meta.label}</small></button>`;
  }).join('');
  const depthLabels = Array.from({ length: FLOORS }, (_, f) =>
    `<span class="depth-label" style="top:calc(${yFor(f)}% - 7px)">${f === FLOORS - 1 ? 'The Furnace' : `Depth ${f + 1}`}</span>`).join('');
  return `
  <section class="screen">
    <div class="map-wrap">
      <aside class="map-side">
        <h2>The Descent</h2>
        <p>${run.currentNodeId === null
          ? 'Choose your first room. Every road down is a different deck, a different death, a different story.'
          : 'The way behind you is ash. Choose the next room — elites guard relics, campfires mend, and the Furnace waits below.'}</p>
        <div class="legend">
          ${Object.entries(NODE_META).map(([, m]) => `<span><i>${m.icon}</i>${m.label}</span>`).join('')}
        </div>
        <p>♥ ${run.hp}/${run.maxHp} &nbsp;·&nbsp; 🪙 ${run.gold} gold<br>🃏 ${run.deck.length} cards in deck<br>🏺 ${run.relics.length} relics carried</p>
        <button class="ghost-btn" data-action="deck-side">View deck</button>
      </aside>
      <div class="map-board">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">${edges}</svg>
        ${depthLabels}${nodes}
      </div>
    </div>
  </section>`;
}

function fighterHtml(enemy, index) {
  const intent = intentLabel(enemy);
  const hpPct = Math.max(0, (enemy.hp / enemy.maxHp) * 100);
  const targeting = selectedUid !== null && enemy.hp > 0;
  return `
  <div class="fighter ${index % 2 ? 'bob2' : 'bob'} ${enemy.hp <= 0 ? 'dead' : ''} ${targeting ? 'targetable' : ''}"
       data-fighter="${enemy.id}" data-enemy="${enemy.id}">
    ${enemy.hp > 0 ? `<div class="intent ${intent.cls}" title="Intent: ${intent.caption}">${intent.icon} ${intent.text}<small>${intent.caption}</small></div>` : ''}
    <div class="sprite">${spriteSvg(enemy.sprite)}</div>
    ${enemy.block > 0 ? `<div class="block-badge">🛡️${enemy.block}</div>` : ''}
    <div class="nameplate">${esc(enemy.name)}</div>
    <div class="fighter-hp"><i style="width:${hpPct}%"></i><span>${enemy.hp} / ${enemy.maxHp}</span></div>
    ${statusPills(enemy, false)}
  </div>`;
}

function viewCombat() {
  const newHand = combat.turn !== lastHandTurn;
  const mid = (combat.hand.length - 1) / 2;
  const hand = combat.hand.map((card, i) => {
    const def = CARD_DEFS[card.defId];
    const angle = (i - mid) * 3.2;
    const lift = Math.abs(i - mid) * 4;
    const html = cardHtml(card, {
      playable: def.cost <= combat.energy && !busy,
      selected: card.uid === selectedUid,
      dealIn: newHand,
      keyHint: i < 9 ? String(i + 1) : null,
    });
    return html.replace('data-card-uid', `style="transform:rotate(${angle}deg) translateY(${lift}px);animation-delay:${i * 60}ms" data-card-uid`);
  }).join('');
  lastHandTurn = combat.turn;
  const heroHpPct = Math.max(0, (run.hp / run.maxHp) * 100);
  return `
  <section class="screen">
    <div class="arena">
      <div class="floor-line"></div>
      <div class="combat-log">${esc(combatLog)}</div>
      <div class="hero-zone">
        <div class="fighter bob" data-fighter="hero">
          <div class="sprite">${spriteSvg('hero')}</div>
          ${run.block > 0 ? `<div class="block-badge">🛡️${run.block}</div>` : ''}
          <div class="nameplate">The Lantern Keeper</div>
          <div class="fighter-hp hero"><i style="width:${heroHpPct}%"></i><span>${run.hp} / ${run.maxHp}</span></div>
          ${statusPills(run, true)}
        </div>
      </div>
      <div class="enemy-zone">${combat.enemies.map(fighterHtml).join('')}</div>
    </div>
    <div class="hand-zone">
      <div class="energy-orb" title="Energy: spend it to play cards; refills each turn">
        <b>${combat.energy}</b><small>ENERGY</small>
      </div>
      <div class="pile draw" data-pile="draw" title="Draw pile — click to peek">
        <div class="stack">🃏</div><label>Draw <b>${combat.drawPile.length}</b></label>
      </div>
      <div class="hand">${hand || '<p style="color:var(--ink-dim);font-style:italic;padding-bottom:70px">Your hand is empty — end the turn.</p>'}</div>
      <div class="pile discard" data-pile="discard" title="Discard pile — click to peek">
        <div class="stack">🗑️</div><label>Discard <b>${combat.discardPile.length}</b></label>
      </div>
      <button class="end-turn" data-action="end-turn" ${busy ? 'disabled' : ''}>End Turn<small>PRESS E</small></button>
    </div>
  </section>`;
}

function viewReward() {
  const r = pendingReward;
  return `
  <section class="screen panel-screen">
    <h2>${r.title}</h2>
    <div class="loot-line">
      <span class="loot">🪙 +${r.gold} gold</span>
      ${r.relic ? `<span class="loot">${RELICS[r.relic].icon} ${esc(RELICS[r.relic].name)} — ${esc(RELICS[r.relic].text)}</span>` : ''}
      ${r.potion ? `<span class="loot">${POTIONS[r.potion].icon} ${esc(POTIONS[r.potion].name)}</span>` : ''}
    </div>
    <p class="sub">Choose a card to add to your deck — or keep it lean and skip.</p>
    <div class="reward-cards">
      ${r.choices.map((id) => cardHtml(makeCardPreview(id), { extraClass: 'reward-pick' })).join('')}
    </div>
    <button class="ghost-btn" data-action="skip-reward">Skip — keep the deck lean</button>
  </section>`;
}
// Reward previews must not consume real uids that collide with the deck.
let previewUid = -1;
function makeCardPreview(defId) { return { uid: previewUid--, defId, upgraded: false }; }

function viewRest() {
  if (restMode === 'upgrade') {
    const upgradable = run.deck.filter((c) => !c.upgraded);
    return `
    <section class="screen panel-screen">
      <h2>Temper a Card</h2>
      <p class="sub">Hold one card in the campfire's heart until it glows. Upgraded cards are stronger forever.</p>
      <div class="deck-grid">
        ${upgradable.map((c) => cardHtml(c, { extraClass: 'pickable static' })).join('') || '<p>Every card already glows.</p>'}
      </div>
      <button class="ghost-btn" data-action="rest-back">Back</button>
    </section>`;
  }
  const healAmt = Math.round(run.maxHp * 0.3);
  return `
  <section class="screen panel-screen">
    <div class="title-lantern">🔥</div>
    <h2>Campfire</h2>
    <p class="sub">A pocket of calm in the Deep. The fire asks nothing. Choose how to spend the quiet.</p>
    <div class="choice-row">
      <button class="choice-card" data-action="rest-heal">
        <span class="big-icon">🛌</span><h3>Rest</h3>
        <p>Heal <b>${healAmt} HP</b> (30% of max). You are at ${run.hp}/${run.maxHp}.</p>
      </button>
      <button class="choice-card" data-action="rest-upgrade">
        <span class="big-icon">⚒️</span><h3>Temper</h3>
        <p>Upgrade one card in your deck permanently.</p>
      </button>
    </div>
  </section>`;
}

function viewEvent() {
  const ev = pendingEvent;
  if (eventResult !== null) {
    return `
    <section class="screen panel-screen">
      <div class="title-lantern">${ev.icon}</div>
      <h2>${esc(ev.title)}</h2>
      <p class="sub">${esc(eventResult)}</p>
      <button class="big-btn" data-action="event-continue">DESCEND</button>
    </section>`;
  }
  return `
  <section class="screen panel-screen">
    <div class="title-lantern">${ev.icon}</div>
    <h2>${esc(ev.title)}</h2>
    <p class="sub">${esc(ev.body)}</p>
    <div class="choice-row">
      ${ev.choices.map((choice, i) => `
        <button class="choice-card" data-event-choice="${i}" ${choice.cost && run.gold < choice.cost ? 'disabled' : ''}>
          <h3>${esc(choice.label)}</h3>
          <p>${esc(choice.detail)}${choice.cost && run.gold < choice.cost ? `<br>(needs ${choice.cost} gold)` : ''}</p>
        </button>`).join('')}
    </div>
  </section>`;
}

function viewShop() {
  const s = shopStock;
  return `
  <section class="screen panel-screen">
    <h2>🪙 The Ash Peddler</h2>
    <p class="sub">"Cards, relics, potions — everything the Deep coughs up, priced fair." You carry <b>${run.gold} gold</b>.</p>
    <div class="shop-grid">
      ${s.cards.map((item, i) => `
        <div class="shop-item ${item.sold ? 'sold' : ''}">
          ${cardHtml(makeCardPreview(item.defId), { extraClass: 'static' })}
          <button class="chip-btn" data-shop-card="${i}" ${item.sold || run.gold < item.price ? 'disabled' : ''}>Buy · <span class="price">${item.price}🪙</span></button>
        </div>`).join('')}
      ${s.relic ? `
        <div class="shop-item ${s.relic.sold ? 'sold' : ''}">
          <button class="choice-card" style="width:172px" data-shop-relic ${s.relic.sold || run.gold < s.relic.price ? 'disabled' : ''}>
            <span class="big-icon">${RELICS[s.relic.id].icon}</span>
            <h3>${esc(RELICS[s.relic.id].name)}</h3>
            <p>${esc(RELICS[s.relic.id].text)}</p>
          </button>
          <span class="price">${s.relic.price}🪙</span>
        </div>` : ''}
      <div class="shop-item ${s.removeUsed ? 'sold' : ''}">
        <button class="choice-card" style="width:172px" data-shop-remove ${s.removeUsed || run.gold < 75 ? 'disabled' : ''}>
          <span class="big-icon">✂️</span>
          <h3>Card Removal</h3>
          <p>The peddler burns one card from your deck. A lean deck draws its best cards more often.</p>
        </button>
        <span class="price">75🪙</span>
      </div>
    </div>
    <button class="big-btn" data-action="shop-leave">LEAVE &amp; DESCEND</button>
  </section>`;
}

function viewTreasure() {
  return `
  <section class="screen panel-screen">
    <div class="title-lantern">🎁</div>
    <h2>A Forgotten Cache</h2>
    <p class="sub">Some earlier Keeper hid supplies here and never came back. Their loss, your light.</p>
    <div class="loot-line">
      <span class="loot">🪙 +${treasureLoot.gold} gold</span>
      ${treasureLoot.relic ? `<span class="loot">${RELICS[treasureLoot.relic].icon} ${esc(RELICS[treasureLoot.relic].name)} — ${esc(RELICS[treasureLoot.relic].text)}</span>` : ''}
      ${treasureLoot.potion ? `<span class="loot">${POTIONS[treasureLoot.potion].icon} ${esc(POTIONS[treasureLoot.potion].name)}</span>` : ''}
    </div>
    <button class="big-btn" data-action="treasure-continue">DESCEND</button>
  </section>`;
}

function endStatsHtml() {
  const s = run.stats;
  return `<div class="end-stats">
    <div class="stat-box"><b>${s.floorsCleared}</b><span>Depths cleared</span></div>
    <div class="stat-box"><b>${s.kills}</b><span>Foes felled</span></div>
    <div class="stat-box"><b>${s.cardsPlayed}</b><span>Cards played</span></div>
    <div class="stat-box"><b>${run.deck.length}</b><span>Cards drafted</span></div>
    <div class="stat-box"><b>${run.relics.length}</b><span>Relics</span></div>
  </div>`;
}

function viewDead() {
  return `
  <section class="screen center-screen">
    <div class="title-lantern">🕯️</div>
    <h1 class="game-title death-title" style="font-size:62px">THE LIGHT DIES</h1>
    <p class="sub" style="color:var(--ink-dim);max-width:560px;line-height:1.65">
      Your lantern gutters out at depth ${run.floor + 1}. The Deep keeps your deck —
      but every descent teaches the next Keeper something.
    </p>
    ${endStatsHtml()}
    <button class="big-btn" data-action="restart">LIGHT A NEW LANTERN</button>
  </section>`;
}

function viewVictory() {
  return `
  <section class="screen center-screen">
    <div class="title-lantern">🌅</div>
    <h1 class="game-title victory-title" style="font-size:62px">DAWN RETURNS</h1>
    <p class="sub" style="color:var(--ink-dim);max-width:580px;line-height:1.65">
      The Hollow Furnace cracks, sighs, and goes dark. Somewhere far above,
      the sun remembers the way back. The last Lantern Keeper climbs toward morning.
    </p>
    ${endStatsHtml()}
    <button class="big-btn" data-action="restart">DESCEND AGAIN</button>
  </section>`;
}

// ------------------------------------------------------------------ overlays
function showOverlay(html) {
  const overlay = document.getElementById('overlay');
  overlay.innerHTML = html;
  overlay.hidden = false;
  overlay.querySelector('[data-close]')?.addEventListener('click', hideOverlay);
  overlay.onclick = (e) => { if (e.target === overlay) hideOverlay(); };
}
function hideOverlay() {
  const overlay = document.getElementById('overlay');
  overlay.hidden = true;
  overlay.innerHTML = '';
}
function showDeckOverlay(title, cards) {
  const sorted = [...cards].sort((a, b) => cardName(a).localeCompare(cardName(b)));
  showOverlay(`
    <div class="overlay-box">
      <h2>${esc(title)} <span style="font-size:15px;color:var(--ink-dim)">${cards.length} cards</span>
        <button class="chip-btn" data-close>Close ✕</button></h2>
      <div class="overlay-scroll"><div class="deck-grid">
        ${sorted.map((c) => cardHtml(c, { extraClass: 'static' })).join('') || '<p>Empty.</p>'}
      </div></div>
    </div>`);
}
function showHelpOverlay() {
  showOverlay(`
    <div class="overlay-box">
      <h2>How to play <button class="chip-btn" data-close>Close ✕</button></h2>
      <div class="overlay-scroll howto" style="max-width:none">
        <p><b>The run:</b> descend 9 depths of branching rooms to the Hollow Furnace.
        HP, gold, relics and your deck persist between rooms; death ends the run.</p>
        <p><b>Combat:</b> 3 Energy and 5 cards each turn. Click a card to play it;
        targeted cards then wait for you to click an enemy (Esc cancels). Keys 1–9
        play cards, E ends the turn. Unplayed cards are discarded.</p>
        <p><b>Intents:</b> the pill above each enemy is its next move — ⚔️ attack
        (with exact damage), 🛡️ defend, ⬆️ buff, ☠️ debuff, 👹 summon. Plan around it.</p>
        <p><b>Statuses:</b> <b>Block</b> absorbs damage and fades at your turn's start.
        <b>Burn</b> ticks at the start of the owner's turn, then drops by 1.
        <b>Weak</b> cuts attack damage 25%; <b>Vulnerable</b> adds 50% taken;
        <b>Strength</b> adds flat damage; <b>Reflect</b> punishes attackers.
        <b>Exhaust</b> cards leave the fight after one use; <b>Powers</b> last the combat.</p>
        <p><b>Deckbuilding:</b> after each fight, draft 1 of 3 cards (or skip — lean
        decks draw their best cards more often). Elites and caches grant relics.
        Campfires heal or upgrade a card. The Peddler sells cards, relics and
        card removal. Potions (top bar) are free actions in combat.</p>
      </div>
    </div>`);
}

// ------------------------------------------------------------------ flow
function gainGold(amount) {
  const total = Math.round(amount * (run.relics.includes('luckyCinder') ? 1.4 : 1));
  run.gold += total;
  run.stats.goldEarned += total;
  return total;
}
function gainRelic(id) {
  if (!id || run.relics.includes(id)) return null;
  run.relics.push(id);
  if (id === 'heartOfCoal') { run.maxHp += 12; run.hp = Math.min(run.maxHp, run.hp + 12); }
  return id;
}
function randomRelic() {
  const owned = new Set(run.relics);
  const available = Object.keys(RELICS).filter((id) => !owned.has(id));
  return available.length ? available[Math.floor(rng() * available.length)] : null;
}
function gainPotion() {
  const slot = run.potions.indexOf(null);
  if (slot === -1) return null;
  const ids = Object.keys(POTIONS);
  const id = ids[Math.floor(rng() * ids.length)];
  run.potions[slot] = id;
  return id;
}

function enterNode(node) {
  run.currentNodeId = node.id;
  run.floor = node.floor;
  node.done = true;
  run.stats.floorsCleared = Math.max(run.stats.floorsCleared, node.floor);
  selectedUid = null;
  if (node.type === 'battle' || node.type === 'elite' || node.type === 'boss') {
    beginCombat(node.type);
  } else if (node.type === 'rest') {
    restMode = 'choose';
    screen = 'rest';
    render();
  } else if (node.type === 'event') {
    pendingEvent = EVENTS[Math.floor(rng() * EVENTS.length)];
    eventResult = null;
    screen = 'event';
    render();
  } else if (node.type === 'shop') {
    shopStock = rollShop();
    screen = 'shop';
    render();
  } else if (node.type === 'treasure') {
    treasureLoot = { gold: gainGold(35 + Math.floor(rng() * 30)), relic: gainRelic(randomRelic()), potion: gainPotion() };
    sfx.coin();
    screen = 'treasure';
    render();
  }
}

function beginCombat(kind) {
  const defIds = encounterFor(run.floor, kind, rng);
  combat = startCombat(run, defIds, run.floor, rng);
  run.stats.combats++;
  lastHandTurn = -1;
  combatLog = kind === 'boss'
    ? 'The Hollow Furnace opens its burning mouth. End this.'
    : kind === 'elite'
      ? 'An elite of the Deep blocks the way — relics reward the bold.'
      : `Depth ${run.floor + 1}. Something stirs in the ash…`;
  screen = 'combat';
  beginPlayerTurn(run, combat, rng, fx);
  render();
  banner(kind === 'boss' ? 'THE FURNACE' : 'YOUR TURN');
  sfx.turn();
}

async function afterCombat(won) {
  busy = true;
  render();
  await sleep(750);
  busy = false;
  const node = run.map.byId.get(run.currentNodeId);
  if (!won) {
    screen = 'dead';
    sfx.defeat();
    render();
    return;
  }
  if (node.type === 'boss') {
    run.stats.floorsCleared = FLOORS;
    screen = 'victory';
    sfx.victory();
    render();
    return;
  }
  if (run.relics.includes('sootCloak')) run.hp = Math.min(run.maxHp, run.hp + 3);
  const gold = gainGold(node.type === 'elite' ? 42 + Math.floor(rng() * 22) : 16 + Math.floor(rng() * 16));
  const relic = node.type === 'elite' ? gainRelic(randomRelic()) : null;
  const potion = rng() < 0.32 ? gainPotion() : null;
  const choiceCount = run.relics.includes('gildedTongs') ? 4 : 3;
  pendingReward = {
    title: node.type === 'elite' ? 'Elite Felled!' : 'Victory!',
    gold, relic, potion,
    choices: rollCardRewards(run, REWARD_POOL, rng, choiceCount),
  };
  sfx.coin();
  screen = 'reward';
  render();
}

function checkCombatEnd() {
  const outcome = combatOutcome(run, combat);
  if (outcome) {
    combat.over = true;
    afterCombat(outcome === 'won');
    return true;
  }
  return false;
}

function playCard(card, targetId) {
  const def = CARD_DEFS[card.defId];
  if (busy || combat.over || def.cost > combat.energy) return;
  combat.energy -= def.cost;
  combat.hand = combat.hand.filter((c) => c.uid !== card.uid);
  selectedUid = null;
  sfx.cardPlay();
  resolveCard(run, combat, card, targetId, rng, fx);
  if (def.type === 'power' || cardFxExhaust(card)) combat.exhaustPile.push(card);
  else combat.discardPile.push(card);
  combatLog = `You play ${cardName(card)}.`;
  render();
  checkCombatEnd();
}
function cardFxExhaust(card) {
  const def = CARD_DEFS[card.defId];
  return Boolean((card.upgraded ? { ...def.base, ...def.up } : def.base).exhaust);
}

function clickCard(uid) {
  if (busy || screen !== 'combat' || combat.over) return;
  const card = combat.hand.find((c) => c.uid === uid);
  if (!card) return;
  const def = CARD_DEFS[card.defId];
  if (def.cost > combat.energy) { combatLog = 'Not enough Energy.'; render(); return; }
  if (def.target === 'enemy') {
    const living = combat.enemies.filter((e) => e.hp > 0);
    if (living.length === 1) { playCard(card, living[0].id); return; }
    selectedUid = selectedUid === uid ? null : uid;
    combatLog = selectedUid ? `Choose a target for ${cardName(card)}.` : '';
    sfx.select();
    render();
    return;
  }
  playCard(card, null);
}

async function endTurn() {
  if (busy || screen !== 'combat' || combat.over) return;
  busy = true;
  selectedUid = null;
  endPlayerTurn(run, combat);
  combatLog = 'The Deep moves…';
  render();
  banner('ENEMY TURN');
  await sleep(620);
  for (const enemy of [...combat.enemies]) {
    if (run.hp <= 0) break;
    if (enemy.hp <= 0) continue;
    const el = document.querySelector(`[data-fighter="${enemy.id}"]`);
    if (el && enemy.intent?.kind === 'attack') el.classList.add('lunge');
    const log = enemyActs(run, combat, enemy, rng, fx);
    if (log) combatLog = log;
    await sleep(240);
    render();
    if (checkCombatEnd()) { busy = false; return; }
    await sleep(520);
  }
  busy = false;
  beginPlayerTurn(run, combat, rng, fx);
  combatLog = `Turn ${combat.turn}. The lantern steadies.`;
  render();
  if (checkCombatEnd()) return;
  banner('YOUR TURN');
  sfx.turn();
}

function usePotion(index) {
  if (screen !== 'combat' || busy || combat.over) return;
  const id = run.potions[index];
  if (!id) return;
  run.potions[index] = null;
  if (id === 'firePotion') {
    const living = combat.enemies.filter((e) => e.hp > 0);
    const target = living[Math.floor(rng() * living.length)];
    if (target) damageEnemy(run, combat, target, 14, fx);
    combatLog = 'The Fire Potion shatters in a bloom of flame.';
  } else if (id === 'wardPotion') {
    run.block += 12;
    fx('block', 'hero', '🛡️ +12');
    combatLog = 'A ward of ash wraps around you.';
  } else if (id === 'vigorPotion') {
    combat.energy += 2;
    drawCards(combat, 2, rng);
    combatLog = 'Vigor surges through your arm.';
  } else if (id === 'mendingPotion') {
    healHero(run, 10, fx);
    combatLog = 'Warmth spreads from the mending draught.';
  }
  sfx.cardPlay();
  render();
  checkCombatEnd();
}

function rollShop() {
  const priceFor = (rarity) => ({ common: 45, uncommon: 70, rare: 130 }[rarity] ?? 60)
    + Math.floor(rng() * 16);
  const picks = rollCardRewards(run, REWARD_POOL, rng, 3);
  const relicId = randomRelic();
  return {
    cards: picks.map((defId) => ({ defId, price: priceFor(CARD_DEFS[defId].rarity), sold: false })),
    relic: relicId ? { id: relicId, price: 150 + Math.floor(rng() * 40), sold: false } : null,
    removeUsed: false,
  };
}

function applyEventChoice(choice) {
  const e = choice.effect;
  const notes = [];
  if (choice.cost) { run.gold -= choice.cost; notes.push(`You pay ${choice.cost} gold.`); }
  if (e.heal) { const h = Math.min(run.maxHp - run.hp, e.heal); run.hp += h; notes.push(`You heal ${h} HP.`); }
  if (e.selfHarm) { run.hp = Math.max(1, run.hp - e.selfHarm); notes.push(`The flame bites: lose ${e.selfHarm} HP.`); }
  if (e.gambleHarm && rng() < 0.5) { run.hp = Math.max(1, run.hp - e.gambleHarm); notes.push(`Something in the water bites: lose ${e.gambleHarm} HP.`); }
  if (e.gold) notes.push(`You gain ${gainGold(e.gold)} gold.`);
  if (e.relic) { const id = gainRelic(randomRelic()); notes.push(id ? `You gain the ${RELICS[id].name}.` : 'The flame offers nothing new.'); }
  if (e.maxHp) { run.maxHp += e.maxHp; run.hp += e.maxHp; notes.push(`Max HP rises by ${e.maxHp}.`); }
  if (e.upgradeRandom) {
    const candidates = run.deck.filter((c) => !c.upgraded);
    if (candidates.length) {
      const card = candidates[Math.floor(rng() * candidates.length)];
      card.upgraded = true;
      notes.push(`${cardName(card)} glows with fresh tempering.`);
    } else notes.push('Every card already glows.');
  }
  if (e.rareCard) {
    const rares = REWARD_POOL.filter((id) => CARD_DEFS[id].rarity === 'rare');
    const id = rares[Math.floor(rng() * rares.length)];
    run.deck.push(makeCard(id));
    notes.push(`${CARD_DEFS[id].name} joins your deck.`);
  }
  if (e.removeRandom && run.deck.length > 5) {
    const [removed] = run.deck.splice(Math.floor(rng() * run.deck.length), 1);
    notes.push(`${cardName(removed)} crumbles to ash.`);
  }
  eventResult = notes.join(' ') || 'You walk on, lantern high.';
  sfx.coin();
  render();
}

// ------------------------------------------------------------------ binding
function bindScreen() {
  const stage = document.getElementById('stage');
  stage.querySelector('[data-action="start"]')?.addEventListener('click', () => {
    newRun(Math.floor(Math.random() * 1e9));
    screen = 'map';
    sfx.turn();
    render();
  });
  stage.querySelector('[data-action="restart"]')?.addEventListener('click', () => {
    newRun(Math.floor(Math.random() * 1e9));
    screen = 'map';
    render();
  });
  stage.querySelector('[data-action="deck-side"]')?.addEventListener('click', () => showDeckOverlay('Your Deck', run.deck));

  stage.querySelectorAll('[data-node]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const node = run.map.byId.get(Number(btn.dataset.node));
      const reachable = reachableNodes(run.map, run.currentNodeId).some((n) => n.id === node.id);
      if (reachable) { sfx.select(); enterNode(node); }
    });
  });

  stage.querySelectorAll('.hand .card').forEach((el) => {
    el.addEventListener('click', () => clickCard(Number(el.dataset.cardUid)));
  });
  stage.querySelectorAll('[data-enemy]').forEach((el) => {
    el.addEventListener('click', () => {
      if (selectedUid === null || busy) return;
      const card = combat.hand.find((c) => c.uid === selectedUid);
      if (card) playCard(card, Number(el.dataset.enemy));
    });
  });
  stage.querySelector('[data-action="end-turn"]')?.addEventListener('click', endTurn);
  stage.querySelectorAll('[data-pile]').forEach((el) => {
    el.addEventListener('click', () => {
      if (el.dataset.pile === 'draw') showDeckOverlay('Draw Pile', shuffle(combat.drawPile, rng));
      else showDeckOverlay('Discard Pile', combat.discardPile);
    });
  });

  stage.querySelectorAll('.reward-pick').forEach((el, i) => {
    el.addEventListener('click', () => {
      const defId = pendingReward.choices[i];
      run.deck.push(makeCard(defId));
      sfx.coin();
      screen = 'map';
      render();
    });
  });
  stage.querySelector('[data-action="skip-reward"]')?.addEventListener('click', () => {
    screen = 'map';
    render();
  });

  stage.querySelector('[data-action="rest-heal"]')?.addEventListener('click', () => {
    run.hp = Math.min(run.maxHp, run.hp + Math.round(run.maxHp * 0.3));
    sfx.heal();
    screen = 'map';
    render();
  });
  stage.querySelector('[data-action="rest-upgrade"]')?.addEventListener('click', () => {
    restMode = 'upgrade';
    render();
  });
  stage.querySelector('[data-action="rest-back"]')?.addEventListener('click', () => {
    restMode = 'choose';
    render();
  });
  if (screen === 'rest' && restMode === 'upgrade') {
    stage.querySelectorAll('.deck-grid .card').forEach((el) => {
      el.addEventListener('click', () => {
        const card = run.deck.find((c) => c.uid === Number(el.dataset.cardUid));
        if (card && !card.upgraded) {
          card.upgraded = true;
          sfx.heal();
          screen = 'map';
          render();
        }
      });
    });
  }

  stage.querySelectorAll('[data-event-choice]').forEach((btn) => {
    btn.addEventListener('click', () => applyEventChoice(pendingEvent.choices[Number(btn.dataset.eventChoice)]));
  });
  stage.querySelector('[data-action="event-continue"]')?.addEventListener('click', () => {
    screen = 'map';
    render();
  });
  stage.querySelector('[data-action="treasure-continue"]')?.addEventListener('click', () => {
    screen = 'map';
    render();
  });

  stage.querySelectorAll('[data-shop-card]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = shopStock.cards[Number(btn.dataset.shopCard)];
      if (item.sold || run.gold < item.price) return;
      run.gold -= item.price;
      item.sold = true;
      run.deck.push(makeCard(item.defId));
      sfx.coin();
      render();
    });
  });
  stage.querySelector('[data-shop-relic]')?.addEventListener('click', () => {
    const item = shopStock.relic;
    if (!item || item.sold || run.gold < item.price) return;
    run.gold -= item.price;
    item.sold = true;
    gainRelic(item.id);
    sfx.coin();
    render();
  });
  stage.querySelector('[data-shop-remove]')?.addEventListener('click', () => {
    if (shopStock.removeUsed || run.gold < 75) return;
    showOverlay(`
      <div class="overlay-box">
        <h2>Burn a card <span style="font-size:15px;color:var(--ink-dim)">75 gold</span>
          <button class="chip-btn" data-close>Cancel ✕</button></h2>
        <div class="overlay-scroll"><div class="deck-grid">
          ${run.deck.map((c) => cardHtml(c, { extraClass: 'pickable static' })).join('')}
        </div></div>
      </div>`);
    document.querySelectorAll('#overlay .deck-grid .card').forEach((el) => {
      el.addEventListener('click', () => {
        const uid = Number(el.dataset.cardUid);
        run.deck = run.deck.filter((c) => c.uid !== uid);
        run.gold -= 75;
        shopStock.removeUsed = true;
        hideOverlay();
        sfx.burn();
        render();
      });
    });
  });
  stage.querySelector('[data-action="shop-leave"]')?.addEventListener('click', () => {
    screen = 'map';
    render();
  });
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    hideOverlay();
    if (selectedUid !== null) { selectedUid = null; render(); }
    return;
  }
  if (screen === 'title' && (e.key === 'Enter' || e.key === ' ')) {
    newRun(Math.floor(Math.random() * 1e9));
    screen = 'map';
    render();
    return;
  }
  if (screen !== 'combat' || busy) return;
  if (e.key === 'e' || e.key === 'E' || e.key === ' ') {
    e.preventDefault();
    endTurn();
    return;
  }
  const index = Number(e.key) - 1;
  if (index >= 0 && index < combat.hand.length) clickCard(combat.hand[index].uid);
});

// ------------------------------------------------------------- ember field
function startEmberField() {
  const canvas = document.getElementById('embers');
  const ctx = canvas.getContext('2d');
  let w = 0; let h = 0;
  const resize = () => { w = canvas.width = innerWidth; h = canvas.height = innerHeight; };
  resize();
  addEventListener('resize', resize);
  const motes = Array.from({ length: 90 }, () => ({
    x: Math.random(), y: Math.random(), r: 0.8 + Math.random() * 2.4,
    speed: 0.00012 + Math.random() * 0.00045, sway: Math.random() * Math.PI * 2,
  }));
  const frame = (t) => {
    ctx.clearRect(0, 0, w, h);
    for (const mote of motes) {
      mote.y -= mote.speed * 16;
      if (mote.y < -0.02) { mote.y = 1.02; mote.x = Math.random(); }
      const x = (mote.x + Math.sin(t / 1600 + mote.sway) * 0.008) * w;
      const y = mote.y * h;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, mote.r * 4);
      glow.addColorStop(0, 'rgba(255,190,100,.85)');
      glow.addColorStop(1, 'rgba(255,110,40,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, mote.r * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// ------------------------------------------------------- screenshot staging
// ?shot=combat|map|reward|boss&seed=N stages a deterministic, rich mid-run
// moment so screenshots show the real game at its most complete.
function stageShot(kind) {
  document.body.classList.add('shot-mode');
  newRun(Number(params.get('seed') ?? 7));
  run.relics = ['brassLantern', 'emberAmulet', 'ironSoles'];
  run.potions = ['firePotion', 'wardPotion'];
  run.gold = 168;
  run.deck.push(
    makeCard('cinderFlurry'), makeCard('backdraft'), makeCard('smolder'),
    makeCard('ashenGuard', true), makeCard('fanFlames'), makeCard('moltenCore'),
  );

  if (kind === 'map') {
    // Walk a plausible road down the first four depths.
    let node = run.map.rows[0][1];
    for (let depth = 0; depth < 4; depth++) {
      node.done = true;
      run.currentNodeId = node.id;
      run.floor = node.floor;
      const nexts = node.next.map((id) => run.map.byId.get(id));
      node = nexts[Math.floor(nexts.length / 2)];
    }
    run.hp = 54;
    screen = 'map';
    render();
    return;
  }

  if (kind === 'reward') {
    run.floor = 4;
    run.hp = 47;
    gainRelic('sootCloak');
    pendingReward = {
      title: 'Elite Felled!', gold: 58, relic: 'sootCloak', potion: 'vigorPotion',
      choices: ['emberNova', 'ironbark', 'phoenixStrike'],
    };
    run.potions = ['firePotion', 'vigorPotion'];
    screen = 'reward';
    render();
    return;
  }

  const boss = kind === 'boss';
  run.floor = boss ? FLOORS - 1 : 5;
  run.hp = boss ? 41 : 56;
  combat = startCombat(run, boss ? ['hollowFurnace'] : ['forgeKnight', 'ashImp'], run.floor, rng);
  screen = 'combat';
  beginPlayerTurn(run, combat, rng, () => {});
  // Stage a hand worth reading: burn engine pieces plus defence.
  combat.hand = [
    makeCard('fanFlames'), makeCard('emberJab', true), makeCard('ashenGuard', true),
    makeCard('cinderFlurry'), makeCard('kindle'),
  ];
  combat.energy = 3;
  run.block = 8;
  run.strength = 2;
  combat.powers.smolder = 2;
  combat.turn = boss ? 6 : 3;
  const [first, second] = combat.enemies;
  first.hp = Math.round(first.maxHp * (boss ? 0.46 : 0.62));
  first.burn = boss ? 7 : 5;
  first.vulnerable = 2;
  first.intent = boss
    ? { kind: 'attack', dmg: 5, hits: 3 }
    : { kind: 'attack', dmg: 14 };
  if (second) {
    second.hp = Math.round(second.maxHp * 0.8);
    second.burn = 3;
    second.intent = { kind: 'attack', dmg: 3, hits: 2 };
  }
  combatLog = boss
    ? 'The Furnace is cracked and burning from within. Finish it.'
    : 'The Forge Knight raises its blade — 14 damage incoming. Block, burn, or race?';
  selectedUid = combat.hand[0].uid;
  lastHandTurn = combat.turn;
  render();
}

// --------------------------------------------------------------------- boot
startEmberField();
const shot = params.get('shot');
if (shot) {
  stageShot(shot);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    setTimeout(() => { window.__shotReady = true; }, 350);
  }));
} else {
  render();
}
