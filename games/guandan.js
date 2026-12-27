import { randomInt } from "node:crypto";
const rank = (c) =>
  c % 54 < 52 ? Math.floor((c % 54) / 4) : 13 + (c % 54) - 52;
const suit = (c) => c % 4; // use deck-local index below
const color = (c) => suit(c % 54);
const wild = (c, grade) => c % 54 === grade * 4 + 1;
const power = (r, grade = 0) => (r === grade ? 13 : r >= 13 ? r + 1 : r);
function runs(n) {
  const list = [];
  for (let i = -1; i <= 13 - n; i++)
    list.push(Array.from({ length: n }, (_, j) => (i + j + 13) % 13));
  return list;
}
const templates = [];
function add(name, ranks, value, bomb = 0, flush = -1) {
  templates.push({ name, ranks, value, bomb, flush });
}
for (let r = 0; r < 15; r++) {
  for (let i = 1; i <= (r < 13 ? 10 : 2); i++)
    add(
      ["", "单张", "对子", "三张"][i] || i + "张炸弹",
      Array(i).fill(r),
      power(r),
      i >= 4 ? i * 2 : 0,
    );
  if (r < 13)
    for (let j = 0; j < 15; j++)
      if (j !== r) add("三带二", [r, r, r, j, j], power(r));
}
for (const [n, k, name] of [
  [5, 1, "顺子"],
  [3, 2, "三连对"],
  [2, 3, "钢板"],
]) {
  for (const seq of runs(n)) {
    const a = seq.flatMap((r) => Array(k).fill(r));
    add(name, a, seq.at(-1));
    if (n === 5)
      for (let s = 0; s < 4; s++) add("同花顺", a, seq.at(-1), 11, s);
  }
}
add("天王炸", [13, 13, 14, 14], 20, 100);
function beats(t, last) {
  return (
    !last ||
    t.bomb > last.bomb ||
    (t.name === last.name && t.value > last.value)
  );
}
function moves(cards, last, exact = false, grade = 0) {
  const buckets = Array.from({ length: 15 }, () => []),
    w = [];
  for (const c of cards) wild(c, grade) ? w.push(c) : buckets[rank(c)].push(c);
  const out = [];
  for (const base of templates) {
    const t = grade && (base.name === "三带二" || base.ranks[0] === base.ranks.at(-1))
      ? { ...base, value: power(base.ranks[0],grade) } : base;
    if (
      (exact && t.ranks.length !== cards.length) ||
      !beats(t, last) ||
      t.ranks.length > cards.length
    )
      continue;
    const used = [],
      count = {};
    let wi = 0;
    for (const r of t.ranks) {
      const group =
        t.flush < 0
          ? buckets[r]
          : buckets[r].filter((c) => color(c) === t.flush);
      const c = group[count[r] || 0];
      count[r] = (count[r] || 0) + 1;
      if (c !== undefined) used.push(c);
      else if (r < 13 && wi < w.length && (t.ranks.length > 1 || r === grade))
        used.push(w[wi++]);
      else break;
    }
    if (used.length === t.ranks.length) {
      if (
        t.name === "顺子" &&
        !wi &&
        used.every((c) => color(c) === color(used[0]))
      )
        continue;
      out.push({ cards: used, name: t.name, value: t.value, bomb: t.bomb });
    }
  }
  return out;
}
export function classify(cards, last, grade = 0) {
  return moves(cards, last, true, grade).sort(
    (a, b) => b.bomb - a.bomb || b.value - a.value,
  )[0];
}
// Grades use the same 0..12 indices as ordinary ranks, from 2 to A.
export function tribute(hands, series) {
  const { order, grade } = series;
  const head = order[0];
  const donors = [0,1,2,3].filter(i => !order.includes(i));
  const bigJokers = donors.flatMap(i => hands[i]).filter(c => rank(c) === 14);
  if (bigJokers.length === 2) return { turn:head, resisted:true };
  const points = c => power(rank(c),grade);
  const offers = donors.map(from => ({
    from, card: hands[from].filter(c => !wild(c,grade)).reduce((a,b) => points(a)>=points(b) ? a : b),
  })).sort((a,b) => points(b.card)-points(a.card) ||
    (a.from-head+4)%4 - (b.from-head+4)%4);
  const exchanges = offers.map(({from,card},index) => {
    const to = order[index];
    const back = hands[to].reduce((a,b) => points(a)<=points(b) ? a : b);
    hands[from][hands[from].indexOf(card)] = back;
    hands[to][hands[to].indexOf(back)] = card;
    return {from,to,card,back};
  });
  return {turn:offers[0].from, exchanges};
}

export function start(n, series) {
  const {round=1, grades=[0,0], grade=0} = series || {};
  const deck = Array.from({ length: 108 }, (_, i) => i);
  for (let i = 107; i; i--) {
    const j = randomInt(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const first = randomInt(4);
  const hands = Array.from({ length: 4 }, () => []);
  deck.forEach((card, index) => hands[(first + index) % 4].push(card));
  const flip = randomInt(deck.length);
  const opening = series ? tribute(hands,series) : {turn:(first+flip)%4, flipped:deck[flip]};
  for (const hand of hands) hand.sort((a,b) => power(rank(a),grade) - power(rank(b),grade) || color(a) - color(b));
  return {
    hands, grade, grades, round, opening, turn:opening.turn,
    order: [],
    last: null,
    passed: [],
    log: [],
  };
}
export function view(g, i) {
  const { hands, ...s } = g;
  const result = { ...s, hand: hands[i], counts: hands.map((h) => h.length) };
  if (!g.done && g.turn === i) {
    const choices = moves(hands[i], g.last, false, g.grade);
    const score = m => m.cards.length === hands[i].length ? -1000 :
      m.bomb * 100 + m.value - m.cards.length * 5 + 16 * m.cards.filter(c => wild(c,g.grade ?? 0)).length;
    const seen = new Set();
    result.hints = [];
    for (const { cards, name } of choices.sort((a,b) => score(a)-score(b))) {
      const key = [...cards].sort((a,b) => a-b).join(",");
      if (seen.has(key)) continue;
      seen.add(key);
      result.hints.push({ cards, name });
    }
  }
  return result;
}
export function bot(v, i) {
  if (v.last?.seat === (i + 2) % 4 && v.last.cards.length >= 2)
    return { cards: [] };
  const score = (m) =>
    m.cards.length === v.hand.length
      ? -999
      : m.bomb * 20 - m.cards.length * 5 + m.value;
  const best = moves(v.hand, v.last, false, v.grade).sort((a, b) => score(a) - score(b))[0];
  return { cards: best?.cards || [] };
}
export function play(g, i, { cards }) {
  const h = g.hands[i];
  if (
    g.done ||
    i !== g.turn ||
    !Array.isArray(cards) ||
    new Set(cards).size !== cards.length ||
    !cards.every((c) => h.includes(c))
  )
    throw Error("请检查出牌和回合");
  if (cards.length) {
    const move = classify(cards, g.last, g.grade);
    if (!move) throw Error("牌型不合法或未能压过上家");
    g.last = { ...move, seat: i };
    g.hands[i] = h.filter((c) => !cards.includes(c));
    g.passed = [];
    if (!g.hands[i].length) g.order.push(i);
  } else {
    if (!g.last) throw Error("领出时不能过牌");
    g.passed.push(i);
  }
  const faces = cards.map((c) => {
    const n = c % 54;
    if (n >= 52) return n === 53 ? "大王" : "小王";
    return (
      "♠♥♣♦"[color(c)] +
      ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"][
        rank(c)
      ]
    );
  });
  g.log.unshift({
    seat: i,
    cards,
    text: cards.length ? g.last.name + " " + faces.join(" ") : "过牌",
  });
  if (
    g.order.length === 3 ||
    (g.order.length === 2 && g.order[0] % 2 === g.order[1] % 2)
  ) {
    g.done = true;
    g.winners = [g.order[0], (g.order[0] + 2) % 4];
    g.level = g.order[1] === g.winners[1] ? 3 : g.order[2] === g.winners[1] ? 2 : 1;
    const team = g.order[0] % 2;
    const grades = [...(g.grades || [0,0])];
    grades[team] = Math.min(12, grades[team] + g.level);
    g.nextRound = {round:(g.round || 1)+1, grades, grade:grades[team], order:[...g.order]};
    return;
  }
  const leader = g.last.seat;
  if (
    g.hands.every((h, j) => j === leader || !h.length || g.passed.includes(j))
  ) {
    g.turn = g.hands[leader].length ? leader : (leader + 2) % 4;
    while (!g.hands[g.turn].length) g.turn = (g.turn + 1) % 4;
    g.last = null;
    g.passed = [];
  } else
    do {
      g.turn = (g.turn + 1) % 4;
    } while (!g.hands[g.turn].length);
}

export function timeout(g, i) {
  play(g, i, g.last ? { cards: [] } : bot(view(g, i), i));
}
