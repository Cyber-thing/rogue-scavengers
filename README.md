# ROGUE RIOT (Rogue Scavengers)

Киберпанк-roguelite о банде Scavenger Kingdom. React + Vite + Tailwind, пиксель-арт, **весь звук и музыка — процедурные (Web Audio)**, аудиофайлов нет.

## Запуск

```bash
npm ci
npm run dev
```

## Сборка для GitHub Pages

```bash
npx vite build --config vite.config.github-pages.ts
```

Деплой делает `.github/workflows/deploy.yml` при пуше в `main`. В Settings → Pages источник должен быть **GitHub Actions**.

> `vite.config.ts` — конфиг AI Studio (single-file, ~5 МБ одним `index.html`). Для Pages он **не** используется.

## Звук

Браузеры запускают звук только после жеста пользователя (клик / тап / клавиша). `Snd.unlock()` в `src/game/audio.ts`
вызывается на `pointerdown/up`, `touchend`, `click`, `keydown`, на возврат во вкладку и сам решает, что делать
(создать контекст, `resume()`, включить iOS-обход беззвучного режима). Переключатель звука есть в меню, хабе и забеге (клавиша `M`).

## Структура

- `src/game` — симуляция, рендер, звук; `src/ui` — React-интерфейс
- `src/assets` — **только** то, что реально импортируется в игру (WebP/PNG)
- `art-src/` — исходные большие картинки для генераторов спрайтов (`scripts/`, не попадают в сборку)
- `legacy/` — оригинальный прототип
