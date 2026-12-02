import { loadImage, createCanvas } from "@napi-rs/canvas";
const [name, ymin = "52", xmin="0"] = process.argv.slice(2);
const img = await loadImage(`src/assets/sprites/${name}.png`);
const cv = createCanvas(img.width, img.height); const g = cv.getContext("2d"); g.drawImage(img, 0, 0);
const d = g.getImageData(0, 0, img.width, img.height).data;
const n = img.width / 148;
for (let f = 0; f < n; f++) {
  const pts = [];
  for (let y = +ymin; y < 100; y++) for (let x = 0; x < 148; x++) {
    const i = (y * img.width + f * 148 + x) * 4; if (d[i + 3] < 200) continue;
    const r = d[i], gg = d[i + 1], b = d[i + 2];
    if (r > 140 && r > gg * 1.15 && gg > b && r - b > 40 && x>=+xmin) pts.push([x, y]);
  }
  // rightmost cluster: take pts with x > maxx-9
  if (!pts.length) { console.log(name, f, "none"); continue; }
  const maxx = Math.max(...pts.map((p) => p[0]));
  const c = pts.filter((p) => p[0] > maxx - 8);
  const cx = c.reduce((a, p) => a + p[0], 0) / c.length, cy = c.reduce((a, p) => a + p[1], 0) / c.length;
  console.log(name, f, "maxx", maxx, "hand~", cx.toFixed(0), cy.toFixed(0), "n", pts.length);
}
