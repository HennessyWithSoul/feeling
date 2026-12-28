import { table } from "../../table.js";
export { rules } from "./rules.js";

import { value, face, tile, artworkFor } from "./cards.js";
function stack(card, count, label) {
  const thickness = Math.min(18, 1 + (count - 1) * 0.24);
  return `<div class="stack" style="--thickness:${thickness}px"><div class="pile-cards${count > 1 ? " layered" : ""}">${tile(card, "disabled", "stack")}</div><small>${label} · ${count}</small></div>`;
}

export function render(el, v, names, i, send, seatLink, seats, context = {}) {
  const { phase, turn, caller, result, ready, round, done } = v;
  const mine = turn === i,
    waiting = ready.includes(i),
    drawn = phase === "drawn",
    choose = phase === "choose",
    pending = drawn || phase === "top";
  const n = drawn && mine ? value(v.draw) : 0;
  const skill = n >= 7 && n <= 12;
  const ability = n <= 8 ? "PEEK" : n <= 10 ? "SPY" : "SWAP";
  const action = (type, text) => `<button data-op="${type}">${text}</button>`;
  const label = (j) =>
    j + 1 + " · " + names[j] + (j === i ? "（我）" : "");
  const readyButton = waiting
    ? "等待其他玩家确认（" + ready.length + "/" + names.length + "）"
    : action("ready", result ? "准备下一局" : "记好了");
  const title = `<div class="cbtitle"><b>卡波　·　第 ${round} 局</b><span>牌堆剩余 ${v.left} 张</span></div>`;
  let selected = [],
    mode = "";
  const held = pending
    ? `<div class="pending-card">${tile(drawn ? v.draw ?? -1 : v.heldTop)}<small>${drawn ? "摸牌" : "明牌"}</small></div>`
    : "";
  const callerBadge = '<span class="caller-cat"><img src="/games/cabo/caller.svg" alt="已喊卡波"><span class="call-bubble">CABO!</span></span>';
  const panel = (j) =>
    `<div data-player="${j}" class="cbseat ${turn === j && !result && phase !== "opening" ? "moving" : ""} ${j === caller ? "called" : ""}"><div>${seatLink(j, label(j))} <b>${v.scores[j]} 分${v.skip?.[j] ? " · 待跳过" : ""}</b>${j === caller ? callerBadge : ""}</div><div class="cbhand">${v.hands[j].map((c, k) => tile(c, `data-seat="${j}" data-slot="${k}" aria-label="${label(j)} 的 ${k + 1} 号牌 ${face(c)}"`)).join("")}</div></div>`;
  const place = (j) =>
    j < 0
      ? ""
      : `<div class="${j === i ? "self" : "others"}">${panel(j)}</div>`;
  const controls = result
    ? done
      ? ""
      : readyButton
    : phase === "opening"
      ? readyButton
      : !mine
        ? names[turn] + (phase === "resolving" ? " · 动作结算中" : phase === "peek" ? " 正在查看手牌" : " 正在行动")
        : choose
          ? action("draw", "摸牌堆") +
            action("top", "弃牌堆") +
            (caller === null ? action("call", "喊卡波") : "")
          : pending
            ? (skill ? action("skill", "发动 " + ability) : "") +
              action("exchange", "换牌") +
              (drawn ? action("discard", "直接弃掉") : "")
            : action("finish", "看好了");
  const choices = `<div class="cbhint"></div><div class="cbactions">${controls}</div>`;
  const board = `<div class="cbmiddle"><div class="piles">${stack(-1, v.left, "摸牌堆")}${stack(v.top, v.pileCount, "弃牌堆")}${held}</div></div>${choices}`;
  const compact = result && el.querySelector(".cb-score.compact")?.dataset.round === String(round);
  const scroll = el.querySelector(".score-list")?.scrollTop || 0;
  const ranked = done && context.ratingAfter;
  const order = names.map((_,j) => j);
  const ranks = result?.ranks ?? v.scores.map(s => 1 + v.scores.filter(x => x < s).length);
  if (done) order.sort((a,b) => ranks[a]-ranks[b]);
  const drawnMatch = done && ranks.every(rank => rank === 1);
  const podium = done && !drawnMatch ? result.winners.map(j=>names[j]).join("、") +
    (result.winners.length > 1 ? " 并列获胜" : " 获胜") : "全场平局";
  const pointsCell = j => {
    if (!ranked) return "";
    if (typeof context.players[j] !== "string") return "<td>—</td>";
    const delta = context.ratingDelta[j];
    return `<td>${context.ratingAfter[j]} <b class="${delta>0?"gain":delta<0?"loss":""}">${delta>0?"+":""}${delta}</b></td>`;
  };
  const center = result ? `
    <section class="cb-score${compact ? " compact" : ""}" data-round="${round}">
      <div class="score-heading"><h3>${done ? "比赛结束" : "第 "+round+" 局结算"}</h3>
        <button class="score-toggle" aria-expanded="${!compact}">${compact ? "展开" : "收起"}</button></div>
      <div class="score-list">
        ${done ? `<strong>${podium}</strong>` : ""}
        <table><thead><tr>${done?"<th>名次</th>":""}<th>玩家</th><th>牌分</th><th>本局</th><th>累计</th>${ranked?"<th>竞技基础分</th>":""}</tr></thead>
        <tbody>${order.map(j=>`<tr>${done ? `<td>${drawnMatch ? "平局" : (ranks.filter(n=>n===ranks[j]).length>1?"并列":"")+ranks[j]}</td>` : ""}<td>${seatLink(j,label(j))}${result.bombs[j] ? "王炸" : caller === j ? "喊卡波" : ""}</td>
          <td>${result.raw[j]}</td><td>+${result.delta[j]}</td><td>${v.scores[j]}${result.saved.includes(j) ? "（减 50）" : ""}</td>${pointsCell(j)}</tr>`).join("")}</tbody></table>
      </div>
      <div class="score-foot">${choices}</div>
    </section>` : board;
  el.innerHTML = `<section class="cb">${title}${table(8, seats, place, center, "cabo-table", seats[i])}</section>`;
  if (result) {
    const score = el.querySelector(".cb-score");
    score.querySelector(".score-list").scrollTop = scroll;
    score.querySelector(".score-toggle").onclick = e => {
      const hidden = score.classList.toggle("compact");
      e.currentTarget.textContent = hidden ? "展开" : "收起";
      e.currentTarget.setAttribute("aria-expanded", String(!hidden));
    };
  } else if (caller !== null) {
    const notice = document.createElement("div");
    notice.className = "last-lap";
    notice.textContent = names[caller] + " 喊了卡波 · 最后一轮";
    el.querySelector(".cbtitle").append(notice);
  }
  if (mine && choose) {
    el.querySelectorAll(".stack .tile").forEach((card, index) => {
      const type = index ? "top" : "draw";
      card.disabled = false;
      card.setAttribute("aria-label", index ? "拿弃牌堆顶牌" : "从摸牌堆摸牌");
      card.onclick = () => send({ type });
    });
  }
  const lastMove = v.motions.at(-1);
  if (phase === "peek") showSkill(el, lastMove, mine);
  if (phase === "resolving" && lastMove?.type === "swap" && lastMove.actor === turn && !v.skip?.[turn])
    showSkill(el, lastMove, false);
  // Keep the label upright even on rotated side racks. It only reads the
  // physical slot, so concealed cards never reveal their face in the tooltip.
  const tip = document.createElement("span");
  tip.className = "slot-tip";
  tip.setAttribute("role", "tooltip");
  for (const card of el.querySelectorAll(".others .cbhand .tile:not(.gap)")) {
    const {seat,slot} = card.dataset;
    card.removeAttribute("title");
    card.onpointerenter = card.onfocus = () => {
      tip.textContent = names[seat] + " · 第 " + (+slot + 1) + " 号牌";
      el.querySelector(".cabo-table").append(tip);
      const tableBox = tip.parentElement.getBoundingClientRect();
      const box = card.getBoundingClientRect();
      const x = box.left + box.width / 2 - tableBox.left - tip.offsetWidth / 2;
      const y = box.top - tableBox.top - tip.offsetHeight - 8;
      tip.style.left = Math.max(6,Math.min(x,tableBox.width-tip.offsetWidth-6)) + "px";
      tip.style.top = (y < 0 ? box.bottom-tableBox.top+8 : y) + "px";
    };
    card.onpointerleave = card.onblur = () => tip.remove();
  }
  // Only enlarge cards that are already face-up in this player's view.
  for (const card of el.querySelectorAll(".side-rack .cbhand .front")) {
    const preview = document.createElement("span");
    preview.className = "side-preview";
    preview.setAttribute("aria-hidden", "true");
    preview.append(card.querySelector(".card-art").cloneNode());
    const show = () => card.closest(".cbseat").append(preview);
    for (const event of ["pointerenter","focus"]) card.addEventListener(event, show);
    for (const event of ["pointerleave","blur"]) card.addEventListener(event, () => preview.remove());
  }
  const hint = el.querySelector(".cbhint"),
    actions = el.querySelector(".cbactions");
  function update() {
    actions.innerHTML = controls;
    if (!result) {
      hint.textContent =
        phase === "opening"
          ? waiting
            ? "已盖牌"
            : "记住第 3、4 张牌，确认后盖回"
          : !mine
            ? ""
            : phase === "peek"
              ? "只有你能看见这张牌"
              : mode === "skill"
                ? n <= 8
                  ? "点选自己的一张牌"
                  : n <= 10
                    ? "点选对手的一张牌"
                    : selected.length
                      ? `用第 ${selected[0] + 1} 张换对手的任意一张`
                      : "先点选自己要换出的一张牌"
                : mode === "exchange"
                  ? "点选要换出的手牌，多张须同点"
                  : choose
                    ? "选择一个牌堆，或喊卡波"
                    : drawn
                      ? skill ? "可发动 " + ability + "，或换牌、弃牌" : "选择换牌或直接弃掉"
                      : "明牌只能换入手牌";
      if (choose && caller !== null && mine) hint.textContent = "请选择一个牌堆";
      if (mode === "exchange")
        actions.innerHTML =
          (selected.length ? action("replace", "确认 " + selected.length + " 换 1") : "") +
          action("cancel", "取消");
      if (mode === "skill") actions.innerHTML = action("cancel", "取消技能");
      el.querySelector(".pending-card")?.classList.toggle("casting", mode === "skill");
    }
    el.querySelectorAll("[data-slot]").forEach((b) => {
      const j = +b.dataset.seat,
        k = +b.dataset.slot;
      const available =
        mode === "skill"
          ? n <= 8
            ? j === i
            : n <= 10
              ? j !== i
              : j === i || selected.length === 1
          : j === i;
      b.disabled =
        !mine || !pending || !mode || !available || v.hands[j][k] === null;
      b.classList.toggle("skill-target", mode === "skill" && !b.disabled);
      b.classList.toggle("picked", j === i && selected.includes(k));
      b.dataset.order = selected.indexOf(k) + 1;
      b.onclick = () => {
        if (mode === "skill") {
          if (n <= 10) return send({ type: "skill", seat: j, slot: k });
          if (j !== i)
            return send({ type: "skill", own: selected[0], seat: j, slot: k });
          selected = selected[0] === k ? [] : [k];
          return update();
        }
        selected = selected.includes(k)
          ? selected.filter((x) => x !== k)
          : [...selected, k];
        update();
      };
    });
    actions.querySelectorAll("button").forEach(
      (b) =>
        (b.onclick = () => {
          const type = b.dataset.op;
          if (["skill", "cancel", "exchange"].includes(type)) {
            selected = [];
            mode = type === "cancel" ? "" : type;
            update();
          } else send({ type, slots: selected });
        }),
    );
  }
  update();
}

// Concealed targets never receive artwork from another player's private view.
function showSkill(el, move, caster, transient = false) {
  if (!move) return;
  const swap = move.type === "swap";
  const name = swap ? "SWAP" : move.actor === move.seat ? "PEEK" : "SPY";
  for (const seat of new Set([move.actor, move.seat])) {
    const anchor = el.querySelector(`[data-player="${seat}"] > div`);
    if (!anchor) continue;
    const bubble = document.createElement("span");
    bubble.className = "skill-bubble";
    bubble.textContent = name + (seat === move.actor ? "" : swap ? " · 被交换" : " · 被查看");
    anchor.append(bubble);
    if (transient) setTimeout(() => bubble.remove(), 2400);
  }
  const target = el.querySelector(`[data-seat="${move.seat}"][data-slot="${move.slot}"]`);
  if (!target) return;
  if (swap) {
    const own = el.querySelector(`[data-seat="${move.actor}"][data-slot="${move.own}"]`);
    for (const card of [target, own]) {
      card?.classList.add("skill-target");
      setTimeout(() => card?.classList.remove("skill-target"), 1700);
    }
    return;
  }
  if (transient) {
    // A bot can finish a peek between two polls. Replay it without changing
    // the new hand or revealing the value in the previous hand.
    const mask = document.createElement("span");
    mask.className = "unknown-face";
    mask.textContent = "?";
    target.append(mask);
    target.classList.add("revealing");
    setTimeout(() => {
      mask.remove();
      target.classList.remove("revealing");
    }, 1750);
    return;
  }
  target.classList.add("revealing");
  if (!caster) {
    target.classList.remove("front");
    target.title = "仅发动者可见";
    target.setAttribute("aria-label", target.title);
    target.innerHTML = '<span class="unknown-face">?</span>';
  }
}

// Capture the previous layout before the room redraws, including the private draw.
export function beforeRender(el, previous, v) {
  if (previous.round !== v.round) return;
  if (v.result) {
    if (!previous.result && !matchMedia("(prefers-reduced-motion: reduce)").matches)
      queueMicrotask(() => {
        for (const card of el.querySelectorAll(".cbhand .front")) {
          card.animate([{transform:"rotateY(-90deg)"},{transform:"rotateY(0deg)"}],
            {duration:550,delay:70*Number(card.dataset.slot),fill:"backwards",easing:"ease-out"});
        }
        el.querySelector(".cb-score")?.animate([{opacity:0,translate:"0 12px"},{opacity:1,translate:"0 0"}],
          {delay:680,duration:360,fill:"backwards"});
      });
    return;
  }
  const last = previous.motions?.at(-1)?.id ?? 0;
  const moves = (v.motions ?? []).filter((m) => m.id > last);
  queueMicrotask(() => {
    for (const m of moves) {
      if ((m.type === "swap" && v.phase !== "resolving") || (m.type === "peek" && v.phase !== "peek")) {
        showSkill(document, m, false, true);
      }
    }
  });
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (!v.result) {
    queueMicrotask(() => {
      for (const card of document.querySelectorAll(".cbhand .tile")) {
        const { seat, slot } = card.dataset;
        const before = previous.hands[seat]?.[slot],
          after = v.hands[seat][slot];
        if (card.classList.contains("revealing")) continue;
        const peek = previous.phase === "peek" && previous.motions.at(-1);
        const closing = peek && peek.seat === +seat && peek.slot === +slot;
        if (!closing && (before === after || before === null || after === null)) continue;
        if (
          !v.skip?.[seat] &&
          v.phase !== "peek" &&
          previous.phase !== "peek" &&
          previous.phase !== "opening"
        )
          continue;
        card.animate(
          [
            {
              transform: "perspective(450px) translateZ(12px) rotateY(-90deg)",
            },
            {
              transform: "perspective(450px) translateZ(15px) rotateY(8deg)",
              offset: 0.73,
            },
            { transform: "perspective(450px) translateZ(0) rotateY(0deg)" },
          ],
          { duration: 430, easing: "ease-out" },
        );
      }
    });
  }
  const taking = previous.phase === "choose" && ["drawn", "top"].includes(v.phase);
  if (!moves.length && !taking) return;
  const rect = (s) => el.querySelector(s)?.getBoundingClientRect();
  const hand = (j, k) => rect(`[data-seat="${j}"][data-slot="${k}"]`);
  const discard = rect(".piles>div:nth-child(2) .tile");
  const heldCard = rect(".pending-card .tile");
  const source = heldCard ?? rect(".piles .tile");
  const duration = taking ? 520 : 1050,
    stagger = 140,
    exchangeDelay = 260;
  function fly(c, from, target, delay) {
    const fallback = rect(target);
    queueMicrotask(() => {
      const to =
        document.querySelector(target)?.getBoundingClientRect() ?? fallback;
      animateCard(c, from, to, delay, moves.some(m => m.card === c && m.type === "peek"));
    });
  }
  function animateCard(c, from, to, delay, highlight, bend = 1) {
    if (!from || !to) return;
    const temp = document.createElement("template");
    temp.innerHTML = tile(c);
    const node = temp.content.firstElementChild;
    node.classList.add("flying-card");
    if (highlight) node.classList.add("skill-flight");
    document.body.append(node);
    const x = from.left + from.width / 2 - 22,
      y = from.top + from.height / 2 - 28;
    const dx = to.left + to.width / 2 - 22 - x,
      dy = to.top + to.height / 2 - 28 - y;
    const length = Math.hypot(dx, dy) || 1;
    const midX = x + dx / 2 - (30 * bend * dy) / length,
      midY = y + dy / 2 + (30 * bend * dx) / length;
    const frames = [
      [x, y, from, 0],
      [midX, midY, from, 0.48],
      [x + dx, y + dy, to, 1],
    ].map(([px, py, rect, offset]) => {
      const airborne = offset === 0.48;
      const size = airborne
        ? Math.max(from.width, to.width) * 1.04
        : rect.width;
      const scale = Math.min(3, size / 44);
      const lift = airborne ? Math.min(45, length * 0.13) : 0;
      return {
        offset,
        opacity: 1,
        transform: `translate(${px}px,${py - lift}px) perspective(580px) translateZ(${lift * 2}px) rotateX(${airborne ? -14 : 19}deg) rotateZ(${airborne ? bend * 10 : 0}deg) scale(${scale})`,
        boxShadow: `0 ${2 + lift * 0.3}px ${3 + lift * 0.38}px #02071980`,
      };
    });
    const anim = node.animate(frames, { duration, delay, easing: "ease-in-out" });
    anim.onfinish = anim.oncancel = () => node.remove();
  }
  // Reveal destination cards when their flying counterparts arrive.
  const arrivals = new Map();
  const arrive = (selector, ms) => arrivals.set(selector, ms);
  const slot = (j, k) => `[data-seat="${j}"][data-slot="${k}"]`;
  const pileCards = ".piles>div:nth-child(2) .pile-cards";
  const pile = pileCards + " .tile";
  if (taking) {
    const fromTop = v.phase === "top";
    fly(fromTop ? v.heldTop : v.draw ?? -1, fromTop ? discard : source, ".pending-card .tile", 0);
    arrive(".pending-card .tile", duration);
  }
  let pileArrival;
  moves.forEach((m, index) => {
    const delay = index * 760;
    pileArrival = delay + duration + ((m.slots?.length ?? 1) - 1) * stagger;
    if (m.type === "replace") {
      arrive(slot(m.actor, m.slots[0]), delay + duration + exchangeDelay);
      m.slots.forEach((k, a) =>
        fly(m.old[a], hand(m.actor, k), pile, delay + a * stagger),
      );
      fly(
        m.incoming,
        heldCard ?? (m.incoming === -1 ? source : discard),
        slot(m.actor, m.slots[0]),
        delay + exchangeDelay,
      );
    } else {
      fly(m.card, source, pile, delay);
      if (m.type === "swap") {
        const own = m.own ?? m.slot;
        arrive(slot(m.actor, own), delay + duration + exchangeDelay);
        arrive(slot(m.seat, m.slot), delay + duration + exchangeDelay);
        const a = hand(m.actor, own),
          b = hand(m.seat, m.slot);
        fly(
          previous.hands[m.actor][own] ?? -1,
          a,
          slot(m.seat, m.slot),
          delay + exchangeDelay,
        );
        fly(
          previous.hands[m.seat][m.slot] ?? -1,
          b,
          slot(m.actor, own),
          delay + exchangeDelay,
        );
      }
    }
  });
  queueMicrotask(() => {
    // Hold the previous face on the stack until the replacement lands.
    const destination = document.querySelector(pile);
    if (destination && pileArrival && previous.top === null) {
      arrive(pileCards, pileArrival);
    } else if (destination && pileArrival && previous.top !== v.top) {
      destination.insertAdjacentHTML("beforeend", artworkFor(previous.top));
      const cover = destination.lastElementChild;
      cover.classList.add("previous-top");
      const hold = cover.animate([{ opacity: 1 }, { opacity: 0 }], {
        delay: pileArrival - 75, duration: 75, fill: "both",
      });
      hold.onfinish = hold.oncancel = () => cover.remove();
    }
    for (const [selector, duration] of arrivals)
      document
        .querySelector(selector)
        ?.animate(
          [{ opacity: 0 }, { opacity: 0, offset: 0.85 }, { opacity: 1 }],
          duration,
        );
  });
}
