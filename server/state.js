const fs = require("fs");
const path = require("path");
const { calcDamage } = require("./rules");

const BALANCE_PATH = path.join(__dirname, "..", "config", "balance.json");
const MONSTERS_PATH = path.join(__dirname, "..", "config", "monsters.json");
const SHOP_PATH = path.join(__dirname, "..", "config", "shop.json");

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

const BAL = readJson(BALANCE_PATH);
const MON = readJson(MONSTERS_PATH);
const SHOP = (() => {
  try {
    return readJson(SHOP_PATH);
  } catch {
    return null;
  }
})();

const rooms = new Map();

function getOrCreateRoomState(roomCode) {
  if (rooms.has(roomCode)) return rooms.get(roomCode);
  const room = createRoom(roomCode);
  rooms.set(roomCode, room);
  return room;
}

function createRoom(roomCode) {
  return {
    roomCode,
    createdAt: Date.now(),
    _playersBySocket: new Map(),

    players: [],
    field: createInitialField(),

    pendingRefills: [],

    // 플레이어별 주사위 대기 전리품 여러 개 가능
    pendingLootByPlayer: {},

    // 장신구 재고(기본 1개)
    shopStock: {
      treasures: createTreasureStock(),
    },

    turn: { index: 0, number: 1, usedConsumable: false },

    publicState() {
      const cur = this.players[this.turn.index];
      return {
        roomCode: this.roomCode,
        players: this.players,
        field: { slots: this.field.slots },
        shop: {
          treasureStock: { ...this.shopStock.treasures },
        },
        turn: {
          index: this.turn.index,
          number: this.turn.number,
          currentPlayerId: cur?.id || null,
          currentPlayerName: cur?.name || null,
        },
      };
    },
  };
}

function createTreasureStock() {
  const out = {};
  for (const item of SHOP?.treasures || []) {
    out[item.id] = Number(item.stock ?? 1);
  }
  return out;
}

function addPlayerToRoom(room, socketId) {
  if (room._playersBySocket.has(socketId)) return null;
  if (room.players.length >= 4) return { toast: "방이 가득 찼습니다 (최대 4명)" };

  const idx = room.players.length + 1;

  const p = {
    id: socketId,
    name: `사용자 ${idx}`,
    hp: BAL.starting.hp,
    gold: BAL.starting.gold,

    equip: {
      weapon: BAL.starting.weaponName,
      armor: BAL.starting.armorName,
      accessories: [null, null],
    },

    stats: {
      atk: BAL.starting.weaponAtk,
      def: BAL.starting.armorDef,
    },

    buffs: { nextAtkBonus: 0 }, // 숫돌(다음 공격 +3)

    inventory: {
      weapons: { normal: 1, magic: 0, unique: 0 },
      armors: { normal: 1, magic: 0, unique: 0 },
      consumables: { "황금 사과": 0, "pc방만찬": 0, "장인의 숫돌": 0, "상인의 지도": 0 },
    },

    kills: 0,
  };

  room._playersBySocket.set(socketId, p.id);
  room.players.push(p);

  if (room.players.length === 1) {
    room.turn.index = 0;
    room.turn.number = 1;
    room.turn.usedConsumable = false;
  }

  return null;
}

function isMyTurn(room, socketId) {
  const cur = room.players[room.turn.index];
  return cur && cur.id === socketId;
}

function advanceTurn(room) {
  if (room.players.length <= 0) return;
  room.turn.index = (room.turn.index + 1) % room.players.length;
  if (room.turn.index === 0) room.turn.number += 1;
  room.turn.usedConsumable = false;
}

/* ======================
   FIELD
====================== */
function createInitialField() {
  const normalDeck = buildDeck(MON.normal);
  const rareDeck = buildDeck([...(MON.magic || []), ...(MON.unique || [])]);

  const openTop = drawMany(normalDeck, 3);
  const openBottom = drawMany(rareDeck, 3);

  const slots = [
    { type: "deck", deckKey: "normal", remaining: normalDeck.length },
    ...openTop.map(toMonsterSlot),
    { type: "deck", deckKey: "rare", remaining: rareDeck.length },
    ...openBottom.map(toMonsterSlot),
  ];

  return { normalDeck, rareDeck, slots };
}

function toMonsterSlot(card) {
  return {
    type: "monster",
    card: {
      id: card.id,
      tier: card.tier,
      name: card.name,
      hp: card.hp,
      currentHp: card.hp,
      def: card.def,
      atk: card.atk,
      bonus: card.bonus,
      loot: card.loot,
    },
  };
}

function buildDeck(defs) {
  const deck = [];
  for (const d of defs || []) {
    const count = Number(d.count) || 1;
    for (let i = 0; i < count; i++) {
      deck.push({
        id: d.id,
        tier: d.tier,
        name: d.name,
        hp: d.hp,
        def: d.def,
        atk: d.atk,
        loot: d.loot,
        bonus: d.bonus,
      });
    }
  }
  shuffle(deck);
  return deck;
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

function drawMany(deck, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const c = deck.shift();
    if (!c) break;
    out.push(c);
  }
  return out;
}

function syncDeckRemaining(room) {
  const s0 = room.field.slots[0];
  const s4 = room.field.slots[4];
  if (s0?.type === "deck") s0.remaining = room.field.normalDeck.length;
  if (s4?.type === "deck") s4.remaining = room.field.rareDeck.length;
}

function refillMonsterSlot(room, slotIndex) {
  const isTop = slotIndex >= 1 && slotIndex <= 3;
  const isBottom = slotIndex >= 5 && slotIndex <= 7;

  let deck = null;
  if (isTop) deck = room.field.normalDeck;
  if (isBottom) deck = room.field.rareDeck;
  if (!deck) return;

  const next = deck.shift();
  if (!next) {
    room.field.slots[slotIndex] = {
      type: "monster",
      card: { name: "없음", atk: 0, def: 0, hp: 0, currentHp: 0 },
    };
    return;
  }
  room.field.slots[slotIndex] = toMonsterSlot(next);
}

function processPendingRefills(room) {
  const pendings = Array.isArray(room.pendingRefills) ? room.pendingRefills : [];
  if (pendings.length === 0) return;

  const uniq = new Set();
  for (const p of pendings) {
    const idx = Number(p?.slotIndex);
    if (Number.isInteger(idx)) uniq.add(idx);
  }

  for (const slotIndex of uniq) refillMonsterSlot(room, slotIndex);
  room.pendingRefills = [];
}

/* ======================
   ACCESSORY HELPERS
====================== */
function getAccessoryList(player) {
  return Array.isArray(player?.equip?.accessories) ? player.equip.accessories : [];
}

function countAccessory(player, id) {
  return getAccessoryList(player).filter((x) => x === id).length;
}

function getAdjacentMonsterIndices(slotIndex) {
  if (slotIndex >= 1 && slotIndex <= 3) {
    return [slotIndex - 1, slotIndex + 1].filter((i) => i >= 1 && i <= 3);
  }
  if (slotIndex >= 5 && slotIndex <= 7) {
    return [slotIndex - 1, slotIndex + 1].filter((i) => i >= 5 && i <= 7);
  }
  return [];
}

function ensurePendingLootArray(room, playerId) {
  if (!Array.isArray(room.pendingLootByPlayer[playerId])) {
    room.pendingLootByPlayer[playerId] = [];
  }
  return room.pendingLootByPlayer[playerId];
}

function resolveMonsterDeath(room, player, slotIndex, monster) {
  if (!monster || (Number(monster.currentHp) || 0) > 0) return;

  player.kills = (Number(player.kills) || 0) + 1;

  const loot = monster.loot || {};
  const luckyCoinBonus = countAccessory(player, "lucky_coin");
  player.gold = (Number(player.gold) || 0) + (Number(loot.gold) || 0) + luckyCoinBonus;

  const granted = grantEquipment(player, loot.tier || monster.tier || "normal", loot.pick || "weapon_or_armor");

  const pending = ensurePendingLootArray(room, player.id);
  pending.push({ granted, bonus: monster.bonus || null });

  room.field.slots[slotIndex] = {
    type: "monster",
    card: { name: "처치됨", atk: 0, def: 0, hp: 0, currentHp: 0 },
  };
  room.pendingRefills.push({ slotIndex });
}

/* ======================
   BATTLE (내 턴만)
====================== */
function applyAttack(room, attackerId, slotIndex) {
  const p = room.players.find((x) => x.id === attackerId);
  if (!p) return { toast: "플레이어를 찾을 수 없음" };
  if (!isMyTurn(room, attackerId)) {
    const cur = room.players[room.turn.index];
    return { toast: `내 턴이 아닙니다. 현재 턴: ${cur?.name || "?"}` };
  }

  if (!Number.isInteger(slotIndex)) return { toast: "잘못된 슬롯" };

  const slot = room.field.slots[slotIndex];
  if (!slot || slot.type !== "monster") return { toast: "몬스터 슬롯이 아님" };

  const m = slot.card;
  if (!m) return { toast: "몬스터 없음" };
  if ((Number(m.currentHp) || 0) <= 0) return { toast: "이미 처치됨" };

  p.gold = (Number(p.gold) || 0) + 1;

  const atkBase = Number(p.stats?.atk) || 0;
  const whetBonus = Number(p.buffs?.nextAtkBonus) || 0; // 숫돌(+3, 1회)
  const knightCount = countAccessory(p, "knight_spirit");
  const knightBonus = knightCount * 2;

  const fireRingCount = countAccessory(p, "fire_ring");
  const featherCount = countAccessory(p, "angel_feather");

  const dmgToMonster = calcDamage(atkBase + whetBonus + knightBonus, m.def);
  const rawDmgToPlayer = calcDamage(m.atk, p.stats?.def);
  const dmgToPlayer = Math.max(0, rawDmgToPlayer - featherCount);

  if (whetBonus) p.buffs.nextAtkBonus = 0;

  m.currentHp = (Number(m.currentHp) || 0) - dmgToMonster;
  p.hp = Math.max(0, (Number(p.hp) || 0) - dmgToPlayer);

  if ((Number(m.currentHp) || 0) <= 0) {
    resolveMonsterDeath(room, p, slotIndex, m);
  }

  if (fireRingCount > 0) {
    const splashIndices = getAdjacentMonsterIndices(slotIndex);

    for (const adjIdx of splashIndices) {
      const adjSlot = room.field.slots[adjIdx];
      if (!adjSlot || adjSlot.type !== "monster") continue;

      const adj = adjSlot.card;
      if (!adj) continue;
      if ((Number(adj.currentHp) || 0) <= 0) continue;

      adj.currentHp = (Number(adj.currentHp) || 0) - fireRingCount;

      if ((Number(adj.currentHp) || 0) <= 0) {
        resolveMonsterDeath(room, p, adjIdx, adj);
      }
    }
  }

  return null;
}

/* ======================
   DICE (도박)
====================== */
function rollDice(room, socketId) {
  const p = room.players.find((x) => x.id === socketId);
  if (!p) return { toast: "플레이어를 찾을 수 없음" };
  if (!isMyTurn(room, socketId)) {
    const cur = room.players[room.turn.index];
    return { toast: `내 턴이 아닙니다. 현재 턴: ${cur?.name || "?"}` };
  }

  const pendingList = Array.isArray(room.pendingLootByPlayer?.[socketId])
    ? room.pendingLootByPlayer[socketId]
    : [];
  if (pendingList.length <= 0) return { toast: "주사위로 처리할 전리품이 없습니다" };

  const dice = 1 + Math.floor(Math.random() * 6);
  const magnifierBonus = countAccessory(p, "golden_magnifier");
  const effectiveDice = dice + magnifierBonus;

  let successCount = 0;
  let failCount = 0;

  for (const pending of pendingList) {
    const ok = checkBonus(effectiveDice, pending?.bonus);
    if (ok) {
      addEquipment(p, pending.granted);
      successCount += 1;
    } else {
      removeEquipment(p, pending.granted);
      failCount += 1;
    }
  }

  delete room.pendingLootByPlayer[socketId];

  const diceText = magnifierBonus > 0
    ? `주사위 ${dice}(+${magnifierBonus} 보정=${effectiveDice})`
    : `주사위 ${dice}`;

  return {
    toast: `${diceText} / 성공 ${successCount}개, 실패 ${failCount}개`,
    dice,
  };
}

function checkBonus(dice, bonus) {
  if (!bonus || typeof bonus !== "object") return false;
  const op = String(bonus.op ?? "");
  const n = Number(bonus.dice ?? bonus.num);
  if (!Number.isFinite(n)) return false;

  if (op === ">") return dice > n;
  if (op === ">=") return dice >= n;
  if (op === "<") return dice < n;
  if (op === "<=") return dice <= n;
  if (op === "=" || op === "==") return dice === n;
  return false;
}

/* ======================
   END TURN
====================== */
function endTurn(room, socketId) {
  if (!isMyTurn(room, socketId)) return { toast: "내 턴이 아닙니다" };

  if (room.pendingLootByPlayer?.[socketId]) delete room.pendingLootByPlayer[socketId];

  processPendingRefills(room);
  syncDeckRemaining(room);
  advanceTurn(room);
  return null;
}

/* ======================
   SHOP (shop.json 기반)
====================== */
function applyShopAction(room, socketId, action, id, optionIndex) {
  const p = room.players.find((x) => x.id === socketId);
  if (!p) return { toast: "플레이어를 찾을 수 없음" };
  if (!isMyTurn(room, socketId)) {
    const cur = room.players[room.turn.index];
    return { toast: `내 턴이 아닙니다. 현재 턴: ${cur?.name || "?"}` };
  }
  if (!SHOP) return { toast: "shop.json을 불러오지 못했습니다" };

  const a = String(action || "");
  const itemId = String(id || "");

  if (a === "buyConsumable") {
    const item = (SHOP.consumables || []).find((x) => String(x.id) === itemId);
    if (!item) return { toast: "알 수 없는 소모품" };

    const cost = Number(item.gold) || 0;
    if ((Number(p.gold) || 0) < cost) return { toast: `골드 부족 (필요: ${cost})` };

    p.gold -= cost;
    const name = consumableIdToName(itemId) || item.name || itemId;
    p.inventory.consumables[name] = (Number(p.inventory.consumables[name]) || 0) + 1;

    return { toast: `${item.name} 구매 (-${cost}G)` };
  }

  if (a === "buyTreasure") {
    const item = (SHOP.treasures || []).find((x) => String(x.id) === itemId);
    if (!item) return { toast: "알 수 없는 장신구" };

    const cost = Number(item.gold) || 0;
    if ((Number(p.gold) || 0) < cost) return { toast: `골드 부족 (필요: ${cost})` };

    const stock = Number(room.shopStock?.treasures?.[itemId] || 0);
    if (stock <= 0) return { toast: "해당 장신구는 매진입니다" };

    const acc = Array.isArray(p.equip?.accessories) ? p.equip.accessories : [null, null];
    const emptyIdx = acc.findIndex((x) => !x);
    if (emptyIdx === -1) return { toast: "장신구는 2개까지만 착용 가능합니다" };

    p.gold -= cost;
    acc[emptyIdx] = itemId;
    p.equip.accessories = acc;
    room.shopStock.treasures[itemId] = Math.max(0, stock - 1);

    return { toast: `${item.name} 장착 (-${cost}G)` };
  }

  if (a === "upgrade") {
    const up = (SHOP.upgrades || []).find((x) => String(x.to) === itemId);
    if (!up) return { toast: "알 수 없는 강화" };

    const either = Array.isArray(up?.cost?.either) ? up.cost.either : [];
    if (either.length === 0) return { toast: "강화 비용 설정이 비었습니다" };

    let chosen = null;

    if (Number.isInteger(optionIndex) && either[optionIndex]) {
      chosen = either[optionIndex];
      if (!canPay(p, chosen)) return { toast: "해당 옵션 결제 불가(재료/골드 부족)" };
    } else {
      const sorted = [...either].sort((A, B) => (Number(A.gold) || 0) - (Number(B.gold) || 0));
      chosen = sorted.find((c) => canPay(p, c));
      if (!chosen) return { toast: "강화 조건 불충족(재료/골드 부족)" };
    }

    if (!pay(p, chosen)) return { toast: "강화 비용 지불 실패" };

    if (itemId.endsWith("_weapon")) {
      const tier = itemId.startsWith("magic_") ? "magic" : "unique";
      addWeapon(p, tier, 1);
      if (up.atk != null) p.stats.atk = Number(up.atk) || 0;
      p.equip.weapon = up.name || itemId;
      return { toast: `${up.name} 강화 완료` };
    }

    if (itemId.endsWith("_armor")) {
      const tier = itemId.startsWith("magic_") ? "magic" : "unique";
      addArmor(p, tier, 1);
      if (up.def != null) p.stats.def = Number(up.def) || 0;
      p.equip.armor = up.name || itemId;
      return { toast: `${up.name} 강화 완료` };
    }

    return { toast: "강화 타입 오류" };
  }

  return { toast: `알 수 없는 상점 액션: ${a}` };
}

/* ======================
   CONSUMABLE USE (턴당 1개)
====================== */
function useConsumable(room, socketId, id) {
  const p = room.players.find((x) => x.id === socketId);
  if (!p) return { toast: "플레이어를 찾을 수 없음" };
  if (!isMyTurn(room, socketId)) return { toast: "내 턴이 아닙니다" };

  const limit = Number(SHOP?.rule?.consumableLimitPerTurn ?? 1);
  if (limit <= 1 && room.turn.usedConsumable) return { toast: "이번 턴엔 소모품 1개만 사용 가능" };

  const cid = String(id || "");
  const name = consumableIdToName(cid);
  if (!name) return { toast: "알 수 없는 소모품" };

  const cur = Number(p.inventory?.consumables?.[name]) || 0;
  if (cur <= 0) return { toast: "해당 소모품이 없습니다" };

  p.inventory.consumables[name] = cur - 1;
  room.turn.usedConsumable = true;

  if (cid === "golden_apple") {
    p.hp = Math.min(BAL.starting.hp, (Number(p.hp) || 0) + 2);
    return { toast: "황금 사과: 체력 +2" };
  }

  if (cid === "pc_feast") {
    p.hp = BAL.starting.hp;
    return { toast: "pc방만찬: 체력 전체 회복" };
  }

  if (cid === "whetstone") {
    p.buffs.nextAtkBonus = (Number(p.buffs.nextAtkBonus) || 0) + 3;
    return { toast: "장인의 숫돌: 다음 공격 +3" };
  }

  if (cid === "merchant_map") {
    refreshFieldMonsters(room);
    syncDeckRemaining(room);
    return { toast: "상인의 지도: 필드 6장 교체" };
  }

  return { toast: "사용 완료" };
}

function refreshFieldMonsters(room) {
  for (const idx of [1, 2, 3]) refillMonsterSlot(room, idx);
  for (const idx of [5, 6, 7]) refillMonsterSlot(room, idx);
  room.pendingRefills = [];
}

/* ======================
   EQUIPMENT HELPERS
====================== */
function grantEquipment(player, tier, pick) {
  const t = tier === "unique" ? "unique" : tier === "magic" ? "magic" : "normal";
  let give = pick;
  if (pick === "weapon_or_armor") give = Math.random() < 0.5 ? "weapon" : "armor";

  if (give === "weapon") player.inventory.weapons[t] = (Number(player.inventory.weapons[t]) || 0) + 1;
  if (give === "armor") player.inventory.armors[t] = (Number(player.inventory.armors[t]) || 0) + 1;

  return { kind: give, tier: t };
}

function addEquipment(player, granted) {
  if (!granted) return;
  if (granted.kind === "weapon") addWeapon(player, granted.tier, 1);
  if (granted.kind === "armor") addArmor(player, granted.tier, 1);
}

function removeEquipment(player, granted) {
  if (!granted) return;
  const t = granted.tier;
  if (granted.kind === "weapon") {
    player.inventory.weapons[t] = Math.max(0, (Number(player.inventory.weapons[t]) || 0) - 1);
  }
  if (granted.kind === "armor") {
    player.inventory.armors[t] = Math.max(0, (Number(player.inventory.armors[t]) || 0) - 1);
  }
}

function consumableIdToName(id) {
  if (id === "golden_apple") return "황금 사과";
  if (id === "pc_feast") return "pc방만찬";
  if (id === "whetstone") return "장인의 숫돌";
  if (id === "merchant_map") return "상인의 지도";
  return null;
}

/* ======================
   PAY HELPERS (upgrade)
====================== */
function weaponKeyToTier(k) {
  if (k === "normal_weapon") return "normal";
  if (k === "magic_weapon") return "magic";
  if (k === "unique_weapon") return "unique";
  return null;
}
function armorKeyToTier(k) {
  if (k === "normal_armor") return "normal";
  if (k === "magic_armor") return "magic";
  if (k === "unique_armor") return "unique";
  return null;
}

function getCount(player, costKey) {
  if (costKey === "gold") return Number(player.gold) || 0;

  const wt = weaponKeyToTier(costKey);
  if (wt) return Number(player.inventory?.weapons?.[wt]) || 0;

  const at = armorKeyToTier(costKey);
  if (at) return Number(player.inventory?.armors?.[at]) || 0;

  return 0;
}

function canPay(player, costObj) {
  for (const [k, v] of Object.entries(costObj || {})) {
    const need = Number(v) || 0;
    if (need <= 0) continue;
    if (getCount(player, k) < need) return false;
  }
  return true;
}

function pay(player, costObj) {
  if (!canPay(player, costObj)) return false;

  for (const [k, v] of Object.entries(costObj || {})) {
    const need = Number(v) || 0;
    if (need <= 0) continue;

    if (k === "gold") {
      player.gold = (Number(player.gold) || 0) - need;
      continue;
    }

    const wt = weaponKeyToTier(k);
    if (wt) {
      player.inventory.weapons[wt] = Math.max(0, (Number(player.inventory.weapons[wt]) || 0) - need);
      continue;
    }

    const at = armorKeyToTier(k);
    if (at) {
      player.inventory.armors[at] = Math.max(0, (Number(player.inventory.armors[at]) || 0) - need);
      continue;
    }
  }
  return true;
}

function addWeapon(player, tier, n = 1) {
  player.inventory.weapons[tier] = (Number(player.inventory.weapons[tier]) || 0) + n;
}
function addArmor(player, tier, n = 1) {
  player.inventory.armors[tier] = (Number(player.inventory.armors[tier]) || 0) + n;
}

module.exports = {
  getOrCreateRoomState,
  addPlayerToRoom,
  applyAttack,
  applyShopAction,
  rollDice,
  endTurn,
  useConsumable,
};