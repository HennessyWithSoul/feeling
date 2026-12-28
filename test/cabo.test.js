import { test } from "node:test";
import assert from "node:assert/strict";
import { start, buildDeck, bot, play, view, settle, timeout } from "../games/cabo.js";
function open(n = 2) {
  const g = start(n);
  for (let i = 0; i < n; i++) play(g, i, { type: "ready" });
  return g;
}
test("牌量、K 和王数量按在座人数调整，完整比赛可结束", () => {
  for (let n = 2; n <= 8; n++) {
    const d = buildDeck(n),
      times = n <= 4 ? 2 : n <= 6 ? 3 : 4;
    assert.equal(d.length, 26 * times);
    assert.equal(d.filter((c) => c >= 48 && c < 52).length, times);
    assert.equal(d.filter((c) => c >= 52).length, times);
    const g = start(n);
    for (let k = 0; !g.done; k++) {
      assert.ok(k < 10000);
      const i = g.turn;
      const v = view(g, i);
      assert.equal(v.memory, undefined);
      assert.equal(v.deck, undefined);
      play(g, i, bot(v, i, g.memory[i]));
    }
    assert.ok(Math.max(...g.scores) > 100);
  }
});
test("初始右侧两张和摸牌只对本人可见，确认后隐藏", () => {
  const g = start(2);
  assert.deepEqual(view(g, 0).hands[0], [-1, -1, g.hands[0][2], g.hands[0][3]]);
  play(g, 0, { type: "ready" });
  assert.ok(
    view(g, 0)
      .hands.flat()
      .every((c) => c === -1),
  );
  play(g, 1, { type: "ready" });
  play(g, 0, { type: "draw" });
  assert.equal(view(g, 1).draw, null);
  assert.equal(view(g, 0).draw, g.draw);
});
test("7–10 查看、JQ 任意交换，技能不泄露", () => {
  for (let n = 7; n <= 12; n++) {
    const g = open(),
      seat = n <= 8 ? 0 : 1;
    const mine = g.hands[0][0],
      other = g.hands[1][2];
    g.deck.push((n - 1) * 4);
    play(g, 0, { type: "draw" });
    assert.throws(() =>
      play(g, 0, { type: "skill", seat: 1 - seat, slot: 2, own: 0 }),
    );
    play(g, 0, { type: "skill", seat, slot: 2, own: 0 });
    if (n <= 10) {
      assert.equal(view(g, 0).hands[seat][2], g.hands[seat][2]);
      assert.equal(view(g, 1).hands[seat][2], -1);
      play(g, 0, { type: "finish" });
    } else assert.deepEqual([g.hands[0][0], g.hands[1][2]], [other, mine]);
    assert.equal(g.turn, 1);
  }
});
test("多张换明牌保留首选位置，暗牌失败归位并丢失回合", () => {
  const g = open();
  g.hands[0] = [12, 13, 14, 5];
  g.pile = [0];
  play(g, 0, { type: "replace", slots: [2, 0, 1] });
  assert.deepEqual(g.hands[0], [null, null, 0, 5]);
  g.hands[1] = [0, 4, 8, 12];
  play(g, 1, { type: "draw" });
  const drawn = g.draw;
  play(g, 1, { type: "replace", slots: [1, 3] });
  assert.deepEqual(g.hands[1], [0, 4, 8, 12]);
  assert.equal(g.pile.at(-1), drawn);
  assert.equal(g.turn, 0);
});
test("喊者并列最低得零，最后一轮不能重复喊，摸空立刻结束", () => {
  const g = open(3);
  g.hands = [[0], [1], [4]];
  play(g, 0, { type: "call" });
  assert.throws(() => play(g, 2, { type: "call" }));
  for (const i of [2, 1]) {
    play(g, i, { type: "draw" });
    play(g, i, { type: "discard" });
  }
  assert.deepEqual(g.result.delta, [0, 1, 2]);
  const h = open();
  h.deck = [3];
  play(h, 0, { type: "draw" });
  assert.equal(h.phase, "result");
});
test("王炸优先、喊错罚分、恰好 100 每人只减一次、超过才结束", () => {
  const g = open();
  g.hands = [[44, 45, 48, 49], [4]];
  g.caller = 1;
  settle(g);
  assert.deepEqual(g.scores, [0, 52]);
  g.hands = [[0], [4]];
  g.scores = [0, 88];
  settle(g);
  assert.deepEqual(g.scores, [1, 50]);
  g.scores[1] = 88;
  settle(g);
  assert.equal(g.scores[1], 100);
  assert.equal(g.done, false);
  settle(g);
  assert.equal(g.done, true);
  assert.deepEqual(g.result.winners, [0]);
});

test("换来的明牌保持正面，J 跨位换时移动，暗摸换入不泄露", () => {
  const g = open();
  const top = g.pile.at(-1);
  play(g, 0, { type: "replace", slots: [1] });
  for (let i = 0; i < 2; i++) assert.equal(view(g, i).hands[0][1], top);
  g.deck.push(40);
  play(g, 1, { type: "draw" });
  play(g, 1, { type: "skill", seat: 0, slot: 1, own: 3 });
  assert.equal(view(g, 0).hands[1][3], top);
  assert.equal(view(g, 1).hands[0][1], -1);
  play(g, 0, { type: "draw" });
  play(g, 0, { type: "discard" });
  play(g, 1, { type: "draw" });
  play(g, 1, { type: "replace", slots: [3] });
  assert.equal(view(g, 0).hands[1][3], -1);
  assert.equal(view(g, 0).motions.at(-1).incoming, -1);
});

test("J、Q 支持所有位置组合，空位不可交换，记忆随牌移动", () => {
  for (const card of [40, 44])
    for (let own = 0; own < 4; own++)
      for (let slot = 0; slot < 4; slot++) {
        const g = open(3);
        g.deck.push(card);
        play(g, 0, { type: "draw" });
        const action = { type: "skill", seat: 2, slot, own };
        for (const invalid of [undefined, -1, 4, 1.5, null])
          assert.throws(() => play(g, 0, { ...action, own: invalid }));
        const a = g.hands[0][own],
          b = g.hands[2][slot];
        g.hands[0][own] = null;
        assert.throws(() => play(g, 0, action));
        g.hands[0][own] = a;
        g.hands[2][slot] = null;
        assert.throws(() => play(g, 0, action));
        g.hands[2][slot] = b;
        g.known[0][2][slot] = 3;
        g.known[2][0][own] = 8;
        g.known[1][0][own] = 8;
        play(g, 0, action);
        assert.equal(g.hands[0][own], b);
        assert.equal(g.hands[2][slot], a);
        assert.equal(g.memory[0][own], 3);
        assert.equal(g.memory[2][slot], 8);
        assert.equal(g.known[1][2][slot], 8);
        assert.equal(g.known[1][0][own], null);
        assert.deepEqual(g.events.at(-1).slice(-3), [2, slot, own]);
        assert.equal(view(g, 1).motions.at(-1).own, own);
        assert.equal(view(g, 1).hands[0][own], -1);
      }
});
test("规则 AI 可以从不同位置换入已知低分牌", () => {
  const g = open();
  g.deck.push(44);
  play(g, 0, { type: "draw" });
  g.memory[0] = [null, null, 3, 10];
  g.known[0][1][1] = 0;
  g.hands[1][3] = null;
  assert.deepEqual(bot(view(g, 0), 0, g.memory[0], g.known[0]), {
    type: "skill",
    own: 3,
    seat: 1,
    slot: 1,
  });
});

test("记录只写换牌位置和来源，不记录牌面点数", () => {
  const g = open();
  const latest = () => view(g, 1).log[0].text;
  g.hands[0] = [44, 0, 45, 4];
  play(g, 0, { type: "replace", slots: [2, 0] });
  assert.equal(latest(), "用弃牌堆顶牌替换自己的第 3、1 张牌，新牌放在第 3 个位置");
  g.hands[1] = [44, 40, 4, 8];
  play(g, 1, { type: "draw" });
  play(g, 1, { type: "replace", slots: [0, 1] });
  assert.equal(latest(), "用摸到的牌替换自己的第 1、2 张牌失败，所选牌亮明，跳过下一回合");
  play(g, 0, { type: "draw" });
  play(g, 0, { type: "discard" });
  assert.equal(latest(), "因换牌失败，跳过本回合");
  assert.equal(view(g, 0).log[1].text, "弃掉摸到的牌");
  play(g, 0, { type: "draw" });
  play(g, 0, { type: "replace", slots: [1] });
  assert.equal(latest(), "用摸到的牌替换自己的第 2 张牌");
  g.log = ["摸牌换掉了 12（3 号位）", "换牌失败（11、12）", "弃掉 13"].map(text => ({text}));
  assert.deepEqual(view(g, 0).log.map(item => item.text),
    ["用摸到的牌替换自己的第 3 张牌", "换牌失败，结束回合", "弃掉摸到的牌"]);
});

test("换牌失败会公开全部所选牌，保留明牌堆顶，跳过且只跳过一次", () => {
  const g = open();
  g.hands[0] = [0, 4, 8, 12];
  const pile = [...g.pile];
  play(g, 0, { type: "replace", slots: [0, 1, 3] });
  assert.deepEqual(g.pile, pile);
  for (const i of [0, 1]) {
    assert.deepEqual(view(g, i).hands[0], [0, 4, -1, 12]);
    assert.equal(view(g, i).skip[0], true);
  }
  for (const next of [1, 0]) {
    play(g, 1, { type: "draw" });
    play(g, 1, { type: "discard" });
    assert.equal(g.turn, next);
    assert.equal(g.skip[0], false);
  }
  assert.equal(view(g, 0).pileCount, pile.length + 2);
});

test("最后一轮跳过受罚玩家，下一局重置亮牌和跳过标记", () => {
  const g = open(3);
  g.hands[0] = [0, 4, 8, 12];
  play(g, 0, { type: "draw" });
  const drawn = g.draw;
  play(g, 0, { type: "replace", slots: [0, 1] });
  assert.equal(view(g, 2).top, drawn);
  assert.deepEqual(view(g, 2).hands[0], [0, 4, -1, -1]);
  play(g, 2, { type: "call" });
  g.hands[1] = [4, 8, 12, 16];
  play(g, 1, { type: "replace", slots: [1, 2] });
  assert.equal(g.phase, "result");
  assert.equal(g.skip[0], false);
  for (let i = 0; i < 3; i++) play(g, i, { type: "ready" });
  assert.equal(g.round, 2);
  assert.ok(g.skip.every(x => !x));
  assert.ok(g.exposed.flat().every(x => !x));
});

test("拿明牌后锁定来源，禁止弃掉或发动技能，超时替换首个非空位置", () => {
  const g = open();
  g.pile = [36];
  g.hands[0] = [null, 12, 16, 24];
  play(g, 0, {type: "top"});
  assert.equal(view(g, 1).phase, "top");
  assert.equal(view(g, 1).top, null);
  assert.equal(view(g, 1).heldTop, 36);
  assert.equal(view(g, 1).pileCount, 0);
  assert.equal(g.steps, 0);
  for (const type of ["draw", "top", "discard", "skill", "call"])
    assert.throws(() => play(g, 0, {type, seat: 1, slot: 1}));
  timeout(g, 0);
  assert.equal(view(g, 1).hands[0][1], 36);
  assert.equal(view(g, 1).top, 12);
  assert.equal(g.turn, 1);
});

test("PEEK 与 SPY 的目标位置公开，暗牌点数仅发动者能看见", () => {
  for (const [skill, seat] of [[24, 0], [32, 1]]) {
    const g = open(3);
    g.deck.push(skill);
    play(g, 0, {type: "draw"});
    play(g, 0, {type: "skill", seat, slot: 2});
    assert.equal(view(g, 0).hands[seat][2], g.hands[seat][2]);
    for (const observer of [1, 2]) {
      const v = view(g, observer);
      assert.equal(v.hands[seat][2], -1);
      assert.equal(v.motions.at(-1).slot, 2);
      assert.equal(v.motions.at(-1).card, skill);
    }
    play(g, 0, {type: "finish"});
    assert.equal(view(g, 0).hands[seat][2], -1);
  }
});

test("AI 拿明牌先展示，保留原定换牌位置，动画结束再交接", () => {
  const g = open();
  g.hands[0] = [4, 12, 0, 13];
  const top = g.pile.at(-1);
  play(g, 0, { type: "replace", slots: [3, 1] }, true);
  assert.equal(g.phase, "top");
  assert.equal(view(g, 1).plannedSlots, undefined);
  assert.equal(view(g, 1).heldTop, top);
  assert.equal(view(g, 1).top, null);
  const move = bot(view(g, 0), 0, g.memory[0], g.known[0], g.plannedSlots);
  play(g, 0, move, true);
  assert.equal(g.phase, "resolving");
  assert.equal(g.turn, 0);
  assert.deepEqual(g.hands[0], [4, null, 0, top]);
  play(g, 0, bot(view(g, 0), 0), true);
  assert.equal(g.turn, 1);
  assert.equal(g.plannedSlots, null);
  assert.equal(g.botAfter, 0);
});

test("拿明牌立即露出下一张，换牌失败归还原堆顶，成功后只取走一次", () => {
  for (const fail of [true, false]) {
    const g = open(3);
    g.pile = [24, 0, 36];
    g.hands[0] = [4, 8, 12, 16];
    play(g, 0, { type: "top" });
    for (const seat of [0, 1, 2]) {
      const v = view(JSON.parse(JSON.stringify(g)), seat);
      assert.equal(v.heldTop, 36);
      assert.equal(v.top, 0);
      assert.equal(v.pileCount, 2);
    }
    play(g, 0, { type: "replace", slots: fail ? [0, 1] : [0] });
    assert.deepEqual(g.pile, [24, 0, fail ? 36 : 4]);
    assert.equal(view(g, 1).heldTop, null);
    assert.equal(view(g, 1).pileCount, 3);
  }
});

test("卡波按逆时针行动，超时和下一局首家也按逆时针轮转", () => {
  for (let n = 2; n <= 8; n++) {
    const g = open(n);
    for (let seat = n - 1; seat >= 0; seat--) {
      timeout(g, g.turn);
      assert.equal(g.turn, seat);
    }
    play(g, 0, { type: "call" });
    for (let seat = n - 1; seat > 0; seat--) {
      assert.equal(g.turn, seat);
      timeout(g, seat);
    }
    assert.equal(g.phase, "result");
    timeout(g, 0);
    timeout(g, 0);
    assert.equal(g.turn, n - 1);
  }
});

test("卡波多人并列与全场平局按整场累计牌分判定", () => {
  const g = open(8);
  g.scores = [27,27,44,62,61,87,99,99];
  g.hands = [[0],[1],[2],[3],[4],[5],[24],[25]];
  settle(g);
  assert.equal(g.done,true);
  assert.deepEqual(g.result.ranks,[1,1,3,4,4,6,7,7]);
  assert.deepEqual(g.result.winners,[0,1]);
  const h = open(3);
  h.scores = [99,98,97];
  h.hands = [[4],[8],[12]];
  settle(h);
  assert.equal(h.result.draw,true);
  assert.deepEqual(h.result.winners,[]);
});
