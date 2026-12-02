# Frontend — Vue 3 приложение

SPA «Рецепты и заметки» на Vue 3 и TypeScript, собранная Vite. Работает как PWA:
сборка отдаётся nginx, который проксирует `/api` на бэкенд.

Реализован раздел **рецептов**: список с категориями, поиском, пагинацией и
избранным, карточка, формы создания/редактирования. Раздел **заметок**
(`/notes`) — заготовка: страница рендерит пустую таблицу-«Дневник», store и
запросы к API для заметок отсутствуют.

## Технологии

- Vue 3 (`<script setup>`), TypeScript ~5.9
- Vite 7 (`@vitejs/plugin-vue`, `vite-plugin-vue-devtools`)
- Pinia 3 — состояние
- Vue Router 4 — маршруты (история: `createWebHistory`)
- `vite-plugin-pwa` — манифест и service worker
- ESLint 9 + `@stylistic/eslint-plugin` + `eslint-plugin-vue`, `vue-tsc`
- Node.js `^20.19.0 || >=22.12.0`

## Структура

```
frontend/
├── index.html               # разметка входа, фавиконы
├── vite.config.ts           # плагины, PWA-манифест, прокси /api, сборка
├── eslint.config.mjs        # конфиг ESLint (flat config)
├── package.json             # скрипты и зависимости
├── tsconfig.json / tsconfig.app.json / tsconfig.node.json
├── nginx.conf               # раздача dist + proxy /api → http://backend:5002
├── Dockerfile               # prod: npm ci → vite build → nginx-unprivileged
├── Dockerfile.dev           # dev: vite dev-server на 5173
├── PWA_SETUP.md             # генерация иконок и настройка PWA
├── scripts/generate-icons.js# генерация PNG-иконок из favicon.svg
├── public/                  # статика, копируется в dist как есть
└── src/
    ├── main.ts              # createApp + pinia + router, заголовок вкладки
    ├── App.vue              # корневой компонент: CommonHeader + <RouterView> с transition
    ├── router.ts            # список маршрутов и routeTitles
    ├── views/               # HomeView, RecipesView, RecipeView,
    │                        # RecipeCreateView, RecipeUpdateView, NotesView
    ├── components/
    │   ├── recipes/         # RecipeCard, RecipesList, RecipeForm, RecipeLayout,
    │   │                    # RecipeSearch, RecipesCategories
    │   ├── category/        # CategorySelect, CategoryCreate, CategoryManage,
    │   │                    # CategoryAction, CategoryButton
    │   ├── common/          # CommonHeader, CommonFooter, CommonHero, CommonCardCategory,
    │   │                    # CommonButton, CommonConfirmDialog, CommonError, CommonFavoriteBtn
    │   ├── transition/      # TransitionDropdown
    │   └── icons/           # SVG-иконки как компоненты
    ├── stores/
    │   ├── recipes.ts       # список/карточка, фильтры, пагинация, избранное, загрузка файла
    │   └── categories.ts    # получение, создание, переименование, удаление
    ├── utils/
    │   ├── apiUrls.ts       # baseURL = import.meta.env.VITE_API_BASE_URL + пути
    │   ├── recipesHelpers.ts
    │   ├── commonData.ts
    │   └── recipesData.js
    ├── @types/              # recipe.d.ts, category.d.ts, common.d.ts
    ├── assets/
    │   ├── styles/          # main.css, base.css, reset.css
    │   └── icons/
    └── composables/         # пока пусто
```

Алиас `@` настроен на `src/` (`resolve.alias` в `vite.config.ts`).

## Скрипты

```bash
npm install          # установка зависимостей
npm run dev          # dev-server Vite на :5173 с --host и hot reload
npm run build        # vue-tsc -b (проверка типов) + vite build → dist/
npm run preview      # раздать собранную версию на :8081
npm run lint         # eslint . --fix
npm run generate-icons  # PNG-иконки PWA из public/favicon.svg (нужен sharp)
```

## Конфигурация

Файл `.env.example` показывает переменные, влияющие на фронтенд:

| Переменная | Значение | Назначение |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `/api` в Docker | база URL API, подставляется в `src/utils/apiUrls.ts` |
| `API_PROXY_TARGET` | `http://backend:5002` | адрес бэкенда для прокси Vite dev-server |
| `VITE_APP_FAVICON_PATH` | `/favicon.svg` | фавикон, подменяется при сборке (плагин `faviconPlugin`) |

В браузере используется только относительный `/api`, поэтому адрес бэкенда
клиенту не известен: в prod его проксирует nginx, в dev — Vite.

## Запуск

### Через Docker (из корня проекта)
```bash
docker compose -f compose.dev.yaml --env-file .env.dev up frontend --watch   # dev
docker compose --env-file .env.prod up -d --build frontend                   # prod
```
Dev-сервер доступен на http://localhost:5173, prod-сборка через nginx — на
http://localhost:8080.

### Локально
```bash
npm install
API_PROXY_TARGET=http://127.0.0.1:5002 npm run dev
```
Без `API_PROXY_TARGET` прокси целится в `http://backend:5002` — имя из
compose-сети, которое вне Docker не разрешится. Бэкенд должен быть запущен на 5002
(см. `backend/README.md`).

### Проверка сборки
```bash
npm run build
npm run preview   # http://localhost:8081
```
PWA в `preview` работает, а в `npm run dev` service worker отключён
(`VitePWA({ devOptions: { enabled: false } })`).

## Обращение к API

Пути собраны в `src/utils/apiUrls.ts`:

```ts
export const baseURL = import.meta.env.VITE_API_BASE_URL
export const apiUrls = {
  categories: `${baseURL}/categories`,
  recipes:    `${baseURL}/recipes`,
  recipe:     `${baseURL}/recipe`,
  recipeFile: `${baseURL}/recipe/file`,
  filePath:   `${baseURL}/static/uploads`,
}
```

Все запросы — это `fetch` внутри Pinia-stores, компонентовых хуков для API нет.
Соответствие методов и эндпоинтов описано в `backend/README.md`.

## Маршруты

| Путь | Name | Компонент |
| --- | --- | --- |
| `/` | `home` | `HomeView.vue` — две карточки разделов |
| `/recipes` | `recipes` | `RecipesView.vue` |
| `/recipes/create` | `recipe-create` | `RecipeCreateView.vue` |
| `/recipes/:id/edit` | `recipe-update` | `RecipeUpdateView.vue` |
| `/recipes/:id` | `recipe` | `RecipeView.vue` |
| `/notes` | `notes` | `NotesView.vue` (заготовка) |

`router.ts` экспортирует массив `routes` и `setDocumentTitle()`, которая
устанавливает заголовок вкладки через `router.beforeEach` в `main.ts`.
Для корректной работы истории при перезагрузке вложенных путей nginx отдаёт `index.html`
(`try_files $uri $uri/ /index.html` в `nginx.conf`).

## PWA

Манифест и service worker генерирует `vite-plugin-pwa` (конфиг в `vite.config.ts`):
имя «Рецепты и заметки», `display: standalone`, `theme_color: #f38d49`,
иконки 192×192 и 512×512 (+ maskable), кэширование ассетов и `NetworkFirst`
для API. Подробности и генерация иконок — в [PWA_SETUP.md](PWA_SETUP.md).

## Замечания по коду

- `src/composables/` и `src/utils/recipesData.js` — наследие предыдущих версий;
  актуальная логика данных находится в `src/stores/`.
- В `views/NotesView.vue` есть разметка таблицы без данных — это точка старта
  для раздела заметок.
