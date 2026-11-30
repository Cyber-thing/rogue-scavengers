import { loadImage, createCanvas } from "@napi-rs/canvas";
const [name, f, ...pts] = process.argv.slice(2);
const img = await loadImage(`src/assets/sprites/${name}.png`);
const cv = createCanvas(img.width, img.height); const g = cv.getContext("2d"); g.drawImage(img, 0, 0);
for (const p of pts) { const [x, y] = p.split(",").map(Number); const d = g.getImageData(+f * 148 + x, y, 1, 1).data; console.log(p, [...d].join(",")); }
