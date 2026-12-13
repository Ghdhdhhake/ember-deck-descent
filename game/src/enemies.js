// The denizens of the Ashen Deep. Each enemy telegraphs its next move as an
// intent, so every turn is a small puzzle: block, race, or debuff first.
// Sprites are hand-drawn inline SVG — no image assets anywhere in the game.

export const ENEMY_DEFS = {
  ashImp: {
    name: 'Ash Imp', hp: [26, 32], sprite: 'imp',
    moves: [
      { kind: 'attack', dmg: 6, weight: 3 },
      { kind: 'attack', dmg: 3, hits: 2, weight: 2 },
      { kind: 'debuff', weak: 1, weight: 1 },
    ],
  },
  cinderHound: {
    name: 'Cinder Hound', hp: [30, 36], sprite: 'hound',
    moves: [
      { kind: 'attack', dmg: 9, weight: 3 },
      { kind: 'attack', dmg: 5, weak: 1, weight: 2 },
      { kind: 'buff', strength: 2, weight: 1 },
    ],
  },
  gloomMoth: {
    name: 'Gloom Moth', hp: [30, 36], sprite: 'moth',
    moves: [
      { kind: 'attack', dmg: 3, hits: 3, weight: 2 },
      { kind: 'debuff', vulnerable: 2, weight: 2 },
      { kind: 'attack', dmg: 8, weight: 2 },
    ],
  },
  sootGolem: {
    name: 'Soot Golem', hp: [45, 52], sprite: 'golem',
    moves: [
      { kind: 'attack', dmg: 12, weight: 3 },
      { kind: 'defend', block: 11, weight: 2 },
      { kind: 'buff', strength: 2, weight: 1 },
    ],
  },
  lanternWraith: {
    name: 'Lantern Wraith', hp: [36, 42], sprite: 'wraith',
    moves: [
      { kind: 'attack', dmg: 7, vulnerable: 1, weight: 2 },
      { kind: 'drain', dmg: 9, heal: 5, weight: 2 },
      { kind: 'debuff', burn: 3, weight: 1 },
    ],
  },
  forgeKnight: {
    name: 'Forge Knight', hp: [70, 78], sprite: 'knight', elite: true,
    moves: [
      { kind: 'attack', dmg: 14, weight: 3 },
      { kind: 'attack', dmg: 7, hits: 2, weight: 2 },
      { kind: 'defendBuff', block: 12, strength: 2, weight: 1 },
    ],
  },
  pyreMatriarch: {
    name: 'Pyre Matriarch', hp: [63, 70], sprite: 'matriarch', elite: true,
    moves: [
      { kind: 'attack', dmg: 11, burn: 2, weight: 3 },
      { kind: 'summon', summon: 'ashImp', weight: 1 },
      { kind: 'debuff', weak: 2, vulnerable: 1, weight: 1 },
    ],
  },
  hollowFurnace: {
    name: 'The Hollow Furnace', hp: [136, 136], sprite: 'furnace', boss: true,
    moves: [
      { kind: 'attack', dmg: 15, weight: 3 },
      { kind: 'attack', dmg: 5, hits: 3, weight: 2 },
      { kind: 'defendBuff', block: 14, strength: 2, weight: 1 },
      { kind: 'attack', dmg: 10, burn: 3, weight: 2 },
    ],
  },
};

/** Encounter tables by depth: pairs appear as the descent deepens. */
export function encounterFor(floor, kind, rng) {
  if (kind === 'boss') return ['hollowFurnace'];
  if (kind === 'elite') return [rng() < 0.5 ? 'forgeKnight' : 'pyreMatriarch'];
  const singles = ['ashImp', 'cinderHound', 'gloomMoth', 'sootGolem', 'lanternWraith'];
  const pairs = [
    ['ashImp', 'ashImp'],
    ['ashImp', 'gloomMoth'],
    ['cinderHound', 'ashImp'],
    ['gloomMoth', 'lanternWraith'],
    ['cinderHound', 'gloomMoth'],
  ];
  if (floor <= 1) return [singles[Math.floor(rng() * 3)]];
  if (floor <= 3) return rng() < 0.55 ? pairs[Math.floor(rng() * 3)] : [singles[Math.floor(rng() * singles.length)]];
  return rng() < 0.7 ? pairs[Math.floor(rng() * pairs.length)] : [singles[3 + Math.floor(rng() * 2)]];
}

let nextEnemyId = 1;
export function spawnEnemy(defId, floor, rng) {
  const def = ENEMY_DEFS[defId];
  const [lo, hi] = def.hp;
  const scaled = Math.round((lo + rng() * (hi - lo)) * (def.boss ? 1 : 1 + floor * 0.03));
  return {
    id: nextEnemyId++, defId, name: def.name, sprite: def.sprite,
    hp: scaled, maxHp: scaled, block: 0,
    strength: 0, weak: 0, vulnerable: 0, burn: 0,
    intent: null, lastMoveKind: null, sameMoveCount: 0,
  };
}

/** Pick the next telegraphed move; never the same kind three turns running. */
export function rollIntent(enemy, rng) {
  const def = ENEMY_DEFS[enemy.defId];
  let pool = def.moves.filter((m) => !(m.kind === enemy.lastMoveKind && enemy.sameMoveCount >= 2));
  if (enemy.defId === 'pyreMatriarch' && enemy.hp < enemy.maxHp * 0.35) {
    pool = pool.filter((m) => m.kind !== 'summon');
  }
  const total = pool.reduce((s, m) => s + m.weight, 0);
  let roll = rng() * total;
  let move = pool[0];
  for (const m of pool) { roll -= m.weight; if (roll <= 0) { move = m; break; } }
  enemy.sameMoveCount = move.kind === enemy.lastMoveKind ? enemy.sameMoveCount + 1 : 1;
  enemy.lastMoveKind = move.kind;
  enemy.intent = { ...move };
  return enemy.intent;
}

/** Human-readable intent pill: icon, headline number, small caption. */
export function intentLabel(enemy) {
  const m = enemy.intent;
  if (!m) return { icon: '…', text: '', caption: '', cls: '' };
  const dmg = (m.dmg ?? 0) + (m.dmg ? enemy.strength : 0);
  switch (m.kind) {
    case 'attack': {
      const extras = [m.weak && 'Weak', m.vulnerable && 'Vuln', m.burn && 'Burn'].filter(Boolean).join(' + ');
      return {
        icon: '⚔️', text: m.hits ? `${dmg}×${m.hits}` : `${dmg}`,
        caption: extras ? `attack + ${extras}` : 'attack', cls: '',
      };
    }
    case 'drain': return { icon: '🩸', text: `${dmg}`, caption: 'drain', cls: '' };
    case 'defend': return { icon: '🛡️', text: `${m.block}`, caption: 'defend', cls: 'defend' };
    case 'defendBuff': return { icon: '🛡️', text: `${m.block}`, caption: 'defend + buff', cls: 'buff' };
    case 'buff': return { icon: '⬆️', text: `+${m.strength}`, caption: 'buff', cls: 'buff' };
    case 'debuff': return { icon: '☠️', text: '', caption: 'debuff', cls: 'debuff' };
    case 'summon': return { icon: '👹', text: '', caption: 'summon', cls: 'debuff' };
    default: return { icon: '?', text: '', caption: '', cls: '' };
  }
}

// ---------------------------------------------------------------- sprites
// Each sprite is a small original SVG illustration drawn in code.

const SPRITES = {
  hero: `
  <svg viewBox="0 0 200 210">
    <ellipse cx="100" cy="200" rx="52" ry="9" fill="rgba(0,0,0,.45)"/>
    <path d="M62 198 L74 96 Q100 78 126 96 L138 198 Q100 208 62 198Z" fill="#274b57"/>
    <path d="M74 96 Q100 78 126 96 L130 150 Q100 162 70 150Z" fill="#356273"/>
    <path d="M62 198 L74 96 Q86 86 94 84 L88 202 Q74 202 62 198Z" fill="#1d3a44"/>
    <circle cx="100" cy="66" r="27" fill="#f2c79b"/>
    <path d="M70 66 Q72 30 100 28 Q128 30 130 66 Q118 48 100 48 Q82 48 70 66Z" fill="#7a3b16"/>
    <path d="M66 44 Q100 16 134 44 L126 52 Q100 34 74 52Z" fill="#a8541e"/>
    <circle cx="90" cy="68" r="3.4" fill="#2a1a10"/><circle cx="110" cy="68" r="3.4" fill="#2a1a10"/>
    <path d="M92 80 Q100 85 108 80" stroke="#8a5a34" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M128 110 Q152 118 156 140" stroke="#f2c79b" stroke-width="11" fill="none" stroke-linecap="round"/>
    <g>
      <rect x="140" y="138" width="34" height="44" rx="7" fill="#3a2a16" stroke="#f2b04e" stroke-width="3"/>
      <circle cx="157" cy="160" r="12" fill="#ffd98a"/>
      <circle cx="157" cy="160" r="20" fill="rgba(255,190,90,.28)"/>
      <path d="M157 138 Q157 126 166 122" stroke="#f2b04e" stroke-width="3.5" fill="none"/>
    </g>
    <path d="M72 110 Q54 130 56 152" stroke="#f2c79b" stroke-width="11" fill="none" stroke-linecap="round"/>
    <rect x="84" y="118" width="32" height="10" rx="4" fill="#f2b04e"/>
  </svg>`,
  imp: `
  <svg viewBox="0 0 200 210">
    <ellipse cx="100" cy="198" rx="46" ry="8" fill="rgba(0,0,0,.45)"/>
    <path d="M58 78 Q30 44 44 18 Q66 40 76 62Z" fill="#5a2c14"/>
    <path d="M142 78 Q170 44 156 18 Q134 40 124 62Z" fill="#5a2c14"/>
    <ellipse cx="100" cy="128" rx="56" ry="66" fill="#8a3b1e"/>
    <ellipse cx="100" cy="146" rx="36" ry="42" fill="#c46a34"/>
    <circle cx="79" cy="104" r="10" fill="#ffd98a"/><circle cx="121" cy="104" r="10" fill="#ffd98a"/>
    <circle cx="79" cy="106" r="4.6" fill="#2a0e04"/><circle cx="121" cy="106" r="4.6" fill="#2a0e04"/>
    <path d="M74 140 Q100 158 126 140 L118 156 L106 144 L96 158 L86 144Z" fill="#fff3da"/>
    <path d="M48 138 Q22 150 26 176" stroke="#8a3b1e" stroke-width="14" fill="none" stroke-linecap="round"/>
    <path d="M152 138 Q178 150 174 176" stroke="#8a3b1e" stroke-width="14" fill="none" stroke-linecap="round"/>
    <path d="M100 62 Q92 40 108 30 Q104 50 116 58 Q104 72 100 62Z" fill="#ff9a3c"/>
  </svg>`,
  hound: `
  <svg viewBox="0 0 220 210">
    <ellipse cx="110" cy="198" rx="70" ry="8" fill="rgba(0,0,0,.45)"/>
    <path d="M176 108 Q214 88 206 52 Q192 84 168 92Z" fill="#ff7a33"/>
    <ellipse cx="112" cy="132" rx="72" ry="44" fill="#4a2c1c"/>
    <path d="M60 108 Q110 84 164 108 L156 132 Q110 114 68 132Z" fill="#6e4026"/>
    <circle cx="52" cy="104" r="34" fill="#5a3620"/>
    <path d="M28 116 L4 132 L30 142Z" fill="#6e4026"/>
    <path d="M12 130 L26 128 L20 140Z M30 134 L42 132 L36 144Z" fill="#fff3da"/>
    <circle cx="46" cy="96" r="6" fill="#ffc46b"/><circle cx="46" cy="97" r="2.8" fill="#1c0c04"/>
    <path d="M66 76 Q58 44 78 34 Q84 62 78 80Z" fill="#3a2112"/>
    <path d="M84 74 Q92 40 110 38 Q106 66 96 80Z" fill="#ff9a3c"/>
    <rect x="58" y="162" width="15" height="36" rx="6" fill="#3a2112"/>
    <rect x="140" y="162" width="15" height="36" rx="6" fill="#3a2112"/>
    <path d="M96 92 Q104 70 118 78 Q108 92 116 102 Q102 108 96 92Z" fill="#ff7a33" opacity=".85"/>
  </svg>`,
  moth: `
  <svg viewBox="0 0 220 210">
    <ellipse cx="110" cy="200" rx="48" ry="8" fill="rgba(0,0,0,.4)"/>
    <path d="M104 96 Q30 40 14 92 Q44 128 100 122Z" fill="#5a4a7a"/>
    <path d="M116 96 Q190 40 206 92 Q176 128 120 122Z" fill="#5a4a7a"/>
    <path d="M102 128 Q44 128 36 166 Q72 182 102 152Z" fill="#443862"/>
    <path d="M118 128 Q176 128 184 166 Q148 182 118 152Z" fill="#443862"/>
    <circle cx="52" cy="92" r="11" fill="#b388ff" opacity=".75"/><circle cx="168" cy="92" r="11" fill="#b388ff" opacity=".75"/>
    <ellipse cx="110" cy="130" rx="25" ry="56" fill="#33284a"/>
    <circle cx="110" cy="76" r="23" fill="#443862"/>
    <circle cx="101" cy="74" r="6.5" fill="#e6d4ff"/><circle cx="119" cy="74" r="6.5" fill="#e6d4ff"/>
    <path d="M98 56 Q82 30 62 26 M122 56 Q138 30 158 26" stroke="#8f6fe8" stroke-width="4" fill="none" stroke-linecap="round"/>
    <circle cx="60" cy="25" r="6" fill="#b388ff"/><circle cx="160" cy="25" r="6" fill="#b388ff"/>
    <path d="M96 150 Q110 160 124 150" stroke="#b388ff" stroke-width="4" fill="none" stroke-linecap="round"/>
  </svg>`,
  golem: `
  <svg viewBox="0 0 210 220">
    <ellipse cx="105" cy="208" rx="62" ry="9" fill="rgba(0,0,0,.5)"/>
    <path d="M52 84 L158 84 L170 196 L40 196Z" fill="#3d3a38"/>
    <path d="M52 84 L105 84 L105 196 L40 196Z" fill="#4c4844"/>
    <path d="M62 116 L92 128 L78 152 M128 108 L146 132 L124 148" stroke="#ff7a33" stroke-width="4.5" fill="none" stroke-linecap="round"/>
    <rect x="66" y="34" width="78" height="56" rx="12" fill="#55504c"/>
    <rect x="80" y="56" width="16" height="9" rx="4" fill="#ffb35c"/>
    <rect x="114" y="56" width="16" height="9" rx="4" fill="#ffb35c"/>
    <path d="M84 78 L126 78" stroke="#241f1c" stroke-width="6" stroke-linecap="round"/>
    <path d="M52 96 Q16 118 24 168 L52 172Z" fill="#45413e"/>
    <path d="M158 96 Q194 118 186 168 L158 172Z" fill="#45413e"/>
    <circle cx="38" cy="176" r="19" fill="#55504c"/><circle cx="172" cy="176" r="19" fill="#55504c"/>
    <path d="M105 84 Q96 62 112 52 Q108 72 120 80 Q110 94 105 84Z" fill="#ff9a3c"/>
  </svg>`,
  wraith: `
  <svg viewBox="0 0 200 220">
    <ellipse cx="100" cy="206" rx="44" ry="8" fill="rgba(0,0,0,.4)"/>
    <path d="M100 22 Q146 40 142 104 L150 196 L124 172 L104 200 L84 170 L58 196 L60 104 Q56 40 100 22Z" fill="#2c3e50" opacity=".94"/>
    <path d="M100 22 Q146 40 142 104 L146 160 Q100 140 58 162 L60 104 Q56 40 100 22Z" fill="#3a5468"/>
    <ellipse cx="100" cy="76" rx="27" ry="32" fill="#16222e"/>
    <circle cx="90" cy="74" r="5.5" fill="#9fe8ff"/><circle cx="110" cy="74" r="5.5" fill="#9fe8ff"/>
    <ellipse cx="100" cy="94" rx="7" ry="10" fill="#0a141e"/>
    <path d="M138 118 Q164 128 162 152" stroke="#3a5468" stroke-width="12" fill="none" stroke-linecap="round"/>
    <rect x="146" y="148" width="30" height="40" rx="6" fill="#1c2c3a" stroke="#9fe8ff" stroke-width="2.5"/>
    <circle cx="161" cy="168" r="10" fill="#c8f4ff"/>
    <circle cx="161" cy="168" r="18" fill="rgba(140,220,255,.25)"/>
  </svg>`,
  knight: `
  <svg viewBox="0 0 210 220">
    <ellipse cx="105" cy="208" rx="56" ry="9" fill="rgba(0,0,0,.5)"/>
    <path d="M64 96 L146 96 L156 200 L54 200Z" fill="#5a3a28"/>
    <path d="M64 96 L105 96 L105 200 L54 200Z" fill="#6e4a32"/>
    <rect x="88" y="118" width="34" height="44" rx="6" fill="#8a5a34"/>
    <circle cx="105" cy="140" r="11" fill="#ffb35c"/>
    <path d="M68 40 Q105 14 142 40 L142 92 Q105 108 68 92Z" fill="#7a7f88"/>
    <path d="M68 40 Q105 14 105 40 L105 100 Q86 96 68 92Z" fill="#9aa0aa"/>
    <rect x="80" y="58" width="50" height="9" rx="4" fill="#1c1e24"/>
    <circle cx="93" cy="62" r="3.4" fill="#ff8a5c"/><circle cx="117" cy="62" r="3.4" fill="#ff8a5c"/>
    <path d="M105 16 Q122 2 140 10 Q124 22 118 34Z" fill="#e5484d"/>
    <path d="M146 104 L196 60 L204 68 L160 124Z" fill="#c8ccd4"/>
    <rect x="138" y="112" width="26" height="9" rx="4" transform="rotate(-38 151 116)" fill="#f2b04e"/>
    <path d="M40 108 Q20 150 34 190 L66 182 L62 116Z" fill="#8a3b1e" stroke="#f2b04e" stroke-width="3"/>
  </svg>`,
  matriarch: `
  <svg viewBox="0 0 210 220">
    <ellipse cx="105" cy="208" rx="58" ry="9" fill="rgba(0,0,0,.5)"/>
    <path d="M105 66 Q160 96 168 202 L42 202 Q50 96 105 66Z" fill="#6e1e2e"/>
    <path d="M105 66 Q160 96 168 202 L105 202Z" fill="#84263a"/>
    <path d="M62 170 Q105 150 148 170 L152 202 L58 202Z" fill="#ff7a33" opacity=".8"/>
    <circle cx="105" cy="52" r="28" fill="#e8b08a"/>
    <path d="M74 48 Q70 8 105 6 Q140 8 136 48 Q124 28 105 28 Q86 28 74 48Z" fill="#2a1410"/>
    <path d="M82 18 L92 2 L102 16 L112 0 L120 16 L130 4 L128 24 L84 24Z" fill="#f2b04e"/>
    <circle cx="95" cy="54" r="3.6" fill="#2a0e04"/><circle cx="115" cy="54" r="3.6" fill="#2a0e04"/>
    <path d="M96 68 Q105 63 114 68" stroke="#a83c4a" stroke-width="3.5" fill="none" stroke-linecap="round"/>
    <path d="M56 112 Q26 128 30 158" stroke="#e8b08a" stroke-width="12" fill="none" stroke-linecap="round"/>
    <path d="M154 112 Q184 96 178 66" stroke="#e8b08a" stroke-width="12" fill="none" stroke-linecap="round"/>
    <circle cx="178" cy="58" r="15" fill="#ff9a3c"/><circle cx="178" cy="58" r="24" fill="rgba(255,140,50,.3)"/>
  </svg>`,
  furnace: `
  <svg viewBox="0 0 230 230">
    <ellipse cx="115" cy="218" rx="76" ry="10" fill="rgba(0,0,0,.55)"/>
    <path d="M40 214 L52 84 Q115 52 178 84 L190 214Z" fill="#33251e"/>
    <path d="M40 214 L52 84 Q84 66 115 62 L115 214Z" fill="#443228"/>
    <path d="M76 214 L84 132 Q115 112 146 132 L154 214Z" fill="#160a05"/>
    <path d="M88 214 L94 150 Q115 136 136 150 L142 214Z" fill="#ff6a2a"/>
    <path d="M100 214 L104 172 Q115 162 126 172 L130 214Z" fill="#ffc46b"/>
    <rect x="88" y="20" width="54" height="52" rx="8" fill="#443228"/>
    <path d="M96 20 Q90 -6 108 -14 Q104 6 118 12 Q106 28 96 20Z" fill="#ff9a3c" transform="translate(0 14)"/>
    <circle cx="88" cy="100" r="9" fill="#ffb35c"/><circle cx="142" cy="100" r="9" fill="#ffb35c"/>
    <circle cx="88" cy="101" r="4" fill="#2a0e04"/><circle cx="142" cy="101" r="4" fill="#2a0e04"/>
    <path d="M64 84 L96 94 M166 84 L134 94" stroke="#160a05" stroke-width="7" stroke-linecap="round"/>
    <path d="M44 130 Q8 150 16 196 L46 198Z" fill="#3a2a20"/>
    <path d="M186 130 Q222 150 214 196 L184 198Z" fill="#3a2a20"/>
    <path d="M60 120 L84 132 M170 120 L146 132" stroke="#ff7a33" stroke-width="4" stroke-linecap="round"/>
  </svg>`,
};

export function spriteSvg(kind) {
  return SPRITES[kind] ?? SPRITES.imp;
}
