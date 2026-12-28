import {studio,ladder} from "./studio.js";
import { table } from "./table.js";
const $ = (s) => document.querySelector(s);
const icon = (id) => `<svg class="icon"><use href="/icons.svg#${id}"/></svg>`;
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const button = (a, t, c = "", extra = "") =>
  `<button data-a="${a}" class="${c}" ${extra}>${t}</button>`;
const player = (x) => (typeof x === "number" ? "AI " + x : x);
let data,
  filter = "",
  query = "",
  busy = false,
  serial = 0,
  timer,
  plugins = {};
const dialog = $("dialog");
const current = () => data.me && data.rooms.find((r) => r.players.includes(data.me));
const game = (id) => data.catalog.find((g) => g.id === id);
function toast(t) {
  if (dialog.open) {
    dialog.querySelector(".error").textContent = t;
    return;
  }
  $("#toast").textContent = t;
  clearTimeout(timer);
  timer = setTimeout(() => ($("#toast").textContent = ""), 2900);
}
let clockOffset = 0;
function tick() {
  const clock = $("#turn-clock, #return-clock, #wait-clock");
  if (!clock) return;
  const seconds = Math.max(
    0,
    Math.ceil((Number(clock.dataset.end) - Date.now() - clockOffset) / 1000),
  );
  if (clock.id === "wait-clock") {
    clock.textContent = seconds;
    clock.classList.toggle("urgent", seconds <= 5);
    return;
  }
  clock.querySelector("b").textContent = seconds + " 秒";
  if (clock.id === "turn-clock") clock.classList.toggle("urgent", seconds <= 5);
}
setInterval(tick, 200);
const demoSlot = new URLSearchParams(location.search).get("player");
const apiURL = /^[1-8]$/.test(demoSlot) ? "/api?player=" + demoSlot : "/api";
function enterScreen() {
  if (!document.fullscreenElement && document.fullscreenEnabled)
    document.documentElement.requestFullscreen().catch(() => {
      toast("浏览器未允许全屏，可使用浏览器的全屏菜单");
    });
}
function screenLabel() {
  return document.fullscreenElement ? "退出全屏" : "全屏";
}
document.addEventListener("fullscreenchange", () => {
  const toggle = $('[data-a="screen"]');
  if (toggle) toggle.textContent = screenLabel();
});
async function api(op, args = {}, draft) {
  if (busy) return;
  if (op) busy = true;
  const seq = ++serial;
  try {
    const res = await fetch(
      apiURL,
      op
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ op, ...args }),
          }
        : {},
    );
    const d = await res.json();
    const now = Number(res.headers.get("X-Server-Time"));
    if (now) clockOffset = now - Date.now();
    if (d.error) throw Error(d.error);
    if (d.localDemo && !presets) {
      presets = await (avatarRequest ??= fetch("/avatars/bangdream/manifest.json")
        .then(res => res.ok ? res.json() : []).catch(() => []));
    }
    for (const g of d.catalog)
      if (g.enabled && !plugins[g.id])
        plugins[g.id] = await import("./games/" + g.id + "/ui.js");
    if (seq !== serial) return;
    const same = JSON.stringify(d) === JSON.stringify(data);
    if (data?.me && d.me !== data.me && op !== "profile") {
      dialog.close();
      filter = query = "";
      category = "全部";
      libraryActive = false;
    }
    const previous = data?.me ? current() : null;
    data = d;
    const dialogPurchase = op === "buy" && dialog.open;
    if (op) dialog.close();
    if (!d.me && document.body.classList.contains("auth") && !op) return;
    if (op || !same) {
      const next = d.me ? current() : null;
      if (previous && !next && !op) {
        dialog.close();
        toast("你已被移出房间");
      }
      if (previous && !next && document.fullscreenElement)
        document.exitFullscreen().catch(() => {});
      if (
        previous?.view &&
        next?.view &&
        previous.id === next.id &&
        $("#board")
      )
        plugins[next.game].beforeRender?.(
          $("#board"),
          previous.view,
          next.view,
        );
      render(op === "buy" && !dialogPurchase ? draft : undefined);
    }
    if (dialogPurchase) studio(dialog,data,modal,api,true,draft);
    if (op === "dress") toast("角色造型已保存");
    if (op === "profile") toast("资料已保存");
    if (op === "invite") toast("已发送对局邀请");
    if (op === "friend") toast("好友申请已发送");
  } catch (e) {
    toast(e.message);
  } finally {
    if (op) busy = false;
  }
}
const logo = '<span class="wordmark">feeling</span>';
let presets, avatarRequest;
function portrait(x, key = data.profiles?.[x]?.avatar) {
  if (typeof x === "number")
    return '<span class="portrait robot">' + icon("bot") + "</span>";
  const entry = presets?.find(item => String(item.index) === String(key));
  if (!entry) return `<span class="portrait">${esc(Array.from(x || "游")[0])}</span>`;
  return `<span class="portrait"><img src="/avatars/bangdream/${encodeURIComponent(entry.file)}" alt="${esc(entry.char_zh)}"></span>`;
}
function playerLink(x, caption = player(x)) {
  if (x === 0) return "<span>已离开</span>";
  return button(
    "player",
    portrait(x) + "<span>" + esc(caption) + "</span>",
    "who",
    'aria-label="查看 ' +
      esc(player(x)) +
      ' 的资料" data-v="' +
      (typeof x === "number" ? "#" + x : esc(x)) +
      '"',
  );
}
// Match indices follow occupied seats in table order. Keep physical slots for moves.
function seatNumber(room, position) {
  return room.game === "cabo"
    ? 1 + room.seats.filter(slot => slot < position).length
    : position + 1;
}
function showPlayer(x) {
  const bio = typeof x === "string" && data.profiles[x]?.bio;
  modal(
    "玩家资料",
    `<div class="player-card">
      ${portrait(x)}
      <h3>${esc(player(x))}</h3>
      ${bio ? `<p class="signature">${esc(bio)}</p>` : ""}
    </div>`,
  );
}
function editProfile() {
  const me = data.me,
    p = data.profiles[me];
  modal(
    "玩家信息",
    `<form data-op="profile" class="account-form">
 <div class="portrait-line">${presets?.length ? `<button type="button" class="edit-avatar" aria-haspopup="dialog"><span id="preview">${portrait(me)}</span>更换头像</button>` : portrait(me)}
 <div><h3>${esc(me)}</h3><strong>${data.localDemo ? "调试账号" : "登录账号"}　${esc(data.account || "尚未绑定")}</strong>
 <small>${data.account ? "账号仅自己可见，修改用户名不影响登录" : "请退出后选择「绑定旧账号」"}</small></div></div>
 <div class="closet-row"><b>◈ ${data.wardrobe.coins} 金币</b><button type="button" data-a="studio" class="outline">角色装扮</button><button type="button" data-a="shop" class="outline">金币商城</button></div>
 <input type="hidden" name="avatar" value="${p.avatar}">
 <label>用户名<input required name="name" value="${esc(me)}" minlength="2" maxlength="16"></label>
 <small>公开显示，不能重名 · 2–16 个字</small>
 <label>个性签名<input name="bio" value="${esc(p.bio)}" maxlength="60" placeholder="选填，其他玩家可见"></label>
 <button class="green" type="submit">保存资料</button></form>
 <div class="account-extra">${data.localDemo ? button("debug", "切换调试玩家", "plain") : button("logout", icon("log-out") + "退出登录", "plain")}</div>`,
  );
  const trigger = dialog.querySelector(".edit-avatar");
  if (trigger) trigger.onclick = () => chooseAvatar(me);
}

function chooseAvatar(me) {
  const field = dialog.querySelector("[name=avatar]");
  const picker = document.createElement("dialog");
  picker.className = "avatar-picker";
  picker.setAttribute("aria-label", "选择头像");
  picker.innerHTML = `<div class="bar"><h3>选择头像</h3><button type="button" class="plain" aria-label="关闭头像选择">${icon("x")}</button></div>
    <div class="presets">${presets.map(({index, char_zh}) =>
      `<button type="button" title="${esc(char_zh)}" aria-label="${esc(char_zh)}" aria-pressed="${index === Number(field.value)}" data-preset="${index}">${portrait(me, String(index))}</button>`
    ).join("")}</div>`;
  dialog.append(picker);
  picker.onclose = () => picker.remove();
  picker.onclick = e => {
    const button = e.target.closest("button");
    if (!button) {
      const box = picker.getBoundingClientRect();
      if (e.clientX >= box.left && e.clientX <= box.right &&
          e.clientY >= box.top && e.clientY <= box.bottom) return;
    }
    if (button?.dataset.preset) {
      field.value = button.dataset.preset;
      $("#preview").innerHTML = portrait(me, field.value);
    }
    picker.close();
  };
  picker.showModal();
  picker.querySelector('[aria-pressed="true"]')?.focus();
}
const categories = ["全部", "社交推理", "策略卡牌", "单人冒险"];
let category = "全部", featured = "cabo", libraryActive = false;
const mark = logo + '<i class="seal">桌游</i>';
function portalNav(showClub = true) {
  const tabs = showClub ? clubTabs() : "";
  return `<nav class="portal-nav">${button("home", mark, "plain brand-link")}
    ${button("home", "首页", "plain" + (!clubTab && !filter && !libraryActive ? " current" : ""))}
    ${button("hall", "游戏大厅", "plain" + (!clubTab && (filter || libraryActive) ? " current" : ""))}
    ${tabs}<span class="grow"></span>
    ${data.me
      ? button("account", portrait(data.me) + `<span class="nav-name">${esc(data.me)}</span>` + icon("chevron-down"), "plain")
      : button("login", "登录", "plain") + button("register", "注册", "green")}</nav>`;
}
function gameArt(g) {
  if (g.id === "cabo") return '<span aria-hidden="true" class="cabo-art"></span>';
  if (g.id !== "guandan") return icon("layers");
  const cards = ["A♠", "K♣", "A♥"].map(s => `<i><b>${s[0]}<br>${s[1]}</b>${s[1]}<b>${s[0]}<br>${s[1]}</b></i>`);
  return `<span aria-hidden="true" class="fan">${cards.join("")}</span>`;
}
function gameMeta(g) {
  return `<span class="game-meta">${icon("users")}${g.min === g.max ? g.min : g.min + "–" + g.max} 人 ${icon("clock")}${g.time}</span>`;
}
let slideTimer;
function scheduleSlide() {
  clearTimeout(slideTimer);
  const banner = $(".launch");
  if (!banner || banner.querySelectorAll(".dot").length < 2) return;
  slideTimer = setTimeout(() => {
    if (banner !== $(".launch")) return;
    if (document.hidden || dialog.open || banner.matches(":hover") || banner.querySelector(":focus-visible"))
      return scheduleSlide();
    const dots = [...banner.querySelectorAll(".dot")];
    const active = dots.findIndex(dot => dot.getAttribute("aria-pressed") === "true");
    showFeature(dots[(active + 1) % dots.length].dataset.v);
  }, 6000);
}
function showFeature(id) {
  featured = id;
  const pick = game(id);
  const banner = $(".launch");
  banner.querySelector(".feature-copy").innerHTML = featureCopy(pick);
  banner.querySelector(".fan, .cabo-art, .showcase > .icon").outerHTML = gameArt(pick);
  for (const dot of banner.querySelectorAll(".dot"))
    dot.setAttribute("aria-pressed", String(dot.dataset.v === id));
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
    for (const el of banner.querySelectorAll(".feature-copy, .fan"))
      el.animate([{opacity:0, transform:"translateX(18px)"}, {opacity:1, transform:"translateX(0)"}],
        {duration:450, easing:"ease-out"});
  scheduleSlide();
}
function featureCopy(pick) {
  return `<span class="eyebrow">精选桌游　／　${pick.tag}</span>
    <h1>${pick.name}</h1>
    <p>${pick.id === "cabo" ? "记住暗牌，巧用交换，争取最低分。" : pick.description}</p>
    ${gameMeta(pick)}
    ${button("browse", "进入游戏" + icon("arrow-right"), "green enter", `data-v="${pick.id}"`)}
    `;
}
const routes = {"商城":"#shop","好友":"#friends","活动":"#events"};
const tabs = Object.keys(routes);
const currentTab = () => tabs.find(t => routes[t] === location.hash) || "";
let clubTab = currentTab(), disposeShop, shopState;
function clubTabs() {
  const {friends,wardrobe:w,today} = data;
  const alerts = [false, friends.some(f => f.status === "incoming"),
    w?.playedDay === today && w?.claimedDay !== today];
  return `<div class="club-tabs" role="group" aria-label="玩家中心">${tabs.map((t,i) =>
    button("club",icon(["layers","users","gamepad-2"][i])+t,
      "plain" + (alerts[i] ? " alert" : ""),
      `aria-current="${clubTab === t ? "page" : "false"}" data-v="${t}"`)
  ).join("")}</div>`;
}
function navigateClub(tab) {
  if (tab === clubTab) return;
  history.replaceState({filter,libraryActive,category,query}, "");
  history.pushState({}, "", location.pathname + location.search + (routes[tab] || ""));
  clubTab = tab;
  window.scrollTo(0,0);
}
window.addEventListener("popstate", event => {
  clubTab = currentTab();
  if (!data || current()) return;
  dialog.close();
  const prev = event.state || {};
  filter = prev.filter || "";
  libraryActive = !!prev.libraryActive;
  category = prev.category || "全部";
  query = prev.query || "";
  render();
});
function friendSearch() {
  return form("findPlayer", '<input name="name" maxlength="16" required placeholder="输入好友的完整用户名">', "查找用户") +
    '<div class="friend-result" aria-live="polite"></div>';
}

function displayMatch(host) {
  const {name, avatar} = host.match;
  const relation = data.friends.find(f => f.name === name)?.status;
  const action = relation === "friend" ? "已是好友" : relation === "sent" ? "已申请" :
    button(relation === "incoming" ? "accept" : "addFriend", relation === "incoming" ? "接受申请" : "发送好友申请", "green", 'data-v="' + esc(name) + '"');
  host.innerHTML = `<div>${portrait(name, avatar)}<strong>${esc(name)}</strong>${action}</div>`;
}

async function findPlayer(form) {
  const host = form.nextElementSibling;
  const pending = document.createElement("span");
  pending.textContent = "正在查找…";
  host.match = null;
  host.replaceChildren(pending);
  try {
    const response = await fetch(apiURL, {
      method: "POST", headers: {"Content-Type":"application/json"},
      body: JSON.stringify({op:"findPlayer",name:form.elements.name.value}),
    });
    const result = await response.json();
    if (!pending.isConnected) return;
    if (!response.ok || result.error) {
      pending.textContent = result.error || "查找失败，请重试";
      return;
    }
    host.match = result;
    displayMatch(host);
  } catch {
    pending.textContent = "查找失败，请重试";
  }
}

function friendList() {
  return data.friends.map(f =>
    `<div class="bar friend-row">${playerLink(f.name)} ${f.status === "incoming" ? button("accept", "接受", "green", 'data-v="' + esc(f.name) + '"') : f.status === "sent" ? "已申请" : f.online ? "在线" : "离线"}</div>`
  ).join("") || "<p>暂时没有好友</p>";
}
function clubPage(draft) {
  const {me,wardrobe:w,friends,today} = data;
  const main = $("main");
  if (me && clubTab === "商城") {
    const key = JSON.stringify([me,w]);
    if (disposeShop && shopState === key && !draft) return;
    disposeShop?.();
    shopState = key;
    disposeShop = studio(main,data,(_,html) => {
      main.innerHTML = `<div class="shop-page">${html}</div>`;
    },api,true,draft);
    return;
  }
  const page = body => {
    main.innerHTML = `<section class="portal-wrap player-page"><h1>${clubTab}</h1>${body}</section>`;
  };
  if (!me) return page(`<article><h2>${["金币商城 · 解锁角色装扮","添加好友，随时约局","每日首局 · 额外 10 金币"][tabs.indexOf(clubTab)]}</h2>${button("login","登录","green")}</article>`);
  if (clubTab === "好友") {
    if (!main.querySelector(".friends-page")) page(`<div class="friends-page">
      <article><h2>我的好友</h2><small id="friend-count"></small><div id="friend-list"></div></article>
      <article><h2>添加好友</h2>${friendSearch()}</article>
    </div>`);
    const accepted = friends.filter(f => f.status === "friend");
    $("#friend-count").textContent = `${accepted.filter(f=>f.online).length} 人在线 · 共 ${accepted.length} 位好友 · ${friends.filter(f=>f.status==="incoming").length} 条申请`;
    $("#friend-list").innerHTML = friendList();
    const result = main.querySelector(".friend-result");
    if (result.match) displayMatch(result);
    return;
  }
  const claimed = w.claimedDay === today, played = w.playedDay === today;
  page(`<article class="event-card"><div><span>每日活动　/　北京时间零点刷新</span>
    <h2>每日首局 · 额外 10 金币</h2><p>完成一场比赛即可领取，含人机练习。卡波需完成整场。</p>
    <strong>今日进度　${played ? 1 : 0} / 1</strong></div>
    ${played ? button("claim",claimed?"已领取":"领取奖励","green",claimed?"disabled":"") : button("hall","前往游戏大厅","green")}</article>`);
}
function lobby() {
  const list = data.catalog.filter(g => g.enabled || g.waitingOnly);
  const pick = list.find(g => g.id === featured) || list[0];
  const visible = list.filter(g => category === "全部" || g.category === category);
  const attr = v => `data-v="${esc(v)}"`;
  const dots = list.map(g => button("feature", "", "dot", attr(g.id) +
    ` aria-label="推荐${g.name}" aria-pressed="${pick === g}"`)).join("");
  $("main").innerHTML = `<section class="launch"><div class="portal-wrap showcase">
    <div class="feature-copy">${featureCopy(pick)}</div>${gameArt(pick)}
    <div class="slides">${dots}</div>
  </div></section>
  <section class="portal-wrap library" id="library">
    <div class="bar"><h2>游戏大厅</h2><div class="categories" role="group" aria-label="游戏分类">
      ${categories.map(c => button("category", c, "plain", attr(c) + ` aria-pressed="${c === category}"`)).join("")}</div></div>
    <div class="shelf">${visible.map(g =>
      button("browse", `<span class="cover ${g.cover}">${gameArt(g)}</span>
        <span class="summary"><strong>${g.name}</strong><span>${g.tag}</span>${gameMeta(g)}
        <span class="go">进入游戏 ${icon("arrow-right")}</span></span>`, "game-link", attr(g.id))
    ).join("") || `<div class="empty-category">${icon(category === "社交推理" ? "users" : "armchair")}
      <h3>${category}</h3><p>这个分类还没有上线的游戏。</p>
      ${button("category", "查看全部游戏", "outline", attr("全部"))}</div>`}</div>
  </section>`;
  scheduleSlide();
}

function render(shopDraft) {
  clearTimeout(slideTimer);
  if (disposeShop && (clubTab !== "商城" || !data.me || current())) {
    disposeShop();
    disposeShop = null;
  }
  const { me, friends } = data,
    r = current();
  $("#invitations")?.remove();
  if (!r && data.invites?.length) {
    const box = document.createElement("aside");
    box.id = "invitations";
    box.setAttribute("aria-live","polite");
    box.innerHTML = data.invites.map(inv => `<div>
      <strong>${esc(inv.from)} 邀请你玩${esc(game(inv.game).name)}</strong>
      <p>${esc(inv.title)} · #${inv.id}</p>
      ${button("declineInvite","拒绝","plain",`data-v="${inv.id}"`)}
      ${button("acceptInvite","接受邀请","green",`data-v="${inv.id}"`)}</div>`).join("");
    document.body.append(box);
  }
  const page = r ? "room" : clubTab ? "home" : filter ? "hall" : "home";
  document.title = "feeling · " + (clubTab || "桌游大厅");
  document.body.className = page;
  const selectedGame = game(r?.game || filter);
  const backdrop = (!r && selectedGame?.hero) || selectedGame?.background;
  if (backdrop) document.body.style.setProperty("--game-scene", `url("${backdrop}")`);
  else document.body.style.removeProperty("--game-scene");
  const head = $("header"),
    foot = $("footer");
  const incoming = friends.some((f) => f.status === "incoming");
  if (r) {
    clubTab = "";
    head.innerHTML = `<nav>${button("home", logo, "plain")}<span class="grow"></span>${button("account", portrait(me) + esc(me) + icon("chevron-down"), "plain")}</nav>`;
    foot.innerHTML = `<div>${button("friends", icon("users") + "我的好友", "plain" + (incoming ? " alert" : ""))}${button("account", icon("user-round") + "个人中心", "plain")}</div>`;
    filter = r.game;
    return room(r);
  }
  head.innerHTML = portalNav();
  foot.innerHTML = "";
  if (clubTab) return clubPage(shopDraft);
  if (!filter) return lobby();
  const focus = document.activeElement.id === "query";
  const g = game(filter);
  $("main").innerHTML = `
    <section class="game-scene" data-game="${esc(g.id)}">
      <div class="portal-wrap scene-content">
        <div class="scene-nav">${button("home", icon("arrow-left") + "全部游戏", "plain")}</div>
        <div class="scene-copy">
          <span class="scene-tag">${g.category}　·　${g.tag}</span>
          <h1>${g.name}</h1>
          <p>${g.intro || g.description}</p>
          ${gameMeta(g)}
        </div>
        <div class="scene-actions">
          ${button("create", icon("plus") + (me ? "创建房间" : "登录后创建房间"), "create-table")}
          ${g.practice ? button("practice", icon("bot") + (me ? "人机练习" : "登录后人机练习"), "practice-table") : ""}
          ${rulesButton(g)}
          ${button("ladder","排行榜","outline")}
        </div>
      </div>
    </section>
    <section class="portal-wrap room-directory">
      <div class="bar">
        <h2>房间列表 <span id="room-count"></span></h2>
        <label class="search">${icon("search")}<input id="query" type="search" placeholder="搜索房间名或房间号" aria-label="搜索房间" value="${esc(query)}"></label>
      </div>
      <div class="table"></div>
    </section>`;
  $("#query").oninput = (e) => {
    query = e.target.value;
    rows();
  };
  if (focus) $("#query").focus();
  rows();
}
function options() {
  return data.catalog
    .filter((g) => g.enabled || g.waitingOnly)
    .map((g) => `<option value="${g.id}">${g.name}</option>`)
    .join("");
}
function rulesButton(g) {
  return plugins[g.id]?.rules
    ? button("rules", icon("circle-help") + "游戏规则", "outline")
    : "";
}
function rows() {
  const rs = data.rooms.filter(
    (r) =>
      (!filter || r.game === filter) &&
      (r.title.includes(query) ||
        (String(r.id).includes(query.replace(/^#0*/, "")) && /\d/.test(query))),
  );
  $("#room-count").textContent = rs.length;
  $(".table").innerHTML = rs.map(r => {
    const g = game(r.game);
    const count = r.count ?? r.players.length;
    const open = r.status === "等待中" && count < g.max;
    const status = open ? "等待中" : r.status === "等待中" ? "已满员" : r.status;
    return `<div class="room-entry">
      <div class="bar"><small>#${String(r.id).padStart(4, "0")}</small>
        <em class="${open ? "available" : ""}">${status}</em></div>
      <h3>${esc(r.title)}</h3>
      ${r.owner ? `<span class="owner">房主　${esc(r.owner)}</span>` : ""}
      <div class="bar">
        <span class="occupancy">${icon("users")}${count} / ${g.max} 人</span>
        ${button("join", data.me ? "加入房间" : "登录后加入房间", "green", 'data-v="' + r.id + '" ' + (open ? "" : "disabled"))}
      </div>
    </div>`;
  }).join("") || `<div class="empty-rooms">
    ${icon(query ? "search" : "armchair")}
    <h3>${query ? "没有匹配的房间" : "暂无房间"}</h3>
    <p>${query ? "试试其他房间名或房间号" : "创建房间邀请好友，或选择人机练习"}</p>
  </div>`;

}
let historyClosed = false;
let depth = localStorage.getItem("feeling.tableView") !== "flat";
let tilt = Number(localStorage.getItem("feeling.tilt")) || 40;
function setCamera(angle) {
  tilt = Math.min(48, Math.max(15, angle));
  document.documentElement.style.setProperty("--pitch", tilt + "deg");
}
setCamera(tilt);
document.addEventListener("input", (e) => {
  if (e.target.id !== "tilt") return;
  setCamera(e.target.valueAsNumber);
  localStorage.setItem("feeling.tilt", String(tilt));
});
function viewSwitch() {
  return (
    `<label class="camera" title="调整牌桌倾斜角度">倾角<input id="tilt" type="range" aria-label="牌桌倾角" min="15" max="48" value="${tilt}"></label>` +
    '<span class="view-toggle" role="group" aria-label="牌桌视角">' +
    ["3D", "2D"]
      .map((view) =>
        button(
          "view",
          view,
          "",
          `data-v="${view}" aria-pressed="${(view === "3D") === depth}"`,
        ),
      )
      .join("") +
    "</span>"
  );
}
let historySize;
function resizeHistory(panel) {
  const grip = panel.querySelector(".history-grip");
  function applySize(size) {
    const list = panel.querySelector("ol");
    const bottom = list.scrollHeight - list.clientHeight - list.scrollTop < 5;
    historySize = size;
    panel.style.setProperty("--log-width", size.width + "px");
    panel.style.setProperty("--log-height", size.height + "px");
    if (bottom) list.scrollTop = list.scrollHeight;
  }
  if (historySize) applySize(historySize);
  grip.onpointerdown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const { width } = panel.getBoundingClientRect();
    const { height } = panel.querySelector("ol").getBoundingClientRect();
    grip.setPointerCapture(e.pointerId);
    grip.onpointermove = (move) => {
      if (!grip.hasPointerCapture(move.pointerId)) return;
      applySize({
        width: Math.max(204, Math.min(innerWidth * 0.48, width + move.clientX - e.clientX)),
        height: Math.max(62, Math.min(innerHeight * 0.65, height + e.clientY - move.clientY)),
      });
    };
  };
  grip.ondblclick = () => {
    historySize = undefined;
    panel.style.removeProperty("--log-width");
    panel.style.removeProperty("--log-height");
  };
}
function renderHistory(r, scroll, follow) {
  const oldHistory = $("#board .game-history");
  const expanded = oldHistory?.querySelector("[aria-expanded]")?.getAttribute("aria-expanded");
  oldHistory?.remove();
  const entries = r.view.log;
  if (!entries) return;
  const rows = [];
  let round;
  for (const item of [...entries].reverse()) {
    if (item.round && item.round !== round) {
      round = item.round;
      rows.push(`<li class="log-round">第 ${round} 局</li>`);
    }
    const text = r.game === "cabo" ? item.text : item.text.replace(
      /座位 (\d+)/g,
      (_, n) => "座位 " + (r.seats[n - 1] + 1),
    );
    rows.push(
      `<li><b>${esc(player(r.players[item.seat]))}</b>　${esc(text)}</li>`,
    );
  }
  $("#board").insertAdjacentHTML(
    "beforeend",
    `<aside class="game-history">
  <button aria-controls="history-list">对局记录 ${icon("chevron-down")}</button>
  <ol id="history-list" tabindex="0" aria-label="对局记录">${rows.join("") || "<li>本局尚未出牌</li>"}</ol>
  ${r.game === "cabo" ? '<span class="history-grip" title="拖动调整宽高，双击恢复默认大小"></span>' : ""}</aside>`,
  );
  const list = $("#history-list"),
    toggle = $(".game-history button");
  let closed = r.view.result ? expanded !== "true" : historyClosed;
  function sync() {
    toggle.setAttribute("aria-expanded", String(!closed));
    toggle.title = closed ? "展开对局记录" : "收起对局记录";
  }
  if (r.game === "cabo") resizeHistory(list.parentElement);
  toggle.onclick = () => {
    closed = !closed;
    if (!r.view.result) historyClosed = closed;
    sync();
  };
  sync();
  list.scrollTop = follow ? list.scrollHeight : scroll;
}
function room(r) {
  const g = game(r.game),
    i = r.players.indexOf(data.me),
    host = r.owner === data.me;
  const fixedCamera = r.game === "cabo" || (r.game === "guandan" && !!r.view);
  document.body.classList.toggle("depth", fixedCamera || depth);
  const oldLog = $("#history-list");
  const scroll = oldLog?.scrollTop ?? 0;
  const follow =
    !oldLog || oldLog.scrollHeight - oldLog.clientHeight - scroll < 5;
  const keepScore = r.game === "cabo" && r.view?.result && $("#board .cb-score");
  const keepBoard = keepScore || r.game === "guandan" && r.view && $("#board .gd-arena");
  if (keepBoard) {
    const screen = $("main .bar [data-a=screen]");
    if (screen) screen.textContent = screenLabel();
  } else $("main").innerHTML =
    `<section class="bar"><h3>${esc(r.title)} <small>#${r.id} · ${g.name}${r.ai ? " · AI " + esc(r.ai) : ""}</small></h3><span class="grow"></span>${!r.view && !r.practice && r.players.length < g.max ? button("inviteList","邀请好友","outline") : ""}${fixedCamera ? "" : viewSwitch()}${document.fullscreenEnabled ? button("screen", screenLabel(), "outline") : ""}${rulesButton(g)}${button("leave", "离开房间", "outline")}</section><div id="board" ${fixedCamera ? 'style="--pitch: 40deg"' : ""}></div>`;
  if (r.view) {
    plugins[g.id].render(
      $("#board"),
      r.view,
      r.players.map(player),
      i,
      (action) => api("play", { id: r.id, action }),
      (j, caption) => playerLink(r.players[j], caption),
      r.seats,
      {id:r.matchID||String(r.id),dealUntil:r.dealUntil ? r.dealUntil-clockOffset : 0,looks:r.players.map(x=>typeof x==="number"?null:data.profiles[x]?.look||{}),ranked:r.ranked,ratingDelta:r.ratingDelta,ratingAfter:r.ratingAfter,players:r.players},
    );
    const center = $("#board .score-foot") ?? $("#board .felt") ?? $("#board");
    if (r.deadline) {
      ($("#board .score-heading") ?? center).insertAdjacentHTML(
        center.id === "board" ? "beforeend" : "afterbegin",
        `<span id="turn-clock" data-end="${r.deadline}" title="每回合限时 30 秒">${icon("clock")}<b></b></span>`,
      );
      tick();
    }
    if (g.id !== "guandan") renderHistory(r, scroll, follow);
    if (r.matchID && r.view.done) {
      const delta = r.ratingDelta?.[i];
      const change = delta == null ? "" : "　竞技基础分 " + (delta>=0?"+":"") + delta;
      center.insertAdjacentHTML("beforeend", `<span class="reward">◈ 本场 +20 金币${change}</span>`);
    }
    if (r.view.done && r.returnAt) {
      ($("#board .score-heading") ?? center).insertAdjacentHTML("beforeend", `<span id="return-clock" data-end="${r.returnAt}"><b></b>后自动返回原房间</span>`);
      tick();
    }
    return;
  }
  const n = r.players.length,
    here = r.seats[i],
    x = r.exchange;
  const action = (op, label, pos, cls = "seat-action") =>
    button(op, label, cls, `data-v="${pos}"`);
  const ready = p => p === r.owner || typeof p === "number" || !!r.ready?.includes(p);
  const readyCount = r.players.filter(ready).length;
  const chair = (j, pos) => {
    if (j < 0)
      return action(
        "sit",
        icon("armchair") + (g.id === "cabo" ? "<span>入座</span>" : `<span>${pos + 1} 号位 · 入座</span>`),
        pos,
        "vacant",
      );
    const p = r.players[j],
      ai = typeof p === "number",
      mine = j === i;
    const tags = [
      seatNumber(r, pos) + " 号",
      p === r.owner ? "房主" : "",
      mine ? "我" : "",
    ]
      .filter(Boolean)
      .join(" · ");
    const move = ai
      ? action("swapBot", "换座", pos) +
        (host ? action("remove", "移除", j) : "")
      : mine || x
        ? ""
        : action("askSeat", "换座", pos);
    const kick = host && !ai && !mine ? button("kickPrompt","踢出","seat-action",`data-v="${esc(p)}"`) : "";
    const countdown = r.waitUntil && r.waitFor === p
      ? `<span id="wait-clock" role="timer" aria-label="${r.waitStart ? "开局" : "准备"}剩余秒数" data-end="${r.waitUntil}"></span>`
      : "";
    return `<div class="occupied ${mine ? "mine" : ""}">${countdown}${playerLink(p)}<div class="seat-detail"><span>${tags}</span>${p===r.owner ? "" : `<b class="seat-state ${ready(p) ? "is-ready" : ""}">${ready(p) ? "已准备" : "未准备"}</b>`}${move}${kick}</div></div>`;
  };
  const toggleReady = ready(data.me)
    ? button("unready", "取消准备", "add-bot")
    : button("ready", "准备", "ready-button");
  const controls = host
    ? button(
        "bot",
        icon("plus") + "添加 AI",
        "add-bot",
        n >= g.max ? "disabled" : "",
      ) +
      button(
        "start",
        "开始游戏",
        "begin-game",
        n < g.min || n > g.max || readyCount !== n ? "disabled" : "",
      )
    : toggleReady;
  const request =
    x?.to === here
      ? `<div>${seatNumber(r, x.from)} 号位想与你换座</div>${action("acceptSeat", "同意", x.from)}${action("cancelSeat", "拒绝", x.from)}`
      : x?.from === here
        ? `等待 ${seatNumber(r, x.to)} 号位回应 ${action("cancelSeat", "取消", x.to)}`
        : "";
  const center = `<div class="table-brand">◆　feeling　◆</div><strong>${g.name}</strong>
  <div class="capacity">${n} / ${g.max} 人${n>1 ? ` · 已准备 ${readyCount-1} / ${n-1}` : ""}${n < g.min ? " · 还差 " + (g.min - n) + " 人" : ""}</div>
  <div class="table-buttons">${controls}</div>
  <div class="seat-help">${request || (g.id === "guandan" ? plugins.guandan.roomInfo(r.series) : "")}</div>`;
  $("#board").innerHTML = table(g.max, r.seats, chair, center, "seats");
  tick();
}
function modal(title, body) {
  dialog.innerHTML = `<div class="bar"><h3>${title}</h3>${button("close", icon("x"), "plain")}</div>${body}<div class="error"></div>`;
  dialog.showModal();
}
function form(op, body, submit) {
  return `<form data-op="${op}">${body}<button class="green">${submit}</button></form>`;
}
function login(mode = "login", gated = false) {
  clearTimeout(slideTimer);
  document.body.className = "auth";
  $("header").innerHTML = portalNav(false);
  $("footer").innerHTML = "";
  window.scrollTo(0, 0);
  const reg = mode === "register",
    bind = mode === "bind";
  $("main").innerHTML = `<div class="hero"><span class="eyebrow">在线桌游</span><h1>好友入座，<br>即刻开局。</h1><p>和朋友一起玩卡波、掼蛋，也可以邀请 AI 补位。</p></div>
 <section class="login"><h2>${reg ? "注册账号" : bind ? "绑定旧账号" : "账号登录"}</h2>
 ${gated ? "<small>登录后即可创建房间、加入对局或进行人机练习。</small>" : ""}
 ${bind ? "<small>原来使用昵称登录的玩家，请验证原用户名和密码，设置固定登录账号。</small>" : ""}
 <form data-op="${mode}">
 <label>${bind ? "新登录账号" : "账号"}<div>${icon("user-round")}<input name="account" required pattern="[A-Za-z0-9]{1,32}" maxlength="32" autocomplete="username" placeholder="英文字母或数字，不区分大小写"></div></label>
 ${reg || bind ? `<label>${bind ? "原用户名" : "用户名"}<div>${icon("users")}<input name="name" required minlength="2" maxlength="16" autocomplete="nickname" placeholder="${bind ? "请输入原昵称" : "公开显示，可使用中文"}"></div></label>` : ""}
 <label>${bind ? "原密码" : "密码"}<div>${icon("lock")}<input name="password" type="password" autocomplete="${reg ? "new-password" : "current-password"}" required minlength="6" maxlength="128" placeholder="${reg ? "设置密码（至少 6 位）" : "请输入密码"}"></div></label>
 <button>${reg ? "注册并登录" : bind ? "绑定并登录" : "登录"}</button></form>
 ${reg || bind ? button("login", "已有账号？登录", "plain") : button("register", "没有账号？立即注册", "plain") + button("bind", "绑定旧账号", "plain")}
 </section>`;
}
document.addEventListener("input", e => {
  if (e.target.form?.dataset.op !== "findPlayer") return;
  const host = e.target.form.nextElementSibling;
  host.match = null;
  host.replaceChildren();
});
document.addEventListener("submit", (e) => {
  e.preventDefault();
  if (e.target.dataset.op === "findPlayer") return findPlayer(e.target);
  api(e.target.dataset.op, Object.fromEntries(new FormData(e.target)));
});
function act(a, v) {
  if (a === "close") {
    return dialog.close();
  }
  if (clubTab && (a === "home" || a === "hall")) navigateClub("");
  if (a === "home") {
    libraryActive = false;
    category = "全部";
    window.scrollTo(0, 0);
    if (current()) return toast("请先离开房间");
    filter = query = "";
    return render();
  }
  if (["login", "register", "bind"].includes(a)) return login(a);
  if (a === "club") {
    navigateClub(v);
    return render();
  }
  if (a === "ladder") return ladder(filter,data,modal,esc);
  if (!data.me && !["hall", "feature", "category", "browse", "rules"].includes(a))
    return login("login", true);
  if (a === "hall") {
    libraryActive = true;
    filter = query = "";
    render();
    return $("#library").scrollIntoView({behavior: "smooth"});
  }
  if (a === "feature") return showFeature(v);
  if (a === "category") {
    category = v;
    libraryActive = true;
    render();
    return $(".categories [aria-pressed=true]").focus({preventScroll:true});
  }
  if (a === "browse") {
    filter = v;
    query = "";
    window.scrollTo(0, 0);
    return render();
  }
  const r = current(),
    id = r?.id;
  switch (a) {
    case "view":
      depth = v === "3D";
      document.body.classList.toggle("depth", depth);
      document
        .querySelectorAll(".view-toggle button")
        .forEach((b) =>
          b.setAttribute("aria-pressed", String(b.dataset.v === v)),
        );
      localStorage.setItem("feeling.tableView", depth ? "depth" : "flat");
      return;
    case "screen":
      return document.fullscreenElement
        ? document.exitFullscreen()
        : enterScreen();
    case "player":
      return showPlayer(v.startsWith("#") ? Number(v.slice(1)) : v);
    case "addFriend":
      return api("friend", { name: v });
    case "studio":
    case "shop": return studio(dialog,data,modal,api,a==="shop");
    case "account":
      return editProfile();
    case "debug":
      if (data.localDemo)
        return modal(
          "切换调试玩家",
          '<p>每个标签页可选一个座位，不同标签页可以一起开局。</p><div class="debug-slots">' +
            Array.from({ length: 8 }, (_, j) =>
              button(
                "switch",
                "玩家 " + (j + 1),
                "outline",
                'data-v="' +
                  (j + 1) +
                  '" ' +
                  (Number(demoSlot || 1) === j + 1 ? "disabled" : ""),
              ),
            ).join("") +
            "</div>",
        );
      return;
    case "switch":
      if (data.localDemo) location.search = "?player=" + v;
      return;
    case "friends":
      return modal(
        "我的好友",
        friendSearch() + friendList(),
      );
    case "accept":
      return api(a, { name: v });
    case "practice":
      return api("practice", {game: filter});
    case "create":
      modal(
        "创建房间",
        form(
          "create",
          `<select name="game">${options()}</select><input name="title" maxlength="20" placeholder="房间名（选填）">`,
          "创建房间",
        ),
      );
      if (filter) dialog.querySelector("select").value = filter;
      return;
    case "askSeat":
    case "acceptSeat":
    case "cancelSeat":
      return api(a, { id, index: +v, name: r.players[r.seats.indexOf(+v)] });
    case "inviteList": {
      if (!r || r.view) return;
      const friends = data.friends.filter(f => f.status === "friend" && !r.players.includes(f.name));
      return modal("邀请好友", friends.map(f => `<div class="bar friend-row">
        ${portrait(f.name)}<strong>${esc(f.name)}</strong><span class="grow"></span>
        ${f.online ? "在线" : "离线"}${button("invite","邀请","green",`data-v="${esc(f.name)}"`)}</div>`).join("") || "<p>暂无可邀请的好友</p>");
    }
    case "kickPrompt":
      return modal("移出房间", `<p>确定将 ${esc(v)} 移出房间？</p>` +
        button("close","取消","plain") + button("kick","确认踢出","green",`data-v="${esc(v)}"`));
    case "invite":
    case "kick":
      return api(a,{id,name:v});
    case "declineInvite":
    case "acceptInvite":
    case "join":
      return api(a, { id: +v });
    case "rules": {
      const gameId = r?.game ?? filter;
      return modal(
        game(gameId).name + " · 游戏规则",
        '<div class="rulebook" tabindex="0">' +
          plugins[gameId].rules +
          "</div>",
      );
    }
    case "leave":
      if (r.view && !r.view.done)
        return modal(
          "确认离开？",
          "<p>本局将由 AI 接替你的座位。</p>" +
            button("confirm", "确认离开", "dark"),
        );
  }
  api(a === "confirm" ? "leave" : a, { id, index: +v });
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-a]");
  if (b) act(b.dataset.a, b.dataset.v);
});

api();
setInterval(() => api(), 1200);
