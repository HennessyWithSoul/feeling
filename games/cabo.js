import { randomInt } from "node:crypto";
const points = (c) => (c >= 52 ? 0 : 1 + Math.floor(c / 4));
const check = (v) => {
  if (!v) throw Error("当前不能这样操作");
};
const valid = (j) => Number.isInteger(j) && j >= 0 && j < 4;
const seats = (g, fn) => g.scores.map((_, i) => fn(i));
// Physical seat indices increase clockwise.
const next = (g, i, steps = 1) =>
  (i + g.scores.length - (steps % g.scores.length)) % g.scores.length;
const sum = (h) => h.reduce((s, c) => (c === null ? s : s + points(c)), 0);
export function start(n) {
  check(Number.isInteger(n) && n >= 2 && n <= 8);
  return deal({
    scores: Array(n).fill(0),
    revived: Array(n).fill(false),
    round: 0,
    done: false,
  });
}
export function buildDeck(n) {
  const pack = Array.from({ length: 54 }, (_, i) => i).filter(
    (c) => c !== 50 && c !== 51,
  );
  if (n <= 4) return pack;
  if (n >= 7) return pack.concat(pack);
  const half = [];
  for (let i = 0; i < 48; i += 4) {
    const start = randomInt(4);
    half.push(i + start, i + ((start + 1) % 4));
  }
  half.push(48 + randomInt(2), 52 + randomInt(2));
  return pack.concat(half);
}
function deal(g) {
  const deck = buildDeck(g.scores.length);
  for (let i = deck.length - 1; i; i--) {
    const j = randomInt(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const hands = seats(g, () => deck.splice(0, 4));
  Object.assign(g, {
    deck,
    hands,
    exposed: hands.map(() => Array(4).fill(false)),
    motions: [],
    botAfter: 0,
    plannedSlots: null,
    skip: seats(g, () => false),
    pile: [deck.pop()],
    turn: 0,
    phase: "opening",
    ready: [],
    draw: null,
    peek: null,
    caller: null,
    result: null,
    steps: 0,
    known: hands.map(() => hands.map(() => Array(4).fill(null))),
    events: [],
    log: g.log ?? [],
    memory: hands.map((h) => h.map((c, j) => (j >= 2 ? points(c) : null))),
  });
  g.round++;
  return g;
}
function event(g, n, card, count = 1, seat = -1, slot = -1, own = -1) {
  g.events.push([g.turn, n, card, count, seat, slot, own]);
  if (g.events.length > 24) g.events.shift();
}
function log(g, text) {
  g.log.unshift({ seat: g.turn, round: g.round, text });
}
export function settle(g) {
  const raw = g.hands.map(sum);
  const bombs = g.hands.map(
    (h) =>
      h
        .map((c) => (c === null ? -1 : points(c)))
        .sort((a, b) => a - b)
        .join() === "12,12,13,13",
  );
  const delta = raw.map((v, i) =>
    bombs.some(Boolean)
      ? bombs[i]
        ? 0
        : v + 50
      : i === g.caller
        ? v === Math.min(...raw)
          ? 0
          : v + 10
        : v,
  );
  const saved = [];
  g.scores = g.scores.map((s, i) => {
    const total = s + delta[i];
    if (total === 100 && !g.revived[i]) {
      g.revived[i] = true;
      saved.push(i);
      return 50;
    }
    return total;
  });
  g.done = g.scores.some((s) => s > 100);
  const ranks = g.scores.map(score => 1 + g.scores.filter(other => other < score).length);
  const draw = g.done && ranks.every(rank => rank === 1);
  g.result = {
    ranks, draw,
    raw,
    delta,
    saved,
    bombs,
    winners: draw ? [] : seats(g, i => i).filter(i => ranks[i] === 1),
  };
  g.phase = "result";
  g.ready = [];
  g.turn = 0;
  g.draw = null;
  g.peek = null;
}
function end(g) {
  g.botAfter = 0;
  g.plannedSlots = null;
  g.steps++;
  g.draw = null;
  g.peek = null;
  for (;;) {
    g.turn = next(g, g.turn);
    if (g.turn === g.caller || !g.deck.length) return settle(g);
    if (!g.skip[g.turn]) break;
    g.skip[g.turn] = false;
    log(g, "因换牌失败，跳过本回合");
  }
  g.phase = "choose";
}
function replacement(source, positions) {
  const target = positions.split("、")[0];
  return `用${source}替换自己的第 ${positions} 张牌` +
    (positions.includes("、") ? `，新牌放在第 ${target} 个位置` : "");
}

// Saved games may still contain the previous log format with face values.
function publicEntry(entry) {
  const { text } = entry;
  const old = /^(摸牌|明牌)换掉了 [、0-9]+（([、0-9]+) 号位）$/.exec(text);
  if (old) return { ...entry, text: replacement(old[1] === "摸牌" ? "摸到的牌" : "弃牌堆顶牌", old[2]) };
  if (/^弃掉 \d+$/.test(text)) return { ...entry, text: "弃掉摸到的牌" };
  if (text.startsWith("换牌失败（")) return { ...entry, text: "换牌失败，结束回合" };
  return entry;
}

export function view(g, i) {
  // A reserved discard stays in storage until the exchange succeeds, but
  // everyone sees it in the pending slot, outside the visible pile.
  const reserved = g.phase === "top";
  const pileCount = g.pile.length - (reserved ? 1 : 0);
  const {
    phase,
    round,
    scores,
    revived,
    turn,
    caller,
    done,
    result,
    log,
    ready,
    steps,
  } = g;
  return {
    phase,
    round,
    scores,
    revived,
    turn,
    caller,
    done,
    result,
    log: log.map(publicEntry),
    ready,
    steps,
    motions: g.motions ?? [],
    left: g.deck.length,
    pileCount,
    heldTop: reserved ? g.pile.at(-1) : null,
    skip: g.skip,
    top: g.pile[pileCount - 1] ?? null,
    draw: turn === i ? g.draw : null,
    hands: g.hands.map((h, k) =>
      h.map((c, j) => {
        if (c === null || result || g.exposed?.[k][j]) return c;
        if (phase === "opening" && i === k && !ready.includes(i) && j >= 2)
          return c;
        if (
          turn === i &&
          phase === "peek" &&
          g.peek.seat === k &&
          g.peek.slot === j
        )
          return c;
        return -1;
      }),
    ),
  };
}
export function play(g, i, a, automated = false) {
  // Keep the acting seat and its clock until the animation has played.
  // Allow for the 1.2 s client polling interval as well as the animation.
  function pause(ms) {
    if (automated) g.botAfter = Date.now() + ms;
  }
  function complete(ms) {
    if (!automated) return end(g);
    g.draw = null;
    g.peek = null;
    g.phase = "resolving";
    pause(ms);
  }
  check(!g.done && a && Number.isInteger(i) && g.hands[i]);
  g.exposed ??= g.hands.map(() => Array(4).fill(false));
  g.motions ??= [];
  g.skip ??= seats(g, () => false);
  // Public animation data never contains a private draw or a hidden hand.
  function motion(move) {
    g.motions.push({ id: (g.motions.at(-1)?.id ?? 0) + 1, actor: i, ...move });
    if (g.motions.length > 5) g.motions.shift();
  }
  g.events ??= [];
  g.known ??= g.hands.map(() => g.hands.map(() => Array(4).fill(null)));
  const { type, seat, slot, slots, own } = a;
  if (g.phase === "opening" || g.phase === "result") {
    check(type === "ready" && !g.ready.includes(i));
    g.ready.push(i);
    g.turn = g.hands.findIndex((_, j) => !g.ready.includes(j));
    if (g.turn === -1) {
      if (g.phase === "result") return deal(g);
      g.phase = "choose";
      g.turn = next(g, 0, g.round - 1);
    }
    return;
  }
  check(g.turn === i);
  if (g.phase === "resolving") {
    check(automated && type === "finish");
    return end(g);
  }
  if (g.phase === "choose") {
    if (type === "call") {
      check(g.caller === null);
      g.caller = i;
      log(g, "喊了卡波");
      return end(g);
    }
    if (type === "top") {
      // Reserve the public face without popping it before a successful exchange.
      g.phase = "top";
      return;
    }
    if (type === "draw") {
      g.draw = g.deck.pop();
      if (!g.deck.length) return settle(g);
      g.phase = "drawn";
      pause(2000);
      return;
    }
  } else if (g.phase === "peek") {
    check(type === "finish");
    return complete(1800);
  } else check(g.phase === "drawn" || g.phase === "top");
  const h = g.hands[i],
    mem = g.memory[i];
  if (type === "replace") {
    check(
      Array.isArray(slots) &&
        slots.length &&
        new Set(slots).size === slots.length &&
        slots.every((j) => valid(j) && h[j] !== null),
    );
    // The strategy can select a discard and its destination in one decision.
    // Stage the public card first, preserving that exact decision privately.
    if (automated && g.phase === "choose") {
      g.plannedSlots = slots;
      g.phase = "top";
      pause(2000);
      return;
    }
    const source = g.phase === "drawn" ? "摸到的牌" : "弃牌堆顶牌";
    const old = slots.map((j) => h[j]);
    const positions = slots.map((j) => j + 1).join("、");
    if (!old.every((c) => points(c) === points(old[0]))) {
      event(g, 5, -1, slots.length);
      g.skip[i] = true;
      for (const j of slots) {
        g.exposed[i][j] = true;
        mem[j] = points(h[j]);
        for (const observer of g.known) observer[i][j] = mem[j];
      }
      if (g.draw !== null) {
        motion({ type: "discard", card: g.draw });
        g.pile.push(g.draw);
      }
      log(g, `用${source}替换自己的第 ${positions} 张牌失败，所选牌亮明，跳过下一回合`);
    } else {
      const take = g.draw ?? g.pile.pop();
      motion({
        type: "replace",
        slots,
        old,
        incoming: g.draw === null ? take : -1,
      });
      for (const j of slots) g.exposed[i][j] = false;
      g.exposed[i][slots[0]] = g.draw === null;
      event(
        g,
        slots.length > 1 ? 4 : g.draw === null ? 3 : 2,
        points(old[0]),
        slots.length,
        i,
        slots[0],
      );
      for (const observer of g.known) {
        for (const j of slots) observer[i][j] = null;
        if (g.draw === null) observer[i][slots[0]] = points(take);
      }
      for (const j of slots) {
        g.pile.push(h[j]);
        h[j] = null;
        mem[j] = null;
      }
      h[slots[0]] = take;
      mem[slots[0]] = points(take);
      log(g, replacement(source, positions));
    }
    return complete(2800);
  }
  check(g.phase === "drawn");
  const n = points(g.draw);
  if (type === "discard") {
    motion({ type: "discard", card: g.draw });
    event(g, 1, n);
    log(g, "弃掉摸到的牌");
    g.pile.push(g.draw);
    return complete(2400);
  }
  check(
    type === "skill" &&
      n >= 7 &&
      n <= 12 &&
      Number.isInteger(seat) &&
      g.hands[seat] &&
      valid(slot) &&
      g.hands[seat][slot] !== null,
  );
  check(n <= 8 ? seat === i : seat !== i);
  if (n >= 11) check(valid(own) && h[own] !== null);
  motion({
    type: n <= 10 ? "peek" : "swap",
    card: g.draw,
    seat,
    slot,
    own: n >= 11 ? own : undefined,
  });
  g.pile.push(g.draw);
  g.draw = null;
  if (n <= 10) {
    if (seat === i) mem[slot] = points(h[slot]);
    event(g, 6, n, 1, seat, slot);
    g.known[i][seat][slot] = points(g.hands[seat][slot]);
    g.peek = { seat, slot };
    g.phase = "peek";
    pause(4200);
    log(g, "查看了座位 " + (seat + 1) + " 的 " + (slot + 1) + " 号牌");
    return;
  }
  // Swap both physical cards and each observer's knowledge of those cards.
  function exchange(rows) {
    [rows[i][own], rows[seat][slot]] = [rows[seat][slot], rows[i][own]];
  }
  exchange(g.hands);
  exchange(g.exposed);
  event(g, 7, n, 1, seat, slot, own);
  g.known[i][i][own] = mem[own];
  g.known[seat][seat][slot] = g.memory[seat][slot];
  for (const observer of g.known) exchange(observer);
  mem[own] = g.known[i][i][own];
  g.memory[seat][slot] = g.known[seat][seat][slot];
  log(g, `用自己的 ${own + 1} 号牌交换座位 ${seat + 1} 的 ${slot + 1} 号牌`);
  complete(4000);
}
// The extra memory contains only values this seat previously observed.
export function bot(v, i, memory = [], known = [], plannedSlots = null) {
  if (["opening", "result"].includes(v.phase)) return { type: "ready" };
  if (v.phase === "peek" || v.phase === "resolving") return { type: "finish" };
  const slots = [0, 1, 2, 3].filter((j) => v.hands[i][j] !== null);
  const estimate = (j) => memory[j] ?? 6.5;
  slots.sort((a, b) => estimate(b) - estimate(a));
  const high = slots[0];
  if (v.phase === "top") return { type: "replace", slots: plannedSlots ?? [high] };
  const equal = slots.filter(
    (j) => j === high || (memory[high] != null && memory[j] === memory[high]),
  );
  const replace = { type: "replace", slots: equal };
  if (v.phase === "choose") {
    if (
      v.caller === null &&
      (slots.reduce((s, j) => s + estimate(j), 0) <= 10 ||
        v.steps >= v.hands.length * 6)
    )
      return { type: "call" };
    return points(v.top) < estimate(high) - 2 ? replace : { type: "draw" };
  }
  const n = points(v.draw);
  if (n < estimate(high)) return replace;
  if (n === 7 || n === 8) {
    const slot = slots.find((j) => memory[j] == null);
    if (slot !== undefined) return { type: "skill", seat: i, slot };
  }
  if (n >= 9 && n <= 12) {
    let best = null,
      limit = estimate(high);
    for (const [seat, hand] of v.hands.entries()) {
      if (seat === i) continue;
      for (const [slot, c] of hand.entries()) {
        if (c === null) continue;
        const seen = c === -1 ? known[seat]?.[slot] : points(c);
        if (n <= 10) {
          if (seen == null) return { type: "skill", seat, slot };
        } else if ((seen ?? 6.5) < limit) {
          best = { type: "skill", seat, slot, own: high };
          limit = seen ?? 6.5;
        }
      }
    }
    if (best) return best;
  }
  return { type: "discard" };
}

export function timeout(g, i) {
  const phase = g.phase;
  if (phase === "opening" || phase === "result") {
    while (g.phase === phase && !g.done) play(g, g.turn, { type: "ready" });
    return;
  }
  if (phase === "resolving") return end(g);
  if (g.phase === "top") {
    return play(g, i, { type: "replace", slots: [g.hands[i].findIndex(c => c !== null)] });
  }
  if (g.phase === "choose") play(g, i, { type: "draw" });
  if (g.phase === "drawn") play(g, i, { type: "discard" });
  else if (g.phase === "peek") play(g, i, { type: "finish" });
}
