import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { artworkFor, face, tile } from "../public/games/cabo/cards.js";

test("0–13 插画按点数映射，暗牌和空位不显示牌面", () => {
  const faces = new Set();
  for (let c = 0; c < 54; c++) {
    const n = c >= 52 ? 0 : Math.floor(c / 4) + 1;
    assert.equal(face(c), String(n));
    const art = artworkFor(c);
    assert.ok(art.includes(`/deck/${n}.svg`));
    assert.equal(art, artworkFor(n === 0 ? 52 : 4 * (n - 1)));
    faces.add(art);
  }
  assert.equal(faces.size, 14);
  assert.ok(!faces.has(artworkFor(-1)));
  assert.equal(artworkFor(null), "");
  assert.match(tile(-1), /暗牌/);
  assert.match(tile(24), /看自己/);
  assert.match(tile(36), /看对手/);
  assert.match(tile(44), /任意交换/);
});
test("英文技能牌与点数对应", () => {
  for (let n = 0; n <= 13; n++) {
    const svg = readFileSync(
      new URL(`../public/games/cabo/deck/${n}.svg`, import.meta.url),
      "utf8",
    );
    const effect =
      n === 7 || n === 8
        ? "PEEK"
        : n === 9 || n === 10
          ? "SPY"
          : n === 11 || n === 12
            ? "SWAP"
            : null;
    assert.equal(svg.match(/>(PEEK|SPY|SWAP)</)?.[1] ?? null, effect);
    assert.ok(svg.includes(`>${n}</text>`));
    if (effect) assert.ok(tile((n - 1) * 4).includes(effect));
  }
});
