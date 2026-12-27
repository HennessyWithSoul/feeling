import { chromium } from "playwright";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync } from "node:fs";
mkdirSync("artwork", { recursive: true });

const local = process.argv.includes("--local");
const output = local ? "genshin-models/.local-cast/" : "artwork/";
const s = spawn(local ? "./feeling-local" : "./feeling", [], {
  env: {
    ...process.env,
    FEELING_LOCAL_PG: "0",
    HOST: "127.0.0.1",
    DATABASE_URL: "",
    PORT: "0",
    DB_DRIVER: "sqlite",
    DB: ":memory:",
  },
});
process.on("exit", () => s.kill());
s.stderr.pipe(process.stderr);
const url = String((await once(s.stdout, "data"))[0]).trim();
const b = await chromium.launch({ channel: "chrome" }),
  p = await b.newPage({ viewport: { width: 1366, height: 850 } });
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.on("console", (m) => {
  if (m.type() === "error") console.log(m.text());
});
p.setDefaultTimeout(5000);
const snap = async (name) => {
  await p.waitForTimeout(450);
  await p.screenshot({ path: output + name + ".png", fullPage: true });
};
try {
  await p.goto(url);
  assert.equal((await p.request.get(url+"/local-cast/1.json")).status(),local ? 200 : 404);
  if (!local) {
    await p.click("[data-a=register]");
    await p.fill("[name=account]", "test123");
    await p.fill("[name=name]", "雪夜");
    await p.fill("[name=password]", "test123");
    await p.click("form button");
  }
  await p.waitForSelector('nav [data-a=account]');
  if (local) {
    await p.click("nav [data-a=account]");
    assert.equal(await p.locator("[data-preset]").count(), 0);
    await p.click(".edit-avatar");
    await p.keyboard.press("Escape");
    await p.waitForSelector(".account-form");
    await p.click(".edit-avatar");
    await p.mouse.click(10, 10);
    await p.waitForSelector(".avatar-picker", {state:"hidden"});
    await p.click(".edit-avatar");
    const grid = await p.locator(".presets img").evaluateAll(async imgs => {
      await Promise.all(imgs.map(img => img.decode()));
      const positions = axis => new Set(imgs.map(img => img.getBoundingClientRect()[axis])).size;
      return [imgs.length, positions("x"), positions("y")];
    });
    assert.deepEqual(grid, [40, 5, 8]);
    await p.click('[data-preset="40"]');
    await p.waitForSelector('#preview img[src*="/40_"]');
    await p.click(".account-form [type=submit]");
    await p.waitForSelector('nav img[src*="/40_"]');
    await p.reload();
    await p.waitForSelector('nav img[src*="/40_"]');
  }
  await snap("club");
  await p.click('nav [data-a=account]');
  await p.click(".account-form [data-a=studio]");
  await p.waitForSelector('.mannequin[data-loaded="1"] canvas');
  assert.equal(await p.locator(".cast-grid button").count(), 20);
  for (let i = 1; i <= 20; i++) {
    await p.click('[data-model="' + i + '"]');
    await p.waitForSelector('.mannequin[data-loaded="' + i + '"] canvas');
  }
  await p.click('[data-model="3"]');
  await p.waitForSelector('.mannequin[data-loaded="3"]');
  await p.screenshot({ path: output + "cast-select.png" });
  await p.click('[data-model="11"]');
  await p.waitForSelector('.mannequin[data-loaded="11"]');
  await p.screenshot({ path: output + "cast-angel.png" });
  if (!local) {
    await p.click(".studio-top button:nth-child(2)");
    await p.waitForSelector('.mannequin[data-loaded="0"] canvas');
    await p.waitForTimeout(900);
    await p.locator(".studio").screenshot({ path: output + "dress.png" });
    await p.click('[data-part=body][data-index="1"]');
    await p.waitForTimeout(300);
    await p.locator(".studio").screenshot({ path: output + "suit.png" });
    await p.click('[data-part=body][data-index="0"]');
    assert.equal(await p.locator(".parts button:visible").count(), 10);
    await p.click('[data-group="bottom"]');
    await p.waitForTimeout(1200);
    await p.screenshot({ path: output + "salon.png" });
    await p.click('[data-zoom="7.5"]');
    await p.click("[data-wave]");
    await p.waitForTimeout(1300);
    await p.screenshot({ path: output + "wave.png" });
    await p.click('[data-group="color"]');
    await p.click('[data-part=color][data-index="4"]');
    await p.click(".studio-top button:nth-child(3)");
    await p.click('[data-group="hat"]');
    await p.click('[data-part=hat][data-index="2"]');
    await p.click('[data-zoom="3.65"]');
    await p.waitForTimeout(300);
    await p.locator(".studio").screenshot({ path: output + "shop.png" });
    await p.click(".checkout button");
    await p.waitForSelector('.studio-top b:has-text("20 金币")');
    await p.click(".checkout button");
    await p.waitForSelector("dialog", { state: "hidden" });
    await p.click('nav [data-a=account]');
    await p.click(".account-form [data-a=studio]");
  }
  await p.click('[data-model="3"]');
  await p.waitForSelector('.mannequin[data-loaded="3"]');
  await p.click(".checkout button");
  await p.waitForSelector("dialog", { state: "hidden" });
  await p.reload();
  await p.click('nav [data-a=account]');
  await p.click(".account-form [data-a=studio]");
  await p.waitForSelector('.mannequin[data-loaded="3"]');
  await p.click("dialog [data-a=close]");
  await p.click(".game-link[data-v=guandan]");
  await p.click("[data-a=ladder]");
  await p.waitForSelector(".rank-summary");
  await p.click("dialog [data-a=close]");
  await p.click(".practice-table");
  await p.click("[data-a=ready]");
  await p.click("[data-a=start]");
  await p.waitForSelector(".gd-arena canvas");
  await p.waitForSelector('.gd-arena[data-models^="3,"]:not([data-models*=",0"])');
  await p.waitForSelector(".gd-arena.dealing");
  const dealt = await p.locator(".hand button:visible").count();
  assert.ok(dealt > 0 && dealt < 27);
  assert.ok(await p.isHidden("#turn-clock"));
  await snap("guandan-deal");
  await p.reload();
  await p.waitForSelector(".gd-arena .hand");
  assert.ok(await p.locator(".hand button:visible").count() > dealt, "刷新后应继续发牌");
  await p.waitForSelector('.gd-arena[data-models^="3,"]:not([data-models*=",0"])');
  await p.waitForSelector(".gd-arena:not(.dealing)", {timeout:6000});
  assert.equal(await p.locator(".hand button:visible").count(),27);
  await p.evaluate(() => {
    window.misplacedFrames = 0;
    function inspect() {
      const seats = [...document.querySelectorAll(".gd-label")];
      if (seats.some(el => !el.style.left || !el.style.top)) window.misplacedFrames++;
      if (seats.length) requestAnimationFrame(inspect);
    }
    inspect();
  });
  const hand = p.locator(".hand button");
  const strengths = await hand.evaluateAll(buttons => buttons.map(button => {
    const n = Number(button.dataset.card) % 54;
    return n >= 52 ? n : Math.floor(n/4) || 13;
  }));
  assert.deepEqual(strengths,[...strengths].sort((a,b) => b-a));
  async function swipe(from,to) {
    const start = await hand.nth(from).boundingBox();
    const end = await hand.nth(to).boundingBox();
    await p.mouse.move(start.x+8,start.y+35);
    await p.mouse.down();
    await p.mouse.move(end.x+8,end.y+35);
    await p.mouse.up();
  }
  await swipe(1,7);
  assert.equal(await p.locator(".hand .chosen").count(),7);
  await swipe(7,1);
  assert.equal(await p.locator(".hand .chosen").count(),0);
  assert.equal(await p.locator(".game-history, #history-list").count(),0);
  await snap("guandan-3d");
  const playerHand = await p.locator(".hand").boundingBox();
  await p.click(".wide-camera");
  await p.waitForTimeout(760);
  await snap("cast-wide");
  await p.click('[data-step="1"]');
  await p.waitForTimeout(780);
  await snap("cast-orbit");
  const first = await hand.first().boundingBox();
  const last = await hand.last().boundingBox();
  assert.ok(Math.abs(first.y-last.y)<1, "全景手牌应水平排列");
  assert.deepEqual(await p.locator(".hand").boundingBox(),playerHand);
  const actions = await p.locator(".gd-actions").boundingBox();
  assert.ok(Math.abs(actions.x + actions.width/2 - p.viewportSize().width/2)<2);
  assert.ok(actions.y+actions.height < first.y-18, "按钮不能遮挡选中的手牌");
  await p.mouse.move(410, 350);
  await p.mouse.down();
  await p.mouse.move(535, 403, { steps: 6 });
  await p.mouse.up();
  await snap("guandan-drag");
  await p.setViewportSize({ width: 1024, height: 650 });
  await p.click(".reset-camera");
  await p.waitForTimeout(780);
  await p.waitForSelector("[data-camera=player]");
  await snap("guandan-mini");
  await p.waitForSelector('.gd-arena p:has-text("轮到你出牌")', {
    timeout: 18000,
  });
  const tableCanvas = await p.locator(".gd-arena canvas").elementHandle();
  assert.equal(await p.getAttribute("#turn-clock", "data-seat"), "0");
  if (await p.isEnabled("#hint")) {
    await p.click("#hint");
    assert.ok(await p.locator(".hand .chosen").count());
    await p.click("#hint");
    await snap("hint");
    await p.click("#play");
    await p.waitForSelector('[data-motion=play][data-actor="0"]');
    await p.waitForTimeout(1050);
    await p.screenshot({path: output+"landing.png"});
  } else if (await p.isEnabled("#pass")) await p.click("#pass");
  else {
    await p.locator(".hand button").first().click();
    await p.click("#play");
    await p.waitForSelector('[data-motion=play][data-actor="0"]');
    console.log("human animation");
  }
  await p.waitForSelector('[data-motion=play]:not([data-actor="0"])', {
    timeout: 18000,
  });
  await p.waitForTimeout(340);
  await p.screenshot({ path: output + "guandan-play.png" });
  assert.ok(await tableCanvas.evaluate(canvas => canvas.isConnected && canvas === document.querySelector(".gd-arena canvas")));
  assert.equal(await p.evaluate(() => window.misplacedFrames),0);
  assert.deepEqual(errors, []);
  console.log("bot animation OK");
} finally {
  await snap("last-check");
  s.kill();
  await b.close();
}
