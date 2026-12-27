// Bake the same neutral facial expressions and UV paints used by the browser.
import { chromium } from "playwright";
import { readFile, writeFile } from "node:fs/promises";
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
  for (const body of [0, 1]) {
    const textures = await page.evaluate(async (body) => {
      const { figure } = await import("/avatar.js");
      const T = await import("/vendor/three.module.min.js");
      const root = new T.Group();
      figure(
        root,
        { body, hair: body ? 3 : 1, color: body ? 0 : 1, coat: body ? 0 : 1, bottom: body ? 3 : 1 },
        false,
      );
      const painted = {};
      root.traverse((mesh) => {
        if (mesh.material?.map) painted[mesh.material.name] = mesh.material.map.image.toDataURL().split(",")[1];
      });
      return painted;
    }, body);
    for (const [name, png] of Object.entries(textures))
      await writeFile("artwork/models/" + body + "-" + name + ".png", Buffer.from(png, "base64"));
  }
} finally {
  await browser.close();
}
