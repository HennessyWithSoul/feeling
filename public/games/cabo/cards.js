export const value = (c) => (c >= 52 ? 0 : Math.floor(c / 4) + 1);
export const face = (c) =>
  c === null ? "" : c === -1 ? "暗牌" : String(value(c));

export function artworkFor(c, reverse = "back") {
  if (c === null) return "";
  const rank = c === -1 ? reverse : value(c);
  return `<img class="card-art" src="/games/cabo/deck/${rank}.svg" alt="" draggable="false">`;
}

export function tile(c, attrs = "disabled", reverse = "back") {
  const rank = face(c);
  const effect = {
    7: "PEEK · 看自己",
    8: "PEEK · 看自己",
    9: "SPY · 看对手",
    10: "SPY · 看对手",
    11: "SWAP · 任意交换",
    12: "SWAP · 任意交换",
  }[rank];
  const caption = effect ? rank + " · " + effect : rank;
  return `<button class="tile ${c === null ? "gap" : c === -1 ? "back" : "front"}" title="${caption}" ${attrs}>${artworkFor(c, reverse)}<span class="card-caption">${rank}</span></button>`;
}
