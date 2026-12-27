// Render five orthographic views for comparison.
import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  await page.route("http://atelier.local/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/") return route.fulfill({ contentType: "text/html", body: "<body></body>" });
    const body = await readFile("public" + path);
    return route.fulfill({
      contentType: path.endsWith(".js") ? "application/javascript" : "application/octet-stream",
      body,
    });
  });
  await page.goto("http://atelier.local/");
  await page.setViewportSize({ width: 1480, height: 740 });
  await page.evaluate(async () => {
    const { figure } = await import("/avatar.js"),
      T = await import("/vendor/three.module.min.js");
    const r = new T.WebGLRenderer({ antialias: true });
    r.setSize(1480, 740);
    document.body.style.margin = 0;
    document.body.append(r.domElement);
    const scene = new T.Scene();
    scene.background = new T.Color(0xe7e4f4);
    scene.add(new T.HemisphereLight(0xf1f6ff, 0xc2b5d7, 1.74));
    const key = new T.DirectionalLight(0xffefd8, 2.04);
    key.position.set(4, 8, 5);
    scene.add(key);
    const cam = new T.OrthographicCamera(-6.94, 6.94, 3.47, -3.47, 0.1, 100);
    cam.position.set(0, -0.47, 10);
    for (let i = 0; i < 5; i++) {
      const g = new T.Group();
      scene.add(g);
      g.position.x = (i - 2) * 2.65;
      const body = +(i >= 3);
      figure(
        g,
        { body, hair: [1, 1, 1, 3, 3][i], color: body ? 0 : 1, bottom: body ? 3 : 1, coat: body ? 0 : 1 },
        false,
      );
      g.rotation.y = [0, 1.52, 3.13, -0.34, 1.56][i];
    }
    r.render(scene, cam);
  });
  await page.screenshot({ path: "artwork/turntable.png" });
} finally {
  await browser.close();
}
