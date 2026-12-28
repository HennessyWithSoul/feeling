import { chromium } from "playwright";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
const server = spawn("./feeling", [], {
  env: {
    ...process.env,
    HOST: "127.0.0.1",
    DB_DRIVER: process.env.TEST_POSTGRES ? "postgres" : "sqlite",
    DATABASE_URL: process.env.TEST_POSTGRES || "",
    DB: ":memory:",
    PORT: "0",
  },
});
process.on("exit", () => server.kill());
const url = String((await once(server.stdout, "data"))[0]).trim();
const b = await chromium.launch({ channel: "chrome", headless: true });
try {
  const a = await b.newPage(),
    c = await b.newPage();
  const click = (p, s) =>
    p.getByText(s, { exact: true }).first().click({ timeout: 4500 });
  const switchGame = async (p, id) => {
    assert.equal(await p.locator(".scene-nav select").count(), 0);
    await click(p, "全部游戏");
    await p.click(`.game-link[data-v="${id}"]`);
    await p.waitForSelector(`.game-scene[data-game="${id}"]`);
  };
  for (const [p, name, account] of [
    [a, "测试甲", "Alice01"],
    [c, "测试乙", "Bob02"],
  ]) {
    p.setDefaultTimeout(5500);
    p.on("pageerror", (e) => console.log(e));
    await p.goto(url);
    await p.waitForSelector(".home .launch");
    await p.click('.game-link[data-v="cabo"]');
    await click(p, "游戏规则");
    await p.click("dialog [data-a=close]");
    assert.equal(await p.locator(".room-entry").count(), 0);
    await p.click(name === "测试甲" ? '[data-a="create"]' : '[data-a="practice"]');
    await p.waitForSelector('form[data-op="login"]');
    assert.equal(await p.locator(".table").count(), 0);

    await click(p, "没有账号？立即注册");
    await p.fill("[name=account]", account);
    await p.fill("[name=name]", name);
    await p.fill("[name=password]", "123456");
    await click(p, "注册并登录");
    await p.waitForSelector("[data-a=account]");
    assert.equal(await p.getAttribute(".game-scene", "data-game"), "cabo");
    await p.click("[data-a=ladder]");
    await p.waitForSelector(".rank-summary");
    assert.deepEqual(await p.locator(".rank-summary b").allTextContents(), ["未上榜", "0", "0", "0"]);
    await p.click("dialog [data-a=close]");
    await p.click("nav [data-a=home]");
  }
  await a.setViewportSize({ width: 1024, height: 650 });
  await a.locator("nav [data-a=account]").click();
  await click(a, "退出登录");
  await a.click('nav [data-a="login"]');
  await a.waitForSelector('form[data-op="login"]');
  const brand = await a.locator(".hero").boundingBox(),
    box = await a.locator(".login").boundingBox();
  assert.ok(brand.x + brand.width < box.x);
  await a.fill("[name=account]", "alice01");
  await a.fill("[name=password]", "123456");
  await a.click('form[data-op="login"] button');
  await a.waitForSelector(".home .launch");
  assert.equal(
    await a.locator("[data-a=guide],[data-a=rules],[data-a=create]").count(),
    0,
  );
  async function checkRules(name) {
    await click(a, "游戏规则");
    const text = await a.locator("dialog[open]").innerText();
    assert.ok(text.includes(name + " · 游戏规则"));
    assert.ok(text.includes(name === "卡波" ? "王炸优先" : "头游决定哪队赢"));
    assert.ok(!text.includes(name === "卡波" ? "头游决定哪队赢" : "王炸优先"));
    await a.click("dialog [data-a=close]");
  }
  if (process.env.SCREEN) {
    await a.waitForLoadState("networkidle");
    await a.screenshot({ path: "/tmp/ink.png" });
  }
  await a.click('[data-a=club][data-v="好友"]');
  await a.waitForSelector(".friends-page");
  await a.fill("[name=name]", "测试乙");
  await click(a, "查找用户");
  await a.waitForSelector(".friend-result [data-a=addFriend]");
  assert.equal(await a.locator(".friend-row").count(), 0);
  await click(a, "发送好友申请");
  await a.waitForSelector('.friend-result :text-is("已申请")');
  await c.waitForSelector(".alert");
  await c.click('[data-a=club][data-v="好友"]');
  await c.waitForSelector(".friends-page");
  await click(c, "接受");
  for (const p of [a, c]) {
    await p.click('nav [data-a=hall]');
    await click(p, "社交推理");
    assert.ok(await p.isVisible(".empty-category"));
    await click(p, "单人冒险");
    assert.ok(await p.isVisible(".empty-category"));
    await click(p, "策略卡牌");
    assert.equal(await p.locator(".game-link").count(), 2);
    await p.click('.game-link[data-v="guandan"]');
  }
  await checkRules("掼蛋");
  await switchGame(a, "cabo");
  await checkRules("卡波");
  await click(a, "创建房间");
  await a.click("dialog form button");
  await a.waitForSelector("[data-a=start]");
  await checkRules("卡波");
  assert.ok(await a.isDisabled("[data-a=start]"));
  await switchGame(c, "cabo");
  await click(a, "邀请好友");
  await a.click('[data-a=invite]');
  await click(c, "接受邀请");
  await a.waitForSelector('.seats:has-text("测试乙")');
  assert.equal(await a.locator("[data-a=ready]").count(),0);
  assert.ok(await a.isDisabled("[data-a=start]"));
  await c.click("[data-a=ready]");
  await a.waitForSelector(".occupied.mine #wait-clock");
  await click(a, "开始游戏");
  for (const p of [a, c]) {
    await p.waitForSelector(".cb");
    assert.deepEqual((await p.locator(".cbseat .who > span:last-child").allTextContents()).map(x => x.trim().split(" · ")[0]).sort(), ["1","2"]);
    assert.equal(await p.evaluate(() => !!document.fullscreenElement), false);
    await p.waitForSelector(".felt #turn-clock");
    await p.waitForSelector(".felt [data-op=ready]");
    await p.waitForSelector('.rail[data-side="0"] .self');
    assert.ok(await p.isVisible(".lake-stage"));
    const hand = await p.locator(".self .cbhand").boundingBox();
    const opposite = await p.locator(".others .cbhand").boundingBox();
    const middle = p.viewportSize().width / 2;
    assert.ok(Math.abs(hand.x + hand.width/2 - middle) < 2);
    assert.ok(Math.abs(opposite.x + opposite.width/2 - middle) < 2);
    assert.ok(hand.y > p.viewportSize().height / 2);
    assert.equal(await p.locator("#tilt, .view-toggle").count(), 0);
    assert.equal(await p.locator(".piles .stack").count(), 2);
    await p.click(".game-history button");
    assert.ok(await p.isHidden("#history-list"));
    await p.click(".game-history button");
    assert.ok(await p.isVisible("#history-list"));
    assert.equal(await p.locator(".self .back").count(), 2);
    assert.equal(await p.locator(".others .back").count(), 4);
    await p.locator('.others [data-slot="2"]').hover();
    assert.match(await p.innerText(".slot-tip"), / · 第 3 号牌$/);
    await p.mouse.move(20, 20);
    assert.equal(await p.locator(".slot-tip").count(), 0);
    await click(p, "记好了");
  }
  await a.waitForSelector("[data-op=call]");
  assert.ok(await a.isDisabled('.self [data-slot="0"]'));
  assert.equal(await a.locator(".stack .tile:enabled").count(), 2);
  await checkRules("卡波");
  await a.click("nav [data-a=account]");
  await a.fill(".account-form [name=name]", "测试乙");
  await click(a, "保存资料");
  await a.waitForSelector('.error:has-text("已被使用")');
  await a.fill(".account-form [name=name]", "测试甲改");
  await a.fill(".account-form [name=bio]", "爱玩卡波 <3");
  assert.equal(await a.locator("input[type=file]").count(), 0);
  assert.equal(await a.locator("[data-preset]").count(), 0);
  await click(a, "保存资料");
  await c.click('.others .who[data-v="测试甲改"]');
  await c.waitForSelector(
    '.player-card:has-text("爱玩卡波 <3")',
  );
  assert.deepEqual(await c.locator(".player-card > *").allTextContents(), ["测", "测试甲改", "爱玩卡波 <3"]);
  await c.click("dialog [data-a=close]");
  await a.click("nav [data-a=account]");
  assert.equal((await a.request.get(url+"/avatars/bangdream/manifest.json")).status(),404);
  await a.click("dialog [data-a=close]");
  await a.click("nav [data-a=account]");
  await click(a, "退出登录");
  await a.click('nav [data-a="login"]');
  await a.fill("[name=account]", "Alice01");
  await a.fill("[name=password]", "123456");
  await a.click('form[data-op="login"] button');
  await a.waitForSelector(".self .who");
  await a.reload();
  await a.waitForSelector('nav:has-text("测试甲改")');
  assert.equal(await a.locator("#board").evaluate(el => getComputedStyle(el).getPropertyValue("--pitch").trim()), "40deg");
  if (process.env.SCREEN) await a.screenshot({ path: "/tmp/cb.png" });
  // Exchange the only discard twice, returning the turn to the first player.
  for (const p of [a, c]) {
    await p.click('[data-op="top"]');
    const discard = p.locator(".piles .stack:nth-child(2)");
    await discard.locator(".gap").waitFor();
    await p.click('[data-op="exchange"]');
    await p.click('.self [data-slot="0"]');
    await p.click('[data-op="replace"]');
    await discard.locator(".front").waitFor();
    const cards = discard.locator(".pile-cards");
    assert.equal(await cards.evaluate(el => getComputedStyle(el, "::before").content), "none");
    await cards.evaluate(el => Promise.all(el.getAnimations().map(anim => anim.finished)));
    assert.equal(await cards.evaluate(el => getComputedStyle(el).opacity), "1");
  }
  await click(a, "喊卡波");
  await c.waitForSelector('[data-op="draw"]');
  const pilePositions = () => c.locator(".piles .stack .tile").evaluateAll(cards =>
    cards.map(card => card.getBoundingClientRect().toJSON()));
  const beforeDraw = await pilePositions();
  await c.click('[data-op="draw"]');
  await c.waitForSelector(".piles .stack + .stack + .pending-card");
  assert.deepEqual(await pilePositions(), beforeDraw);
  for (const p of [a, c]) {
    await p.waitForSelector('[data-player="0"] .call-bubble');
    assert.equal(await p.textContent(".call-bubble"), "CABO!");
    assert.equal(await p.locator(".caller-cat img").count(), 1);
  }
  if (process.env.SCREEN) await a.screenshot({ path: "artwork/cabo-call.png" });
  await a.waitForTimeout(5200);
  for (const p of [a, c]) {
    assert.ok(await p.isVisible('[data-player="0"] .call-bubble'));
    assert.match(await p.textContent(".last-lap"), /测试甲改 喊了卡波 · 最后一轮/);
    assert.match(await p.textContent(".cbtitle"), /牌堆剩余/);
    assert.ok(await p.isVisible(".caller-cat"));
  }
  await c.reload();
  assert.ok(await c.waitForSelector(".caller-cat"));
  if (process.env.SCREEN) await a.screenshot({ path: "artwork/cabo-after-call.png" });
  assert.ok(await c.isVisible(".call-bubble"));
  await click(c, "直接弃掉");
  for (const p of [a, c]) {
    await p.waitForSelector(".cb table");
    assert.equal(await p.locator(".reward, #return-clock").count(), 0);
    assert.equal(await p.locator(".cbhand .front").count(), 8);
    assert.equal(await p.locator(".cbhand .back").count(), 0);
    const toggle = p.locator(".score-heading .score-toggle");
    await p.locator(".cb-score").evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
    const position = await toggle.boundingBox();
    await toggle.click();
    assert.ok(await p.isHidden(".score-list"));
    assert.deepEqual(await toggle.boundingBox(), position);
    await p.click(".score-toggle");
    await click(p, "准备下一局");
  }
  await a.waitForSelector('.cbtitle:has-text("第 2 局")');
  assert.equal(await a.locator(".caller-cat, .call-bubble").count(), 0);
  assert.match(await a.textContent("#history-list"), /喊了卡波/);
  await click(c, "离开房间");
  await click(c, "确认离开");
  await click(a, "离开房间");
  await click(a, "确认离开");
  if (process.env.CABO_AI_URL) {
    await click(a, "人机练习");
    await click(a, "开始游戏");
    await click(a, "记好了");
    await click(a, "喊卡波");
    await a.waitForSelector('small:has-text("AI v7")', { timeout: 15000 });
    await a.waitForSelector(".cb table", { timeout: 35000 });
    await click(a, "离开房间");
    await click(a, "确认离开");
  }
  for (const p of [a, c]) await switchGame(p, "guandan");
  await click(a, "创建房间");
  await a.click("form button");
  await a.waitForSelector("[data-a=start]");
  assert.ok(await a.isDisabled("[data-a=start]"));
  await click(c, "加入房间");
  await a.waitForSelector('.seats:has-text("测试乙")');
  await checkRules("掼蛋");
  await click(a, "添加 AI");
  await a.waitForSelector('.seats:has-text("AI 1")');
  await click(a, "添加 AI");
  assert.equal(await a.locator("[data-a=ready]").count(),0);
  assert.ok(await a.isDisabled("[data-a=start]"));
  await c.click("[data-a=ready]");
  await a.waitForSelector(".occupied.mine #wait-clock");
  await click(a, "开始游戏");
  for (const p of [a, c]) {
    await p.waitForSelector(".hand");
    if (p === a) await checkRules("掼蛋");
    await p.reload();
    await p.waitForSelector(".hand");
    await p.waitForSelector(".felt #turn-clock");
    await p.waitForSelector(".felt #play");
    assert.equal(await p.locator(".hand button").count(), 27);
  }
  await c.click('.players .who[data-v="测试甲改"]');
  await c.waitForSelector('.player-card:has-text("爱玩卡波 <3")');
  await c.click("dialog [data-a=close]");
  await click(c, "离开房间");
  await click(c, "确认离开");
  await click(c, "人机练习");
  await click(c, "开始游戏");
  await c.waitForSelector(".hand");
  await c.waitForSelector("#board p:has-text('轮到你出牌')", {
    timeout: 18000,
  });
  if (await c.isEnabled("#pass")) await c.click("#pass");
  else {
    await c.locator(".hand button").first().click({ position: { x: 8, y: 32 } });
    await c.click("#play");
  }
  await c.waitForSelector("#board p:has-text('等待')");
  console.log("ok");
} finally {
  server.kill();
  await b.close();
}
