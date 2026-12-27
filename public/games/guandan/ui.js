export { rules } from "./rules.js";

// The turn clock is inserted by room() just after render. Reuse the same
// promise so subsequent layouts run as microtasks before the browser paints.
let boardModule;

const ranks = "2 3 4 5 6 7 8 9 10 J Q K A".split(" ");
const teams = grades => `1、3 队 ${ranks[grades[0]]}　2、4 队 ${ranks[grades[1]]}`;
export function roomInfo(s) {
  return s ? `第 ${s.round} 局打 ${ranks[s.grade]} · ${teams(s.grades)}` : "对家组队 · 1 与 3，2 与 4";
}
function face(c) {
  const n=c%54;
  return n>=52 ? (n===53 ? "大王" : "小王") : "♠♥♣♦"[n%4]+ranks[Math.floor(n/4)];
}
function openingText(o) {
  if (!o) return "自由领出";
  const lead = (o.turn+1)+" 号先出";
  if (o.resisted) return "双大王抗贡 · 头游 "+lead;
  if (o.flipped != null) return "翻牌 "+face(o.flipped)+" · "+lead;
  return o.exchanges.map(x=>`${x.from+1} 号贡 ${face(x.card)}，${x.to+1} 号还 ${face(x.back)}`).join(" · ")+" · "+lead;
}
function strength(c,grade) {
  const n = c % 54;
  if (n >= 52) return n;
  const rank = Math.floor(n / 4);
  return rank === grade ? 13 : rank;
}

function card(c,grade) {
  const n = c % 54, joker = n >= 52;
  const wild = n === grade*4+1;
  return `<button class="card ${n%2 ? "ruby" : ""} ${joker ? "joker" : ""}" data-card="${c}" aria-label="${face(c)}${wild?" 逢人配":""}">
    <img src="/games/guandan/faces/${n}.webp" draggable="false" alt="">
    ${wild ? '<span class="gd-wild">配</span>' : ""}
  </button>`;
}
// The server clock keeps every seat in sync and avoids restarting on refresh.
function deal(arena, until, cards) {
  cancelAnimationFrame(arena.dealFrame);
  const rack = arena.querySelector(".hand");
  const counters = arena.querySelectorAll(".gd-count");
  const message = arena.querySelector(".gd-progress");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let last = -1;
  function update() {
    if (!arena.isConnected || !rack.isConnected) return;
    const left = Math.max(0, until - Date.now());
    const count = left && !reduced ? Math.max(1, cards.length - Math.ceil(left / 160) + 1) : cards.length;
    if (count !== last) {
      cards.forEach((card,index) => {
        card.hidden = index >= count;
        if (last >= 0 && index === count-1 && !reduced && left)
          card.animate([
            { opacity: .4, marginLeft: "calc(-1 * var(--step))", translate: "5px -4px" },
            { opacity: 1, marginLeft: "0px", translate: "0 0" },
          ], { duration: 145, easing:"ease-out" });
      });
      counters.forEach(node => node.textContent = count);
      message.textContent = "发牌中　" + count + " / " + cards.length;
      arena.dataset.dealt = count;
      arena.updateFans?.(count);
      last = count;
    }
    rack.inert = left > 0;
    arena.classList.toggle("dealing",left > 0);
    if (left) arena.dealFrame = requestAnimationFrame(update);
    else delete arena.dataset.dealt;
  }
  update();
}

export function render(el, v, names, i, send, seatLink, seats, context) {
  const grade = v.grade ?? 0;
  const drawCard = c => card(c,grade);
  const myTurn = v.turn === i && !v.done;
  const panel = (
    name,
    j,
  ) => `<div class="gd-label ${v.turn === j && !v.done ? "active" : ""}" data-side="${(j - i + 4) % 4}">
    ${seatLink(j, name)}<span>${j === i ? "自己" : (i + j) % 2 ? "对手" : "队友"} · ${v.counts[j] ? `<b class="gd-count${v.counts[j] <= 10 ? " reporting" : ""}">${v.counts[j] <= 10 ? "报 " : ""}${v.counts[j]}</b> 张` : "第 " + (v.order.indexOf(j) + 1) + " 名"}${v.passed.includes(j) ? " · 过牌" : ""}</span></div>`;
  const center = v.done
    ? `<div class="center"><h2>${v.winners.includes(i) ? "我方" : "对方"}获胜 · 升 ${v.level} 级</h2>
        <span>${v.order[0]+1} 号位头游 · 队友 ${(v.order[0]+2)%4+1} 号位第 ${5-v.level} 名</span>
        <span>${v.level === 3 ? "双下，提前结算" : "头游所在队获胜"} · ${v.nextRound ? "下局打 "+ranks[v.nextRound.grade] : "本局结束"}</span>
        ${v.nextRound ? `<span>${teams(v.nextRound.grades)}</span>` : ""}</div>`
    : `<div class="center">${v.last ? names[v.last.seat] + " · " + v.last.name + '<div class="cards">' + v.last.cards.map(drawCard).join("") + "</div>" : v.log.length ? "新一轮 · 自由领出" : openingText(v.opening)}</div>`;
  const hints = v.hints || [];
  const controls = v.done
    ? ""
    : `<p aria-live="polite">${myTurn ? (hints.length ? "轮到你出牌" : "轮到你出牌 · 没有能压过的牌") : "等待 " + names[v.turn] + " 出牌"} · 本局打 ${ranks[grade]}</p>
  <div class="gd-actions"><button id="hint" ${myTurn && hints.length ? "" : "disabled"}>提示</button><button id="pass" ${myTurn && v.last ? "" : "disabled"}>过牌</button><button id="play" disabled>出牌</button></div>`;
  let arena = el.querySelector(".gd-arena");
  if (!arena) {
    arena = document.createElement("section");
    arena.className = "players gd-arena";
    el.append(arena);
    arena.innerHTML = `
    <div class="camera-tools"><button class="reset-camera" title="回到自己的座位">牌手视角</button><button class="wide-camera" title="拉远查看四人，拖动旋转，滚轮缩放">全景视角</button><button class="turn-camera" data-step="-1" aria-label="向左转动视角">‹</button><button class="turn-camera" data-step="1" aria-label="向右转动视角">›</button></div>
    `;
  }
  const hand = arena.querySelector(".hand");
  const sameHand = hand && !v.done && hand.dataset.key === v.hand.join(",");
  const previous = sameHand && arena.dataset.turn === String(v.turn);
  for (const child of [...arena.children]) {
    if (!child.matches("canvas, .camera-tools") && !(sameHand && child === hand)) child.remove();
  }
  arena.dataset.turn = v.turn;
  if (!previous) arena.dataset.hint = "0";
  arena.insertAdjacentHTML("beforeend", `
    <span class="gd-mode">${context.ranked ? "竞技场" : "休闲场"} · 第 ${v.round || 1} 局 · 级牌 ${ranks[grade]}<small>${teams(v.grades || [0,0])}</small></span>
    ${names.map(panel).join("")}
    <div class="felt"><span class="gd-progress"></span>${center + controls}</div>
    ${v.done || sameHand ? "" : `<div class="cards hand" data-key="${v.hand.join(",")}">${[...v.hand].sort((a,b) => strength(b,grade)-strength(a,grade)).map(drawCard).join("")}</div>`}
  `);
  (boardModule ??= import("../../models.js")).then(m => m.mountBoard(arena, context, i, v));
  if (v.done) return;
  const buttons = [...arena.querySelectorAll(".hand button")];
  if (context.dealUntil || arena.classList.contains("dealing"))
    deal(arena, context.dealUntil, buttons);
  const selected = new Set(buttons.filter(b => b.classList.contains("chosen")).map(b => +b.dataset.card)),
    play = el.querySelector("#play");
  play.disabled = !myTurn || !selected.size;
  arena.querySelector("#hint").onclick = () => {
    const index = Number(arena.dataset.hint) % hints.length;
    const hint = hints[index];
    arena.dataset.hint = String(index + 1);
    selected.clear();
    hint.cards.forEach(c => selected.add(c));
    for (const b of buttons) b.classList.toggle("chosen",selected.has(+b.dataset.card));
    play.disabled = false;
    arena.querySelector(".felt p").textContent = "轮到你出牌 · " + hint.name + "　" + (index+1) + "/" + hints.length;
  };
  const rack = arena.querySelector(".hand");
  function setCard(button, chosen) {
    const c = +button.dataset.card;
    button.classList.toggle("chosen", chosen);
    if (chosen) selected.add(c);
    else selected.delete(c);
    play.disabled = !myTurn || !selected.size;
    if (myTurn && hints.length) arena.querySelector(".felt p").textContent = "轮到你出牌 · 本局打 "+ranks[grade];
  }
  // Capture on the rack: raised and overlapping cards need not receive
  // pointerenter. Interpolate skipped indices even during a fast swipe.

  rack.onpointerdown = e => {
    const button = e.target.closest("[data-card]");
    if (!button || e.button !== 0 || !e.isPrimary) return;
    const index = buttons.indexOf(button);
    rack.swipe = { id:e.pointerId, index, chosen:!selected.has(+button.dataset.card) };
    rack.setPointerCapture(e.pointerId);
    setCard(button, rack.swipe.chosen);
  };
  rack.onpointermove = e => {
    const swipe = rack.swipe;
    if (!swipe || swipe.id !== e.pointerId) return;
    const button = document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-card]");
    const index = buttons.indexOf(button);
    if (index < 0 || index === swipe.index) return;
    const step = Math.sign(index-swipe.index);
    while (swipe.index !== index) {
      swipe.index += step;
      setCard(buttons[swipe.index],swipe.chosen);
    }
  };
  rack.onlostpointercapture = rack.onpointercancel = () => { rack.swipe = null; };
  rack.onclick = e => {
    const button = e.target.closest("[data-card]");
    if (button && e.detail === 0) setCard(button,!selected.has(+button.dataset.card));
  };
  play.onclick = () => send({ cards: [...selected] });
  el.querySelector("#pass").onclick = () => send({ cards: [] });
}
