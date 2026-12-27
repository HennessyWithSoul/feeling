// Typeset compact indices around the pip and joker artwork from deck/SOURCE.txt.
// Run from the repository root with node scripts/guandan-faces.mjs.
import { chromium } from "playwright";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const base = "public/games/guandan/";
const png = async id => "data:image/png;base64," + (await readFile(base+"deck/"+id+".png")).toString("base64");
const browser = await chromium.launch({channel:"chrome"});
try {
  const page = await browser.newPage();
  await mkdir(base+"faces",{recursive:true});
  const faces = await page.evaluate(async sources => {
    const sprites = await Promise.all(sources.map(async src => {
      const image = new Image();
      image.src = src;
      await image.decode();
      return image;
    }));
    const canvas = document.createElement("canvas");
    canvas.width = 300;
    canvas.height = 410;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.textAlign = "center";
    const paper = ctx.createLinearGradient(0,0,30,410);
    paper.addColorStop(0,"#fffefd");
    paper.addColorStop(1,"#ece9ea");
    return Array.from({length:54},(_,id)=>{
      ctx.clearRect(0,0,300,410);
      ctx.beginPath();
      ctx.roundRect(2,2,296,406,15);
      ctx.fillStyle = paper;
      ctx.fill();
      ctx.strokeStyle = "#c4bcc0";
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = id%2 ? "#cf131c" : "#171627";
      if (id>=52) {
        ctx.font = "bold 83px 'Times New Roman',serif";
        [..."JOKER"].forEach((c,i)=>ctx.fillText(c,51,78+i*74,78));
        ctx.globalCompositeOperation = "multiply";
        ctx.drawImage(sprites[id-48],57,128,251,254,139,239,147,149);
      } else {
        const rank = "2 3 4 5 6 7 8 9 10 J Q K A".split(" ")[Math.floor(id/4)];
        ctx.font = "bold 132px 'Times New Roman',serif";
        ctx.fillText(rank,54,110,88);
        ctx.globalCompositeOperation = "multiply";
        const pip = sprites[id%4];
        ctx.drawImage(pip,124,54,116,126,16,124,77,84);
        ctx.drawImage(pip,124,54,116,126,151,247,134,145);
        if (id === 1) {
          ctx.fillStyle = "#b22515";
          ctx.font = "bold 52px sans-serif";
          ctx.fillText("配",54,269);
        }
      }
      ctx.globalCompositeOperation = "source-over";
      return canvas.toDataURL("image/webp",.97).split(",")[1];
    });
  },await Promise.all([0,1,2,3,52,53].map(png)));
  for (const [id,bytes] of faces.entries()) await writeFile(base+"faces/"+id+".webp",Buffer.from(bytes,"base64"));
} finally {
  await browser.close();
}
