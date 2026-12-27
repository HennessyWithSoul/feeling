// Render the 20 local models for gallery previews and a contact sheet.
import { chromium } from "playwright";
import { readFile, writeFile } from "node:fs/promises";
const local = process.argv.includes("--local");
const folder = "genshin-models/.local-cast/";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  await page.route("http://atelier.local/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/") return route.fulfill({ contentType: "text/html", body: "<body></body>" });
    if (local && path === "/cast-names.js") return route.fulfill({contentType:"application/javascript", body:"export const localCast=true"});
    const body = await readFile(local && path.startsWith("/local-cast/") ? folder + path.slice(12) : "public" + path);
    return route.fulfill({
      contentType: path.endsWith(".js")
        ? "application/javascript"
        : path.endsWith(".jpg")
          ? "image/jpeg"
          : "application/octet-stream",
      body,
    });
  });
  await page.goto("http://atelier.local/");
  await page.setViewportSize({ width: 1000, height: 960 });
  const thumbs = await page.evaluate(async () => {
    const thumbs = [];
    const { castModel } = await import("/cast.js"),
      T = await import("/vendor/three.module.min.js");
    const r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setSize(200, 240);
    document.body.style = "margin:0;background:#b1b3cf;display:grid;grid-template-columns:repeat(5,200px)";
    const cam = new T.OrthographicCamera(-0.85, 0.85, 1.02, -1.02, 0.1, 100);
    cam.position.set(0, 0, 10);
    for (let i = 1; i <= 20; i++) {
      const scene = new T.Scene(),
        model = await castModel(i);
      scene.add(model);
      scene.add(new T.HemisphereLight(0xf1f6ff, 0xc2b5d7, 1.74));
      const key = new T.DirectionalLight(0xffefd8, 2.04);
      key.position.set(4, 8, 5);
      scene.add(key);
      cam.position.y = 0;
      cam.zoom = 1;
      cam.updateProjectionMatrix();
      r.render(scene, cam);
      const c = document.createElement("canvas");
      c.width = 200;
      c.height = 240;
      const ctx = c.getContext("2d");
      ctx.drawImage(r.domElement, 0, 0);
      ctx.font = "20px sans-serif";
      ctx.fillText(i, 6, 24);
      document.body.append(c);
      cam.zoom = 2.36;
      cam.position.y = model.userData.eyes - 0.129;
      cam.updateProjectionMatrix();
      r.render(scene, cam);
      thumbs.push(r.domElement.toDataURL("image/webp", 0.91).split(",")[1]);
      (await import("/models.js")).discardCast(model);
    }
    return thumbs;
  });
  for (const [i, body] of thumbs.entries())
    await writeFile((local ? folder : "public/cast/") + (i + 1) + ".webp", Buffer.from(body, "base64"));
  await page.screenshot({ path: local ? folder+"check.png" : "artwork/cast-check.png" });
} finally {
  await browser.close();
}
