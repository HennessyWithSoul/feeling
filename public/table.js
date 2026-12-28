// Keep the original seat IDs for game actions. Rotate just the camera in 3D.
export function table(capacity, seats, renderSeat, center, kind, viewer = 0) {
  const sides = [[], [], [], []];
  const edge = (n) => Math.floor((4 * n) / capacity);
  const fixed = kind === "cabo-table";
  if (fixed) {
    // Preserve clockwise order and real seat IDs. Empty chairs never skew the camera.
    const layout = {
      2: [1,0,1,0], 3: [1,1,0,1], 4: [1,1,1,1],
      5: [2,1,1,1], 6: [2,1,2,1], 7: [1,2,2,2], 8: [2,2,2,2],
    }[seats.length];
    const ordered = [...seats].sort((a,b) =>
      (a-viewer+capacity)%capacity - (b-viewer+capacity)%capacity);
    if (layout[0] === 2) ordered.unshift(ordered.pop());
    layout.forEach((size,k) => sides[k].push(...ordered.splice(0,size)));
  } else {
    for (let n=0; n<capacity; n++) sides[edge(n)].push(n);
  }
  sides[0].reverse();
  sides[1].reverse();
  return `<section class="game-table ${kind}">
  <div class="lake-stage" aria-hidden="true"><div class="table-top"><div class="star-cloth"></div></div></div>
  ${sides
    .map((side, k) => {
      const position = fixed ? k : (k + 4 - edge(viewer)) % 4;
      const upright = kind !== "seats" && position % 2 === 1;
      return `<section class="rail edge${k}${upright ? " side-rack" : ""}" data-side="${position}">${side.map((n) => `<section class="place" data-place="${n + 1}">${renderSeat(seats.indexOf(n), n)}</section>`).join("")}</section>`;
    })
    .join("")}
  <section class="felt">${center}</section></section>`;
}
