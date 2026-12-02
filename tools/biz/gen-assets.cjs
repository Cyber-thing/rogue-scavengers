const fs = require('fs');
const meta = JSON.parse(fs.readFileSync('/tmp/work/glowmeta.json'));
const imp = [], out = [];
const lines = [];
imp.push(...[1,2,3,4].map(i => `import s${i} from "../../assets/biz/s${i}.webp";`));
for (const L of [1,2,3,4]) {
  const m = meta.levels[L];
  const layers = m.layers.map(l => { const v = `g${L}_${l.kind}`; imp.push(`import ${v} from "../../assets/biz/${l.file}";`); return `{ src: ${v}, kind: "${l.kind}" }`; });
  const signs = m.signs.map((s, k) => { const v = `g${L}_sign${k}`; imp.push(`import ${v} from "../../assets/biz/${s.file}";`); return `{ src: ${v}, zone: "${s.zone}", tone: "${s.tone}", x: ${s.x}, y: ${s.y}, w: ${s.w}, h: ${s.h} }`; });
  // убираем мелкие лампы, которые уже входят в запечённые слои вывесок
  const lamps = m.lamps.filter(([x, y]) => !m.signs.some(s => x > s.x + 70 && x < s.x + s.w - 70 && y > s.y + 70 && y < s.y + s.h - 70));
  lines.push(`  ${L - 1}: {\n    layers: [${layers.join(', ')}],\n    signs: [${signs.join(',\n      ')}],\n    lamps: ${JSON.stringify(lamps)},\n  },`);
}
const src = `/* ======================================================================
   АССЕТЫ УЛИЦЫ БИЗНЕСОВ (сгенерировано tools/bake-biz-glow — см. README внутри папки assets/biz).
   • BIZ_IMG[lv]  — картинка улицы для уровня здания 0..3 (s1…s4);
   • GLOW[lv]     — свечение, запечённое с этой картинки:
       layers — мягкие слои «bloom» (тёплый / красный неон / холодные экраны), накладываются режимом screen;
       signs  — отдельные слои для каждой вывески (мигают независимо, как неон в хабе);
       lamps  — мелкие лампочки [x, y, размер, тон] — рисуются на canvas и мерцают поодиночке;
   • maskUrl()    — мягкая маска шва между соседними зданиями (подобрана под пару уровней).
   ====================================================================== */
import type { BizId } from "./bizStreet";
${imp.join('\n')}

export const BIZ_IMG: string[] = [s1, s2, s3, s4];

export interface GlowLayerDef { src: string; kind: "warm" | "red" | "cool" }
export interface GlowSignDef { src: string; zone: BizId; tone: "red" | "amber" | "cool"; x: number; y: number; w: number; h: number }
export interface GlowSet {
  layers: GlowLayerDef[];
  signs: GlowSignDef[];
  /** [x, y, размер(px), тон: 0 тёплый · 1 красный · 2 холодный] в координатах картинки 1979×794 */
  lamps: number[][];
}

export const GLOW: Record<number, GlowSet> = {
${lines.join('\n')}
};

const MK = import.meta.glob("../../assets/biz/mk/*.png", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const mk = (name: string) => MK[\`../../assets/biz/mk/\${name}.png\`];

/** Маска слоя «правого» здания на шве: b=1 — Обнал|Клиника, b=2 — Клиника|Скупка, b=3 — Скупка|Бар. lvA/lvB — уровни 0..3 */
export function maskUrl(b: 1 | 2 | 3, lvA: number, lvB: number): string {
  return b === 3 ? mk("m3") : mk(\`m\${b}_\${lvA + 1}\${lvB + 1}\`);
}
`;
fs.writeFileSync('/home/user/sandbox/src/game/art/bizAssets.ts', src);
console.log(src.split('\n').length, 'lines;', Object.values(meta.levels).map(l => l.lamps.length).join(','));
