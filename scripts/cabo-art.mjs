// Build the game sprites with "node scripts/cabo-art.mjs". All coordinates
// are in card units. Each file has its own gradients and symbols.
import { mkdirSync, writeFileSync } from "node:fs";
const out = new URL("../public/games/cabo/deck/", import.meta.url);
mkdirSync(out, { recursive: true });
const path = (fill, d) => `<path fill="#${fill}" d="${d}"/>`;
const circle = (x, y, r, fill) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="#${fill}"/>`;
const group = (transform, svg) => `<g transform="${transform}">${svg}</g>`;
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
const star = (x, y, s) =>
  group(
    `translate(${x} ${y}) scale(${s})`,
    path("fffde2", "M0 -9 1.6 -1.5 7 0 1.6 1.5 0 9 -1.6 1.5 -7 0 -1.6 -1.5Z"),
  );
const sky = repeat(24, (i) =>
  star(
    (i * 79 + 21) % 180,
    (i * i * 13 + i * 5 + 39) % 173,
    i % 5 === 0 ? 0.58 : 0.23,
  ),
);
const moon = (x, y, r) =>
  circle(x, y, r, "fffae8") +
  circle(x - r * 0.45, y + r * 0.2, r * 0.24, "ebe9e5") +
  circle(x + r * 0.37, y - r * 0.4, r * 0.15, "ebe9e5") +
  circle(x + r * 0.28, y + r * 0.5, r * 0.08, "e4e3eb");
const cat = (x, y, s, angle = 0, coat = "fffefa") =>
  group(
    `translate(${x} ${y}) scale(${s}) rotate(${angle})`,
    path(coat, "M-24 -7 -22 -32 -7 -17 9 -17 23 -32 24 1Q23 23 0 23T-24 -7") +
      path(
        "d2e1ec",
        "M-21 -26 -13 -17 -21 -14M20 -26 13 -17 21 -14M-21 11Q-4 25 20 11Q13 23 0 23T-21 11",
      ) +
      path("263356", "M-11 -6h3V5h-3zM8 -6h3V5H8z") +
      path("f65455", "M-7 8H7Q0 20 -7 8"),
  );
const landscape =
  path("788899", "M-10 153 42 42 72 80 110 10 193 146Z") +
  path(
    "aabad0",
    "M-10 153 42 42 51 153M49 134 110 10 101 133M105 128 152 64 190 125Z",
  ) +
  path(
    "fffaf0",
    "M24 80 42 42 65 71 46 66 39 77 35 66M84 60 110 10 138 56 116 43 107 62 98 46M137 85 152 64 170 91 154 82 151 89 145 80",
  );
const pine = (x, y, s) =>
  group(
    `translate(${x} ${y}) scale(${s})`,
    path("0a6558", "M-10 0 0 -48 11 0Z") + path("349e64", "M-10 0 0 -48 0 0Z"),
  );
const tower = (x, y, s) =>
  group(
    `translate(${x} ${y}) scale(${s})`,
    path("fff3ca", "M-11 0V-42H11V0Z") +
      path("bfd3df", "M3 0V-42H11V0Z") +
      path("e23f54", "M-15 -41 0 -75 15 -41Z") +
      path("5c6080", "M-6 -33H-2V-25H-6ZM2 -33H6V-25H2Z"),
  );
const castle =
  tower(127, 120, 1.26) + tower(104, 121, 0.83) + tower(148, 124, 0.7);
const butterfly = (x, y, s, a) =>
  group(
    `translate(${x} ${y}) scale(${s}) rotate(${a})`,
    path("ffb42c", "M0 0Q-25 -4 -21 -25Q-3 -20 0 -6Q6 -22 24 -24Q24 -4 0 0") +
      path("ffd761", "M0 0Q-16 -11 -14 6Q-13 13 0 3Q16 15 17 3Q16 -10 0 0") +
      path("35233b", "M-2 -8H2V8H-2Z"),
  );
const palm = (x, y, s) =>
  group(
    `translate(${x} ${y}) scale(${s})`,
    path("9b2c16", "M-5 0 -2 -91H3L6 0Z") +
      path(
        "0e944d",
        "M-33 -80Q-23 -116 0 -116T33 -80L23 -88 18 -80 10 -87 0 -81 -9 -89 -17 -80 -23 -87Z",
      ) +
      path(
        "87d335",
        "M-31 -90Q-20 -118 0 -118T32 -90L20 -98 16 -91 7 -98 0 -94 -8 -100 -16 -92 -20 -98Z",
      ),
  );
const detective = (x, y, s, color = "251b25") =>
  group(
    `translate(${x} ${y}) scale(${s})`,
    path(
      color,
      "M-18 0 -16 -70 -29 -73 -18 -114 -26 -130 -14 -132 -16 -148 -32 -149 -15 -158 -11 -179 3 -173 15 -180 19 -158 31 -157 28 -150 14 -147 17 -129 25 -130 17 -112 27 -72 17 -69 17 0 2 0 0 -63 -3 0Z",
    ),
  );
const colors = [
  "0055bf",
  "43d6ec",
  "11b593",
  "dd6b54",
  "41b9c6",
  "7460bd",
  "ad745c",
  "12c8f2",
  "0a9fc8",
  "9c1a47",
  "ae346b",
  "078659",
  "4786d7",
  "bb2b72",
];
const art = [];
// 0 — unicorn
art[0] =
  path("103e97", "M0 107Q44 97 89 61T180 91V250H0Z") +
  path("1667cf", "M0 132Q43 113 84 84T180 116V250H0Z") +
  path("2584e9", "M0 159Q68 142 97 117T180 153V250H0Z") +
  path("e2eef8", "M0 163 82 205 0 197Z") +
  path("dce8f6", "M90 79 47 9 111 66Z") +
  path(
    "ffffff",
    "M22 250Q28 222 83 192Q130 167 104 116L43 99Q9 103 17 73Q22 58 44 64L81 68Q90 45 112 58L127 32L134 66Q169 83 160 115L178 128 164 135 183 153 172 160 192 190V250Z",
  ) +
  path(
    "dce8f6",
    "M22 250Q50 216 99 189Q140 168 123 110Q165 169 112 203L147 198 113 219 160 214 127 237 177 250Z",
  ) +
  path("9caecd", "M89 58Q67 35 59 51L63 65 73 56 97 75 121 45 113 74 102 74Z") +
  circle(101, 82, 5, "273c6c") +
  circle(103, 80, 1.8, "fff") +
  circle(110, 95, 8, "f3dfe3");
// 1 — the hill
art[1] =
  landscape +
  repeat(7, (i) => pine(5 + i * 28, 124, 0.7 + (i % 3) * 0.32)) +
  castle +
  path("bbde17", "M0 92Q122 93 180 147V250H0Z") +
  path("83b924", "M0 128Q135 139 180 200V250H0Z") +
  path(
    "072936",
    "M12 250 39 137 110 205Q135 235 108 250M106 250 180 188V250Z",
  ) +
  path("0b4442", "M12 250 39 137 65 250Z") +
  circle(40, 136, 18, "101e2b") +
  circle(40, 141, 16, "db2821") +
  path("241d2b", "M39 124h3v34h-3z") +
  circle(32, 136, 4, "25182b") +
  circle(47, 145, 4, "25182b") +
  circle(31, 148, 2, "25182b") +
  cat(155, 147, 0.2);
// 2 — butterflies
art[2] =
  path("146d59", "M0 78Q90 10 180 80V250H0Z") +
  path("199578", "M0 100Q130 67 180 105V250H0Z") +
  path("1daa87", "M0 137Q110 106 180 165V250H0Z") +
  butterfly(88, 48, 1.12, -15) +
  butterfly(152, 88, 0.82, 22) +
  path(
    "ebf5ff",
    "M36 129 6 124 37 158 37 212 54 186Q99 201 105 165L123 99 88 129Z",
  ) +
  cat(58, 125, 1.65, -13) +
  path("a0efb5", "M47 250 70 211 63 250 83 195 80 250 100 218 93 250Z");
// 3 — spirals
art[3] =
  star(138, 38, 1.55) +
  star(66, 63, 0.9) +
  path(
    "108e59",
    "M55 250 30 171 50 166 72 250M83 250 57 118 111 105 117 148 84 155 81 132 93 130 95 139 101 138 98 123 75 127 103 250Z",
  ) +
  path(
    "59bf44",
    "M117 250 125 164 158 164 158 193 138 193 138 180 146 180 146 176 135 176 131 250Z",
  ) +
  path(
    "3ac387",
    "M33 183 17 186 12 158 55 149 72 250H57L46 164 27 168 28 174 35 173Z",
  ) +
  cat(92, 90, 0.98, -16);
// 4 — mountain spring
art[4] =
  landscape +
  repeat(6, (i) => pine(4 + i * 35, 124, 0.65 + (i % 2) * 0.4)) +
  path("75ae37", "M0 115 180 94V250H0Z") +
  path("326851", "M0 112 180 170V250H0Z") +
  path(
    "a5b9c6",
    "M13 156H167Q164 190 104 199L111 211 99 219 106 250H72L80 218 68 211 76 199Q24 194 13 156",
  ) +
  path("d9f1ed", "M13 156Q90 123 167 156Q99 190 13 156") +
  path("49d7db", "M22 156Q90 134 158 156Q90 178 22 156") +
  cat(87, 132, 1.35) +
  repeat(3, (i) =>
    group(
      `translate(${[37, 94, 140][i]} ${[149, 90, 120][i]})`,
      path("cf1425", "M-12 -4Q-4 4 12 -8Q4 17 -12 -4") +
        circle(-8, -6, 4, "1777a6") +
        path("ffac12", "M-12 -6 -18 -5 -11 -3Z"),
    ),
  );
// 5 — falling past the moon
art[5] =
  circle(125, 39, 79, "574e96") +
  circle(125, 39, 72, "877ccc") +
  circle(125, 39, 65, "494489") +
  circle(125, 39, 59, "cacdf6") +
  moon(125, 39, 54) +
  path("edf3ff", "M68 153Q119 162 137 118L145 129Q120 184 81 183L62 209Z") +
  cat(77, 162, 1, -34) +
  star(28, 118, 1.05) +
  star(140, 178, 0.85);
// 6 — lamp-lit park
const lamp = (x, y, s) =>
  group(
    `translate(${x} ${y}) scale(${s})`,
    path("162136", "M-3 0 -2 -82 -9 -102 0 -112 9 -102 2 -82 3 0Z") +
      path("ffe793", "M-6 -101H6L2 -87H-2Z"),
  );
art[6] =
  moon(92, 69, 41) +
  path("192c46", "M0 95 53 126 130 123 180 90V250H0Z") +
  path("626678", "M65 137H115L210 250H-26Z") +
  path("303548", "M90 137 130 250H36Z") +
  repeat(5, (i) =>
    palm(i < 2 ? i * 36 : 124 + 27 * (i - 2), 131, 1.2 - (i % 2) * 0.39),
  ) +
  lamp(23, 178, 1.16) +
  lamp(153, 178, 1.16) +
  lamp(58, 149, 0.6) +
  lamp(123, 149, 0.6) +
  detective(83, 233, 0.94, "ffda84") +
  detective(83, 235, 0.94, "35212b") +
  group(
    "translate(113 204)",
    path("e19e42", "M0 27 0 7 5 0H16L19 9V27H14L12 18 6 27Z"),
  );
// 7 — canal
const house = (x, y, c) =>
  group(
    `translate(${x} ${y})`,
    path(c, "M0 0V-29L12 -49 24 -29V0Z") +
      path(
        "243251",
        "M10 -36h4v6h-4zM4 -23h4v6h-4zM15 -23h4v6h-4zM4 -11h4v6h-4zM15 -11h4v6h-4z",
      ),
  );
const boat = (x, y, s) =>
  group(
    `translate(${x} ${y}) scale(${s})`,
    path("195984", "M-21 0H21L14 10H-12Z") +
      path(
        "faffef",
        "M-22 5Q-17 10 -12 5Q-7 10 -2 5Q3 10 8 5Q13 10 18 5T24 6L15 12H-13Z",
      ),
  );
art[7] =
  repeat(6, (i) =>
    house(
      i * 23 + 24,
      72 - (i % 3) * 6,
      ["ffcd10", "fcf4c6", "ff8940", "fbf9dc", "c7ed55", "81cc46"][i],
    ),
  ) +
  path("c0cad5", "M0 76Q57 44 121 62L180 80V103H0Z") +
  path("677797", "M0 100Q40 35 89 98Q119 56 182 103Z") +
  path("73edff", "M0 92H180V250H0Z") +
  path("09c4e6", "M0 92 180 116V250H0Z") +
  path("00a1c7", "M0 250V103L150 250M180 99 90 250H180Z") +
  boat(41, 120, 0.76) +
  boat(97, 144, 1.25) +
  boat(153, 123, 0.6) +
  boat(36, 177, 1.15) +
  boat(148, 188, 0.86) +
  repeat(8, (i) =>
    circle(10 + i * 22, 107 + ((i * 51) % 89), 1 + (i % 3), "b5faff"),
  );
// 8 — beach
art[8] =
  moon(146, 32, 16) +
  path("07b9cc", "M0 150H180V250H0Z") +
  path("ffdf8a", "M0 159 180 169V250H0Z") +
  path("39d3ee", "M0 191 180 211V250H0Z") +
  palm(17, 157, 0.73) +
  palm(64, 163, 1.26) +
  palm(169, 161, 0.97) +
  path("78472e", "M74 142H161V150H74ZM79 149H84V174H79ZM149 149H154V174H149Z") +
  cat(89, 133, 0.49, -8) +
  detective(135, 179, 0.53, "cf5814") +
  path("ff9d19", "M121 138 124 116 146 116 149 138 144 143H127Z") +
  path("ffc75f", "M116 99 126 96 130 86 140 89 145 97 153 100Z") +
  path("201e35", "M126 103H144V109H126Z") +
  path("fffada", "M9 175H49L26 178ZM87 190H122L96 192ZM38 204H53L43 206Z");
// 9 and 10 — two spies
art[9] =
  path("bc470e", "M29 250 49 124 127 121 164 250Z") +
  path("ffbd53", "M54 169 39 97 101 43 135 87 114 134Z") +
  path("f8940a", "M43 105 118 152 164 250H88Z") +
  path("8c2a0d", "M88 60 135 76 136 90 91 106Z") +
  path("12172a", "M47 101 121 78 120 94 57 120Z") +
  path("ffcf86", "M31 113 42 91 59 81 72 93 51 115 52 129Z") +
  path("ec6d08", "M53 44 88 49 114 24 137 72 63 98Z") +
  path("ffae05", "M53 44 88 49 114 24 112 72 63 98Z") +
  path("a61910", "M59 78 128 51 134 68 62 94Z") +
  path("ff9f06", "M16 111 147 55 168 57 42 110Z") +
  path("ff9f09", "M68 126 169 94 128 151 152 220 84 209Z") +
  path("ffbc33", "M68 126 169 94 117 136Z") +
  path("853410", "M25 225 30 126 60 118 62 191Z");
// 10
art[10] =
  path("12192b", "M47 250 49 108 113 86 140 117 172 250Z") +
  path("293e56", "M50 97 78 86 133 103 119 178 65 174Z") +
  path("ffebbb", "M66 50 125 62 127 95 104 105 72 90Z") +
  path("273049", "M48 74 71 20 97 35 123 23 130 77Z") +
  path("485d7b", "M71 20 97 35 123 23 122 31 92 58Z") +
  path("9cb1bd", "M53 60 129 61 130 73 51 70Z") +
  path("202539", "M25 69 128 69 159 83 51 82Z") +
  path("bb001b", "M56 82H111V158L62 151Z") +
  path("ef0019", "M63 90 99 92 93 175 58 168Z") +
  path("485370", "M52 186H145L151 196H50Z") +
  repeat(12, (i) => path("9baabc", `M${58 + 7 * i} 187h2v8h-2z`));
// 11 — friends
art[11] =
  path(
    "fda119",
    "M-8 250V57Q52 12 74 63L77 99 111 114Q114 143 75 144L52 139 71 250Z",
  ) +
  path(
    "cb500a",
    "M-3 250V63Q33 28 62 55L69 107 100 121 72 146 45 133 56 250Z",
  ) +
  path("95270c", "M21 54Q48 46 44 91L28 149Q18 184 1 154L7 69Z") +
  path("281835", "M63 76H68V90H63Z") +
  path("d5e9e9", "M90 232 110 142 162 129 188 196 189 250Z") +
  cat(135, 143, 1.54, 17) +
  path(
    "ffe613",
    "M132 99 122 75 130 71 137 98ZM142 98 143 68 151 69 147 99ZM154 100 165 80 173 86 159 104Z",
  );
// 12 — moonlight
art[12] =
  circle(89, 94, 104, "294886") +
  circle(89, 94, 99, "a2b3dd") +
  circle(89, 94, 93, "3f537f") +
  moon(89, 94, 86) +
  detective(54, 244, 1.03, "101522") +
  group("translate(175 0) scale(-1 1)", detective(44, 247, 1.17, "060b13")) +
  path("080d17", "M0 192 180 181V250H0Z");
// 13 — storybook
art[13] =
  repeat(
    7,
    (i) =>
      `<circle cx="95" cy="115" r="${22 + i * 12}" fill="none" stroke="#ff91bc" stroke-width="3" opacity="${0.48 - i * 0.052}"/>`,
  ) +
  path("c72f77", "M3 167 90 206 177 167V198L90 237 3 198Z") +
  path("f9dfec", "M4 164Q60 140 90 185Q124 145 176 168L173 192 90 225 6 192Z") +
  path("5eb855", "M7 162Q58 146 90 179Q143 148 175 167L90 213Z") +
  group("translate(57 85) scale(.68)", castle) +
  pine(40, 175, 0.99) +
  pine(58, 174, 0.62) +
  path("e9effe", "M61 97 19 133 62 121 83 159 111 136 152 147 112 85Z") +
  cat(80, 84, 1.77, -17) +
  star(146, 74, 1.3) +
  star(30, 107, 0.74);
// Reverse: alternating cats, night sky and narrow double border.
const back = (tilt) =>
  repeat(6, (j) =>
    repeat(4, (i) =>
      cat(
        31.5 + 39 * i,
        34 + j * 37,
        0.58,
        (j % 2 ? 1 : -1) * tilt,
        ["eef9ff", "84c9ee", "52a6dc", "ecbc7d", "acd7f4", "87b8de", "eff7ff"][
          (j * 5 + i * 3 + i * j) % 7
        ],
      ),
    ),
  ) +
  '<rect x="4" y="4" width="172" height="242" rx="10" stroke="#c0e8ff" stroke-width="4" fill="none"/><rect x="9" y="9" width="162" height="232" rx="7" stroke="#16335d" stroke-width="2" fill="none"/>';
const labels = {
  7: "PEEK",
  8: "PEEK",
  9: "SPY",
  10: "SPY",
  11: "SWAP",
  12: "SWAP",
};
function card(rank, scene) {
  const reverse = rank === "back",
    skill = labels[rank];
  const ink = reverse
    ? ""
    : `<g fill="white" stroke="#08132e" stroke-width="4" stroke-linejoin="round" paint-order="stroke" font-family="Arial,Helvetica,sans-serif" font-weight="700" letter-spacing="-2">
  <text x="7" y="48" font-size="53" text-decoration="${rank === 6 || rank === 9 ? "underline" : "none"}">${rank}</text>
  <text transform="translate(180 250) rotate(180)" x="6" y="36" font-size="39" text-decoration="${rank === 6 || rank === 9 ? "underline" : "none"}">${rank}</text>
  ${skill ? `<text x="7" y="240" font-size="38" textLength="${skill === "SPY" ? 76 : 110}" lengthAdjust="spacingAndGlyphs" letter-spacing="0">${skill}</text>` : ""}
 </g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 250" width="180" height="250" preserveAspectRatio="none">
 <defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#060f30"/><stop offset="1" stop-color="#${colors[rank] ?? "244d91"}"/></linearGradient>
 <linearGradient id="shade" x2="0" y2="1"><stop stop-color="#030a20" stop-opacity=".3"/><stop offset=".32" stop-color="#030a20" stop-opacity="0"/><stop offset=".7" stop-color="#030a20" stop-opacity="0"/><stop offset="1" stop-color="#030a20" stop-opacity=".62"/></linearGradient></defs>
 <path fill="url(#sky)" d="M0 0H180V250H0Z"/>${sky}${scene}${reverse ? "" : '<path fill="url(#shade)" d="M0 0H180V250H0Z"/>'}${ink}</svg>`;
}
art.forEach((scene, n) =>
  writeFileSync(new URL(n + ".svg", out), card(n, scene)),
);
writeFileSync(new URL("back.svg", out), card("back", back(14)));
writeFileSync(new URL("stack.svg", out), card("back", back(0)));
