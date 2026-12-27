// Keep the original seat IDs for game actions. Rotate just the camera in 3D.
export function table(capacity, seats, renderSeat, center, kind, viewer = 0) {
  const sides = [[], [], [], []];
  const edge = (n) => Math.floor((4 * n) / capacity);
  // In Cabo the viewer occupies the second clockwise slot (bottom left).
  // Rotate every slot together, including vacancies, keeping physical IDs intact.
  const fixed = kind === "cabo-table";
  const offset = fixed ? viewer - 1 : 0;
  for (let n = 0; n < capacity; n++)
    sides[edge(n)].push((n + offset + capacity) % capacity);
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
