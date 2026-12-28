import { names, localCast } from "./cast-names.js";
const fields = [
  ["body", "体型", ["女", "男"]],
  ["face", "脸型", ["鹅蛋脸", "圆脸", "尖下颌"]],
  ["eyes", "瞳色", ["星蓝", "碧玉", "藤紫", "琥珀"]],
  ["skin", "肤色", ["暖杏", "小麦", "深棕", "瓷白"]],
  ["hair", "发型", ["齐耳短发", "及腰长发", "双丸子", "碎发"]],
  ["color", "发色", ["墨黑", "栗棕", "银白", "鸢紫", "湖蓝", "樱粉"]],
  ["coat", "上衣", ["深海礼服", "枫红校服", "翡翠", "星云", "黑金礼服"]],
  ["bottom", "下装", ["藏蓝百褶裙", "蔷薇蓬裙", "夜幕长裙", "西装裤", "烟蓝长裤", "象牙白长裤"]],
  ["socks", "袜子", ["奶白长袜", "墨色长袜", "星钻织袜"]],
  ["hat", "头饰", ["无", "贝雷帽", "猫耳", "王冠"]],
];
const colors = {
  eyes: ["#639ffc", "#37d5be", "#d18aff", "#ffb556"],
  skin: ["#ffd4b6", "#e79a70", "#995b48", "#ffead8"],
  color: ["#292039", "#884533", "#e5eafa", "#8581ea", "#198590", "#ff879a"],
};
export function studio(dialog, data, modal, api, shop = false, draft) {
  const { wardrobe: w, prices } = data,
    look = { ...(draft || w.look) };
  const owned = (id) => !prices[id] || w.owned.includes(id);
  const selected = () => fields.map(([k]) => k + look[k]).find((id) => !owned(id));
  const mounts = {
    body: "身形",
    face: "脸型",
    eyes: "瞳色",
    skin: "肤色",
    hair: "发型",
    color: "发色",
    coat: "上衣",
    bottom: "下装",
    socks: "袜子",
    hat: "头饰",
  };
  let gallery = !shop,
    pick = look.model || 1;
  let part = shop ? "coat" : "body",
    dispose,
    revision = 0;
  modal(
    "星庭衣橱",
    `<div class="studio">
    <section><div class="mannequin"></div><div class="camera-presets">
    <button data-zoom="13.5">全身</button><button data-zoom="7.5">半身</button><button data-zoom="3.65">面部</button>
    <button data-wave>招手</button><span>拖动旋转 · 滚轮缩放</span></div></section>
    <div class="wardrobe"><div class="studio-top"><button>${localCast ? "原神角色" : "角色图鉴"}</button><button>自由装扮</button><button>金币商城</button><b>◈ ${w.coins} 金币</b></div>
    <div class="garments"><div class="parts"></div><div class="styles"></div></div><div class="checkout"></div></div></div>`,
  );
  const host = dialog.querySelector(".mannequin"),
    opts = dialog.querySelector(".styles"),
    checkout = dialog.querySelector(".checkout"),
    tabs = dialog.querySelectorAll(".studio-top button"),
    parts = dialog.querySelector(".parts");
  const inPage = dialog.tagName === "MAIN";
  function cleanup() {
    if (!inPage && dialog.open && host.isConnected) return;
    dialog.removeEventListener("close", cleanup);
    revision++;
    dispose?.();
  }
  if (!inPage) dialog.addEventListener("close", cleanup);
  dialog
    .querySelectorAll("[data-zoom]")
    .forEach((btn) => (btn.onclick = () => host.setZoom?.(+btn.dataset.zoom)));
  dialog.querySelector("[data-wave]").onclick = () => host.wave?.();
  function cancelTrial() {
    const item = selected();
    if (item) {
      const k = item.slice(0, -1);
      look[k] = w.look[k];
    }
  }
  function update() {
    tabs.forEach((t, i) => {
      t.setAttribute("aria-pressed", String(i === (gallery ? 0 : shop ? 2 : 1)));
      t.onclick = () => {
        cancelTrial();
        gallery = i === 0;
        shop = i === 2;
        part = shop ? "coat" : "body";
        update();
      };
    });
    look.model = gallery ? pick : 0;
    parts.parentElement.classList.toggle("gallery", gallery);
    dialog.querySelector("[data-wave]").hidden = gallery;
    if (gallery) {
      parts.replaceChildren();
      opts.innerHTML =
        '<div class="cast-grid">' +
        names
          .slice(1)
          .map(
            (name, i) =>
              `<button data-model="${i + 1}" aria-pressed="${pick === i + 1}"><img src="/${localCast ? "local-cast" : "cast"}/${i + 1}.webp" alt=""><span>${name}</span></button>`,
          )
          .join("") +
        "</div>";
      opts.querySelectorAll("button").forEach(
        (btn) =>
          (btn.onclick = () => {
            pick = +btn.dataset.model;
            update();
            opts.querySelector("[aria-pressed=true]").focus({ preventScroll: true });
          }),
      );
    } else {
      parts.innerHTML = fields
        .filter(([key, , values]) => !shop || values.some((_, i) => prices[key + i]))
        .map(([k]) => `<button data-group="${k}" aria-pressed="${part === k}">${mounts[k]}</button>`)
        .join("");
      parts.querySelectorAll("button").forEach(
        (b) =>
          (b.onclick = () => {
            part = b.dataset.group;
            update();
          }),
      );
      const values = fields.find(([key]) => part === key)[2];
      opts.innerHTML = `<h4>${mounts[part]}</h4><div class="rack">${values
        .map((value, n) => {
          const id = part + n;
          if (shop ? !prices[id] : !owned(id)) return "";
          return `<button data-part="${part}" data-index="${n}" aria-pressed="${look[part] === n}">
        ${colors[part] ? `<i style="background:${colors[part][n]}"></i>` : '<img alt="">'}
        <span>${value}</span>${shop ? `<small>${owned(id) ? "已拥有" : "◈ " + prices[id]}</small>` : ""}
      </button>`;
        })
        .join("")}</div>`;
      opts.querySelectorAll("button").forEach(
        (b) =>
          (b.onclick = () => {
            const n = +b.dataset.index;
            if (!owned(part + n)) cancelTrial();
            look[part] = n;
            if (part === "body") {
              look.hair = n ? 3 : 1;
              look.bottom = n ? 3 : 1;
              look.coat = n ? 0 : 1;
              look.color = n ? 0 : 1;
            }
            update();
          }),
      );
    }
    const item = selected();
    const note = gallery
      ? names[pick] + (w.look.model === pick ? " · 当前形象" : localCast ? " · 仅限本机 · miHoYo" : " · 整套形象，可免费使用")
      : part === "socks" && look.bottom >= 3
        ? "长裤会遮住袜子，可换裙装查看。"
        : shop
          ? "先试穿，购买后可永久使用。"
          : "保存后将在掼蛋牌桌展示。";
    checkout.innerHTML = `<small>${note}</small><button class="green" ${item && w.coins < prices[item] ? "disabled" : ""}>${item ? (w.coins < prices[item] ? "金币不足" : "购买 · " + prices[item] + " 金币") : gallery ? "使用形象" : "保存造型"}</button>`;
    checkout.querySelector("button").onclick = () =>
      item ? api("buy", { item }, look) : api("dress", { look });
    if (gallery) checkout.querySelector("button").disabled = true;
    const version = ++revision;
    import("./models.js")
      .then(async (m) => {
        if (version !== revision || !host.isConnected || (!inPage && !dialog.open)) return;
        let mesh;
        if (gallery) {
          host.classList.add("pending");
          mesh = await m.castModel(pick);
          if (version !== revision || !host.isConnected || (!inPage && !dialog.open)) {
            m.discardCast(mesh);
            return;
          }
        }
        host.classList.remove("pending");
        dispose?.();
        dispose = m.previewModel(host, look, mesh);
        if (gallery) {
          checkout.querySelector("button").disabled = false;
          return;
        }
        for (const img of opts.querySelectorAll("img")) {
          await new Promise(requestAnimationFrame);
          if (version !== revision || !img.isConnected) return;
          const src = m.outfitThumb(part, +img.parentElement.dataset.index, look);
          if (src) img.src = src;
        }
      })
      .catch((err) => {
        if (version !== revision) return;
        host.classList.remove("pending");
        checkout.innerHTML = "<small>形象载入失败，请重新选择。</small><button>重试</button>";
        checkout.querySelector("button").onclick = update;
        console.error(err);
      });
  }
  update();
  return cleanup;
}
async function standings(id) {
  const response = await fetch("/api?ladder=" + encodeURIComponent(id));
  if (!response.ok) throw new Error("无法读取竞技力");
  return response.json();
}

export async function ladder(id, data, modal, esc) {
  const g = data.catalog.find((g) => g.id === id);
  modal(g.name + " · 竞技排行榜", '<section class="ranking">正在读取排名…</section>');
  const host = document.querySelector(".ranking");
  try {
    const list = await standings(id);
    const top = list.filter(p => p.rank <= 20);
    const mine = list.find((p) => p.name === data.me);
    const line = p => `<div class="standing ${p === mine ? "mine" : ""}">
      <strong>${p.rank}</strong><span>${esc(p.name)}</span><span>${p.played}</span><span>${p.wins}</span><b>${p.score}</b></div>`;
    const summary = data.me ? `<div class="rank-summary"><strong>我的战绩</strong>
      <span>名次 <b>${top.includes(mine) ? "第 " + mine.rank + " 名" : "未上榜"}</b></span>
      <span>场次 <b>${mine?.played ?? 0}</b></span>
      <span>胜场 <b>${mine?.wins ?? 0}</b></span>
      <span>竞技力 <b>${mine?.score ?? 0}</b></span></div>` : "";
    host.innerHTML = `${summary}<div class="standing"><span>名次</span><span>玩家</span><span>场次</span><span>胜场</span><span>竞技力</span></div>
      <div class="rank-list">${top.map(line).join("")}</div>`;
  } catch {
    host.textContent = "暂时无法读取排行榜，请稍后再试。";
  }
}
