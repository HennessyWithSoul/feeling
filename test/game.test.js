import { test } from "node:test";
import assert from "node:assert/strict";
import * as game from "../games/guandan.js";
test("配牌和炸弹", () => {
  assert.equal(game.classify([1, 4, 5, 6]).name, "4张炸弹");
  assert.equal(game.classify([4, 8, 12, 16, 20]).name, "同花顺");
  assert.equal(game.classify([52, 53, 106, 107]).name, "天王炸");
  assert.equal(game.classify([1, 52]), undefined);
  assert.equal(game.classify([48, 0, 4, 8, 12]).name, "同花顺");
});
test("AI 完成 50 局且各座位看不到其他手牌", () => {
  for (let k = 0; k < 50; k++) {
    const g = game.start();
    assert.equal(new Set(g.hands.flat()).size, 108);
    for (let n = 0; !g.done; n++) {
      assert.ok(n < 450);
      const i = g.turn,
        v = game.view(g, i);
      assert.ok(!v.hands && v.hand.length > 0);
      game.play(g, i, game.bot(v, i));
    }
    assert.ok([1, 2, 3].includes(g.level));
  }
});

test("提示只给当前玩家，推荐牌都能合法打出", () => {
  const g = game.start();
  g.turn = 0;
  g.hands[0] = [4,5,8,9,12,13];
  assert.equal(game.view(g,1).hints,undefined);
  assert.equal(game.view(g,0).hints[0].name,"三连对");
  g.last = {...game.classify([6,7]),seat:3};
  const hints = game.view(g,0).hints;
  assert.equal(hints.length,2);
  for (const {cards} of hints) game.play(structuredClone(g),0,{cards});
  g.last = {...game.classify([52,53,106,107]),seat:3};
  assert.deepEqual(game.view(g,0).hints,[]);
});

test("级牌、逢人配和顺子随本局级别判定", () => {
  const grade = 3; // 打 5
  const ace = game.classify([48], null, grade);
  const five = game.classify([13], ace, grade);
  assert.ok(five);
  assert.ok(game.classify([52], five, grade));
  assert.equal(game.classify([1], ace, grade), undefined);
  assert.equal(game.classify([13, 52], null, grade), undefined);
  assert.equal(game.classify([13, 4, 5, 6], null, grade).name,"4张炸弹");
  assert.equal(game.classify([1, 4, 5, 6], null, grade), undefined);
  assert.equal(game.classify([0,4,8,12,16], null, grade).name, "同花顺");
});

test("单贡、双贡、抗贡与首出", () => {
  const single = [[0,4], [8], [16], [13,48,52]];
  const opening = game.tribute(single,{order:[0,1,2],grade:3});
  assert.equal(opening.turn,3);
  assert.deepEqual(single,[[52,4],[8],[16],[13,48,0]]);
  const double = [[4],[48],[0],[53]];
  assert.equal(game.tribute(double,{order:[0,2],grade:1}).turn,3);
  assert.deepEqual(double,[[53],[0],[48],[4]]);
  const resist = [[4],[53],[0],[107]];
  assert.deepEqual(game.tribute(resist,{order:[2,0],grade:1}),{turn:2,resisted:true});
  assert.deepEqual(resist,[[4],[53],[0],[107]]);
});

test("首局翻牌，后续 30 局交替晋级，牌数守恒", () => {
  let series;
  for (let round=1;round<=30;round++) {
    const g=game.start(4,series);
    assert.equal(g.round,round);
    assert.ok(g.hands.every(h=>h.length===27));
    assert.equal(new Set(g.hands.flat()).size,108);
    if (!series) assert.ok(g.hands[g.turn].includes(g.opening.flipped));
    else assert.equal(g.grade,series.grade);
    for (let n=0;!g.done;n++) {
      assert.ok(n<450);
      game.play(g,g.turn,game.bot(game.view(g,g.turn),g.turn));
    }
    const team=g.order[0]%2;
    series=g.nextRound;
    assert.equal(series.grades[1-team],g.grades[1-team]);
    assert.equal(series.grade,Math.min(12,g.grades[team]+g.level));
    assert.equal(series.grades[team],series.grade);
  }
});
