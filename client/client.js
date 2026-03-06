/* global io */
const socket = io();

const els = {
  joinBtn: document.getElementById("joinBtn"),
  roomNo: document.getElementById("roomNo"),

  playersTopGrid: document.getElementById("playersTopGrid"),
  playersBottomGrid: document.getElementById("playersBottomGrid"),

  monsterGrid: document.getElementById("monsterGrid"),
  diceBtn: document.getElementById("diceBtn"),
  endTurnBtn: document.getElementById("endTurnBtn"),
};

let myId = null;

socket.on("you", ({ id }) => { myId = id; });

function getRoomCode() {
  const raw = (els.roomNo?.value || "").trim();
  return raw || "lobby";
}

els.joinBtn?.addEventListener("click", () => {
  socket.emit("joinRoom", { roomCode: getRoomCode() });
});

socket.on("connect", () => {
  socket.emit("joinRoom", { roomCode: getRoomCode() });
});

socket.on("state", (state) => {
  render(state);
});

socket.on("toast", (msg) => console.log("[toast]", msg));

socket.on("diceResult", (num) => {
  if (!els.diceBtn) return;
  els.diceBtn.textContent = String(num);
});

/* =========================
   ICONS
========================= */
const ICON = {
  weapon_normal: "🗡️",
  weapon_magic: "🗡️",
  weapon_unique: "🗡️",

  armor_normal: "🛡️",
  armor_magic: "🛡️",
  armor_unique: "🛡️",

  c_golden_apple: "🍎",
  c_pc_feast: "🍗",
  c_whetstone: "🗿",
  c_merchant_map: "🗺️",

  upg_magic_weapon: "🗡️",
  upg_magic_armor: "🛡️",
  upg_unique_weapon: "🗡️",
  upg_unique_armor: "🛡️",

  tr_lucky_coin: "💰",
  tr_angel_feather: "🕊️",
  tr_golden_magnifier: "🔍",
  tr_knight_spirit: "⚔️",
  tr_fire_ring: "💍",
};

const ACCESSORY_ICON = {
  lucky_coin: ICON.tr_lucky_coin,
  angel_feather: ICON.tr_angel_feather,
  golden_magnifier: ICON.tr_golden_magnifier,
  knight_spirit: ICON.tr_knight_spirit,
  fire_ring: ICON.tr_fire_ring,
};

const ACCESSORY_NAME = {
  lucky_coin: "행운의 동전",
  angel_feather: "천사의 깃털",
  golden_magnifier: "황금 돋보기",
  knight_spirit: "기사의 기운",
  fire_ring: "불의 반지",
};

const CONSUMABLE_KEY = {
  "황금 사과": "c_golden_apple",
  "pc방만찬": "c_pc_feast",
  "PC방만찬": "c_pc_feast",
  "장인의 숫돌": "c_whetstone",
  "상인의 지도": "c_merchant_map",
};

const NAME_TO_CONSUMABLE_ID = {
  "황금 사과": "golden_apple",
  "pc방만찬": "pc_feast",
  "PC방만찬": "pc_feast",
  "장인의 숫돌": "whetstone",
  "상인의 지도": "merchant_map",
};

const SHOP_BARS = {
  upgradeBar: [
    { id: "magic_weapon", label: "매직 무기", iconKey: "upg_magic_weapon" },
    { id: "magic_armor", label: "매직 방어", iconKey: "upg_magic_armor" },
    { id: "unique_weapon", label: "유니크 무기", iconKey: "upg_unique_weapon" },
    { id: "unique_armor", label: "유니크 방어", iconKey: "upg_unique_armor" },
  ],
  treasureBar: [
    { id: "lucky_coin", label: "행운의 동전", iconKey: "tr_lucky_coin" },
    { id: "angel_feather", label: "천사의 깃털", iconKey: "tr_angel_feather" },
    { id: "golden_magnifier", label: "황금 돋보기", iconKey: "tr_golden_magnifier" },
    { id: "knight_spirit", label: "기사의 기운", iconKey: "tr_knight_spirit" },
    { id: "fire_ring", label: "불의 반지", iconKey: "tr_fire_ring" },
  ],
  consumableBar: [
    { id: "golden_apple", label: "황금 사과", iconKey: "c_golden_apple" },
    { id: "pc_feast", label: "pc방만찬", iconKey: "c_pc_feast" },
    { id: "whetstone", label: "장인의 숫돌", iconKey: "c_whetstone" },
    { id: "merchant_map", label: "상인의 지도", iconKey: "c_merchant_map" },
  ],
};

/* =========================
   SHOP JSON (설명/옵션 UI용)
========================= */
const SHOP_JSON = {
  upgrades: [
    { to:"magic_weapon", name:"매직 무기", atk:7, cost:{ either:[ { normal_weapon:3 }, { normal_weapon:1, gold:5 } ] } },
    { to:"magic_armor",  name:"매직 방어구", def:2, cost:{ either:[ { normal_armor:3 }, { normal_armor:1, gold:5 } ] } },
    { to:"unique_weapon", name:"유니크 무기", atk:10, cost:{ either:[ { magic_weapon:3 }, { magic_weapon:1, gold:15 } ] } },
    { to:"unique_armor",  name:"유니크 방어구", def:4,  cost:{ either:[ { magic_armor:3 }, { magic_armor:1, gold:15 } ] } }
  ],
  treasures: [
    { id:"lucky_coin", name:"행운의 동전", gold:5, effect:"몬스터 처치 시 골드 +1 추가" },
    { id:"angel_feather", name:"천사의 깃털", gold:5, effect:"피격 시 데미지 -1" },
    { id:"golden_magnifier", name:"황금 돋보기", gold:5, effect:"보상 2배 도박 주사위 +1" },
    { id:"knight_spirit", name:"기사의 기운", gold:5, effect:"공격 시 데미지 +2" },
    { id:"fire_ring", name:"불의 반지", gold:5, effect:"공격한 몬스터 양 옆 몬스터에 데미지 +1" }
  ],
  consumables: [
    { id:"golden_apple", name:"황금 사과", gold:1, effect:"체력 +2" },
    { id:"pc_feast", name:"pc방만찬", gold:3, effect:"체력 전체 회복" },
    { id:"whetstone", name:"장인의 숫돌", gold:2, effect:"다음 공격 데미지 +3" },
    { id:"merchant_map", name:"상인의 지도", gold:2, effect:"필드 몬스터 6장 교체" }
  ],
};

const ITEM_KR = {
  normal_weapon: "일반무기",
  normal_armor: "일반방어",
  magic_weapon: "매직무기",
  magic_armor: "매직방어",
  unique_weapon: "유니크무기",
  unique_armor: "유니크방어",
  gold: "골드",
};

function fmtCostObj(obj){
  return Object.entries(obj).map(([k,v]) => `${ITEM_KR[k] || k}×${v}`).join(" + ");
}

function getUpgradeOptionsText(id){
  const u = SHOP_JSON.upgrades.find(x => x.to === id);
  if (!u) return [];
  const either = Array.isArray(u.cost?.either) ? u.cost.either : [];
  return either.map(fmtCostObj);
}

function getShopMeta(action, id){
  if (action === "upgrade") {
    const u = SHOP_JSON.upgrades.find(x => x.to === id);
    if (!u) return { name: id, desc: "" };
    const either = (u.cost?.either || []).map(fmtCostObj).join(" 또는 ");
    const effect = u.atk != null ? `공격 ${u.atk}` : (u.def != null ? `방어 ${u.def}` : "");
    return { name: u.name, desc: `${either} / ${effect}` };
  }
  if (action === "buyTreasure") {
    const t = SHOP_JSON.treasures.find(x => x.id === id);
    if (!t) return { name: id, desc: "" };
    return { name: t.name, desc: `골드×${t.gold} / ${t.effect}` };
  }
  if (action === "buyConsumable") {
    const c = SHOP_JSON.consumables.find(x => x.id === id);
    if (!c) return { name: id, desc: "" };
    return { name: c.name, desc: `골드×${c.gold} / ${c.effect}` };
  }
  return { name: id, desc: "" };
}

/* =========================
   FIELD BUTTONS
========================= */
els.diceBtn?.addEventListener("click", () => {
  socket.emit("rollDice", { roomCode: getRoomCode() });
});

els.endTurnBtn?.addEventListener("click", () => {
  socket.emit("endTurn", { roomCode: getRoomCode() });
  if (els.diceBtn) els.diceBtn.textContent = "🎲";
});

/* 상태창 소모품 클릭 사용(전역 위임) */
document.addEventListener("click", (e) => {
  const btn = e.target.closest(".cbtn");
  if (!btn || btn.disabled) return;
  const id = btn.dataset.consumableId;
  if (!id) return;
  socket.emit("useConsumable", { roomCode: getRoomCode(), id });
});

/* =========================
   RENDER
========================= */
function render(state) {
  renderPlayers(state);
  renderField(state);
  renderShopBars(state);
}

function renderPlayers(state) {
  const players = Array.isArray(state?.players) ? state.players : [];
  const currentId = state?.turn?.currentPlayerId || null;

  const top = players.slice(0, 2);
  const bottom = players.slice(2, 4);

  if (els.playersTopGrid) {
    els.playersTopGrid.innerHTML = top
      .map((p, idx) => playerCard(p, idx, p?.id && p.id === currentId))
      .join("");
  }
  if (els.playersBottomGrid) {
    els.playersBottomGrid.innerHTML = bottom
      .map((p, i) => playerCard(p, i + 2, p?.id && p.id === currentId))
      .join("");
  }
}

function playerCard(p, idx, isTurn) {
  const name = p?.name ?? `사용자 ${idx + 1}`;
  const hp = Number(p?.hp ?? 10);

  const equip = p?.equip || {};
  const inv = p?.inventory || {};

  const kills = Number(p?.kills ?? 0);
  const gold = Number(p?.gold ?? 0);

  const atk = Number(p?.stats?.atk ?? 0);
  const def = Number(p?.stats?.def ?? 0);

  const weaponCounts = inv?.weapons || { normal: 0, magic: 0, unique: 0 };
  const armorCounts  = inv?.armors  || { normal: 0, magic: 0, unique: 0 };
  const consumables  = inv?.consumables || {};

  const accList = Array.isArray(equip.accessories) ? equip.accessories : [];
  const accessoryHtml = accList
    .filter(Boolean)
    .map((id) => {
      const icon = ACCESSORY_ICON[id] || "•";
      const label = ACCESSORY_NAME[id] || id;
      return `<span class="accicon" title="${escapeHtml(label)}">${icon}</span>`;
    })
    .join("") || `<span class="muted">-</span>`;

  const whet = Number(p?.buffs?.nextAtkBonus || 0); // 숫돌(+3)
  const knightCount = accList.filter(x => x === "knight_spirit").length;
  const parts = [];
  if (whet > 0) parts.push(whet);
  for (let i = 0; i < knightCount; i++) parts.push(2);
  const atkText = `${atk}${parts.map(n => `+${n}`).join("")}`;

  const isMe = (myId && p?.id === myId);

  const consumableHtml = Object.entries(consumables)
    .filter(([, v]) => (Number(v) || 0) > 0)
    .map(([n, c]) => consumableBtnLine(n, c, isMe))
    .join("");

  return `
    <section class="card player">

      <div class="row row--head">
        <div class="name ${isTurn ? "is-turn" : ""}">${escapeHtml(name)}</div>
        <div class="hp">
          <span class="hp__label">HP</span>
          <span class="hp__val">${hp}</span>
        </div>
      </div>

      <div class="row row--slots">
        <div class="slot">
          <div class="slot__label">방어</div>
          <div class="slot__val">${def}</div>
        </div>
        <div class="slot">
          <div class="slot__label">무기</div>
          <div class="slot__val">${escapeHtml(atkText)}</div>
        </div>
        <div class="slot slot--acc">
          <div class="slot__val slot__val--acc">${accessoryHtml}</div>
        </div>
      </div>

      <div class="row row--counts">
        ${iconline("weapon_normal", "일반무기", weaponCounts.normal)}
        ${iconline("weapon_magic", "매직무기", weaponCounts.magic)}
        ${iconline("weapon_unique", "유니크무기", weaponCounts.unique)}
      </div>

      <div class="row row--counts">
        ${iconline("armor_normal", "일반방어", armorCounts.normal)}
        ${iconline("armor_magic", "매직방어", armorCounts.magic)}
        ${iconline("armor_unique", "유니크방어", armorCounts.unique)}
      </div>

      <div class="row row--bottom">
        <div class="plainlist">
          ${consumableHtml || `<span class="muted" style="font-size:12px">소모품 없음</span>`}
        </div>

        <div class="meta">
          <span class="meta__item">골드 <b>${gold}</b></span>
          <span class="meta__item">처치 <b>${kills}</b></span>
        </div>
      </div>

    </section>
  `;
}

function consumableBtnLine(name, count, isMe){
  const id = NAME_TO_CONSUMABLE_ID[name] || "";
  const iconKey = CONSUMABLE_KEY[name] || "c_golden_apple";
  const icon = ICON[iconKey] || "•";
  const disabled = (!isMe || !id) ? "disabled" : "";

  return `
    <button class="cbtn" type="button" data-consumable-id="${id}" ${disabled} title="${escapeHtml(name)}">
      <span class="cbtn__icon">${icon}</span>
      <span class="cbtn__count">${Number(count)||0}</span>
    </button>
  `;
}

function iconline(iconKey, ariaLabel, count) {
  const icon = ICON[iconKey] || "•";
  const rarityClass =
    iconKey.includes("_magic") ? "icon--magic" :
    iconKey.includes("_unique") ? "icon--unique" :
    "";

  return `
    <div class="iconline" aria-label="${escapeHtml(ariaLabel)}">
      <span class="icon ${rarityClass}" title="${escapeHtml(ariaLabel)}">${icon}</span>
      <span class="count">${Number(count) || 0}</span>
    </div>
  `;
}

/* ===== Field ===== */
function renderField(state) {
  const field = state?.field;
  if (!field) {
    els.monsterGrid.innerHTML = "";
    return;
  }

  const slots = Array.isArray(field.slots) ? field.slots : [];
  els.monsterGrid.innerHTML = slots.map((slot, idx) => slotToHtml(slot, idx)).join("");

  els.monsterGrid.onclick = (e) => {
    const cardEl = e.target.closest(".monster-card");
    if (!cardEl) return;

    const slotIndex = Number(cardEl.dataset.slotIndex);
    if (!Number.isFinite(slotIndex)) return;

    socket.emit("attack", { roomCode: getRoomCode(), slotIndex });
  };
}

function slotToHtml(slot, slotIndex) {
  if (slot?.type === "deck") {
    return `
      <div class="deck-slot">
        <div class="monster-line">
          <div class="monster-name">덱</div>
          <div class="monster-meta">남은 ${Number(slot.remaining) || 0}</div>
        </div>
      </div>
    `;
  }

  if (slot?.type === "monster") {
    const m = slot.card || {};
    const maxHp = Number(m.hp ?? 0);
    const hp = Number(m.currentHp ?? maxHp);
    const wounded = hp < maxHp && hp > 0;
    const dead = hp <= 0;

    return `
      <div class="monster-card ${dead ? "is-dead" : ""}" data-slot-index="${slotIndex}">
        <div class="monster-line">
          <div class="monster-name">${escapeHtml(m.name || "몬스터")}</div>
          <div class="monster-meta">
            <span class="mhp ${wounded ? "is-wounded" : ""}">${hp}</span>
            <span>/</span>
            <span>${Number(m.atk) || 0}</span>
            <span>/</span>
            <span>${Number(m.def) || 0}</span>
          </div>
        </div>
      </div>
    `;
  }

  return `
    <div class="monster-card is-dead" data-slot-index="${slotIndex}">
      <div class="monster-line">
        <div class="monster-name muted">비어있음</div>
        <div class="monster-meta">-</div>
      </div>
    </div>
  `;
}

/* ===== Shop ===== */
function renderShopBars(state){
  renderBar("upgradeBar", SHOP_BARS.upgradeBar, "upgrade", state);
  renderBar("treasureBar", SHOP_BARS.treasureBar, "buyTreasure", state);
  renderBar("consumableBar", SHOP_BARS.consumableBar, "buyConsumable", state);
}

function renderBar(containerId, items, action, state) {
  const el = document.getElementById(containerId);
  if (!el) return;

  el.innerHTML = items.map(it => {
    const meta = getShopMeta(action, it.id);

    let optHtml = "";
    if (action === "upgrade") {
      const opts = getUpgradeOptionsText(it.id);
      if (opts.length) {
        optHtml = `
          <div class="optrow">
            ${opts.map((t, i) =>
              `<button class="optbtn" type="button" data-id="${it.id}" data-opt="${i}">${escapeHtml(t)}</button>`
            ).join("")}
          </div>
        `;
      }
    }

    const stock = action === "buyTreasure"
      ? Number(state?.shop?.treasureStock?.[it.id] ?? 1)
      : null;
    const soldOut = action === "buyTreasure" && stock <= 0;
    const desc = soldOut
      ? `${meta.desc} / 매진`
      : (action === "buyTreasure" ? `${meta.desc} / 재고 ${stock}` : meta.desc);

    return `
      <div class="shop-item ${soldOut ? "is-soldout" : ""}">
        <button
          class="iconbtn"
          type="button"
          data-action="${action}"
          data-id="${it.id}"
          title="${escapeHtml(it.label)}"
          ${soldOut ? "disabled" : ""}
        >
          <span class="icon">${ICON[it.iconKey] || "•"}</span>
        </button>

        <div class="shop-item__text">
          <div class="shop-item__name">${escapeHtml(meta.name)}</div>
          <div class="shop-item__desc">${escapeHtml(desc)}</div>
          ${optHtml}
        </div>
      </div>
    `;
  }).join("");

  el.onclick = (e) => {
    const opt = e.target.closest(".optbtn");
    if (opt) {
      socket.emit("shopAction", {
        roomCode: getRoomCode(),
        action: "upgrade",
        id: opt.dataset.id,
        optionIndex: Number(opt.dataset.opt),
      });
      return;
    }

    const btn = e.target.closest(".iconbtn");
    if (!btn || btn.disabled) return;

    const action = btn.dataset.action;
    const id = btn.dataset.id;

    if (action !== "upgrade") {
      socket.emit("shopAction", { roomCode: getRoomCode(), action, id });
    }
  };
}

function escapeHtml(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}