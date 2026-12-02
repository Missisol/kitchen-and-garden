# Docker

Проект запускается двумя независимыми Docker Compose стеками:

| | prod | dev |
| --- | --- | --- |
| Файл | `compose.yaml` | `compose.dev.yaml` |
| Env-файл | `.env.prod` | `.env.dev` |
| Скрипт запуска | `./boot.sh` | `./dev.sh` |
| Project name | `recipes-and-notes` | `recipes-and-notes-dev` |
| Backend образ | `backend/Dockerfile` (Gunicorn) | `backend/Dockerfile.dev` (`flask run --reload`) |
| Frontend образ | `frontend/Dockerfile` (сборка + nginx) | `frontend/Dockerfile.dev` (Vite dev-server) |
| Frontend на хосте | http://localhost:8080 | http://localhost:5173 |
| Backend API на хосте | http://localhost:5002 | http://localhost:5002 |

Имена контейнеров различаются (`backend`/`frontend` и `backend-dev`/`frontend-dev`),
а порты хоста задаются переменными, поэтому оба стека могут работать одновременно —
нужно только развести `*_HOST_PORT` в env-файлах.

## Требования

- Docker Engine и плагин `docker compose` (Compose Watch используется в dev-стеке);
- Node.js **не нужен** на хосте: зависимости ставятся внутрь образа;
- для разработки без Docker — Node.js `^20.19.0 || >=22.12.0`.

## Подготовка конфигурации

Файлы `.env.dev` и `.env.prod` в репозиторий не входят, их нужно создать из примеров:

```bash
cp .env-prod.example .env.prod
cp .env-dev.example  .env.dev
```

Что обязательно указать в обоих файлах:

```
UPLOAD_FOLDER=/absolute/path/to/uploads
DATABASE_URL=sqlite:////absolute/path/to/app.db
DB_PATH=/absolute/path/to/app.db
```

Плюс `SECRET_KEY` в `.env.prod`.

**Важно про пути.** `DB_PATH` и `UPLOAD_FOLDER` монтируются в контейнер как есть —
`- ${DB_PATH}:${DB_PATH}`. Путь должен существовать на хосте и одинаково выглядеть
внутри контейнера, иначе SQLite не сможет создать файл БД. Для SQLite в
`DATABASE_URL` нужно четыре слэша: `sqlite:////data/app.db`.

`docker compose` читает только один `--env-file` для интерполяции, поэтому
`.env.dev` передаётся для dev-стека, а `.env.prod` — для prod.

## Prod-стек

```bash
./boot.sh
# эквивалент:
docker compose --env-file .env.prod up -d --build
```

Что происходит при старте:

1. `frontend` собирается в многостадийном образе: `npm ci` → `npm run build` →
   готовый `dist/` копируется в `nginxinc/nginx-unprivileged`;
2. `backend` собирается на `python:3.11-slim`, зависимости ставятся из
   `requirements.txt`, отдельно доустанавливается `gunicorn`;
3. при старте бэкенда `backend/boot.sh` выполняет `flask db upgrade`, затем
   запускает `gunicorn -b :5002`;
4. nginx в контейнере фронтенда раздаёт статику и проксирует `/api` на
   `http://backend:5002` (`frontend/nginx.conf`).

Проверка:

```bash
docker compose --env-file .env.prod ps          # backend должен быть healthy
curl http://localhost:5002/categories
```

### Пересборка

```bash
docker compose --env-file .env.prod up -d --build          # оба образа
docker compose --env-file .env.prod up -d --build frontend # только фронтенд
docker compose --env-file .env.prod restart backend        # без пересборки
```

Исходники бэкенда в prod **не** монтируются как volume (в отличие от dev), поэтому
любые изменения кода требуют `--build`.

## Dev-стек

```bash
./dev.sh
# эквивалент:
docker compose -f compose.dev.yaml --env-file .env.dev up --watch
```

Горячая перезагрузка устроена по-разному для двух сервисов:

- **backend** — каталог `./backend` смонтирован в `/app`, образ запускает
  `flask run --host=0.0.0.0 --port=5002 --reload`, изменения применяются сами;
  `__pycache__` исключён отдельным anonymous-томом;
- **frontend** — `./frontend` смонтирован в `/app`, работает `npm run dev`
  (Vite на 5173). Compose Watch (`develop.watch`) синхронит изменённые файлы, а при
  изменении `package.json` / `package-lock.json` пересобирает образ, чтобы заново
  выполнить `npm ci`.

`env_file: .env.dev` подключён к сервису `frontend`, поэтому `VITE_API_BASE_URL` и
`API_PROXY_TARGET` приходят в контейнер из файла; интерполяция из оболочки намеренно
не используется, чтобы экспортированная переменная не подменила адрес API.

Если Compose Watch недоступен, достаточно запустить без `--watch` — монтирования
томов всё равно дают hot reload:

```bash
docker compose -f compose.dev.yaml --env-file .env.dev up
```

### Пересоздание контейнеров

```bash
docker compose -f compose.dev.yaml --env-file .env.dev up -d --force-recreate frontend
docker compose -f compose.dev.yaml --env-file .env.dev down --volumes   # с удалением томов
```

`down --volumes` удаляет anonymous-томы (`/app/node_modules`, `__pycache__`);
файлы БД и загрузок лежат в bind-томах на хосте и остаются на месте.

## Полезные команды

```bash
# логи
docker compose --env-file .env.prod logs -f
docker compose --env-file .env.prod logs -f backend
docker compose -f compose.dev.yaml --env-file .env.dev logs -f frontend

# состояние и конфигурация
docker compose --env-file .env.prod ps
docker compose -f compose.dev.yaml --env-file .env.dev config   # проверить интерполяцию

# остановка
docker compose --env-file .env.prod down
docker compose -f compose.dev.yaml --env-file .env.dev down

# шелл в контейнере
docker compose --env-file .env.prod exec backend bash
docker compose -f compose.dev.yaml --env-file .env.dev exec frontend sh
```

Flask-команды внутри контейнера бэкенда:

```bash
docker compose -f compose.dev.yaml --env-file .env.dev exec backend flask db migrate -m "message"
docker compose -f compose.dev.yaml --env-file .env.dev exec backend flask db upgrade
docker compose -f compose.dev.yaml --env-file .env.dev exec backend flask shell
```

После генерации миграции её нужно закоммитить в `backend/migrations/` и пересобрать
prod-образ, чтобы она применилась при следующем `flask db upgrade`.

npm-команды внутри контейнера фронтенда (dev-стек):

```bash
docker compose -f compose.dev.yaml --env-file .env.dev exec frontend npm run lint
docker compose -f compose.dev.yaml --env-file .env.dev exec frontend npm run build
```

## Сеть и тома

Оба сервиса каждого стека подключены к bridge-сети `recipe-network`, поэтому
фронтенд обращается к бэкенду по имени сервиса `backend:5002` — этот порт внутри
сети фиксирован и не зависит от `*_HOST_PORT`.

| Volume | Где | Назначение |
| --- | --- | --- |
| `${DB_PATH}:${DB_PATH}` | backend | файл SQLite (bind, переживает пересборку) |
| `${UPLOAD_FOLDER}:${UPLOAD_FOLDER}` | backend + frontend | загруженные файлы рецептов |
| `./backend:/app` | backend (dev) | исходники с hot reload |
| `./frontend:/app` | frontend (dev) | исходники + синхронизация Compose Watch |
| `/app/node_modules` | frontend | anonymous-том, чтобы хостовые зависимости не перетирали контейнерные |
| `/app/__pycache__` | backend (dev) | anonymous-том для кэша Python |

`UPLOAD_FOLDER` смонтирован и во фронтенд, потому что nginx отдаёт файлы по
внутреннему пути `/internal_files/` (механизм `X-Accel-Redirect`, который ставит
бэкенд в ответе `/static/uploads/<filename>`).

**Что нужно править при переносе на другой сервер:** в `frontend/nginx.conf` путь
`location /internal_files/ { alias ... }` задан абсолютным и должен совпадать со
значением `UPLOAD_FOLDER`.

## Переменные окружения

| Переменная | Используется | Назначение |
| --- | --- | --- |
| `SECRET_KEY` | backend | ключ Flask (в dev есть значение по умолчанию) |
| `FLASK_DEBUG` | backend | `1` — отладка, `0` — prod |
| `DATABASE_URL` | backend | строка подключения SQLAlchemy |
| `DB_PATH` | compose | путь к БД, монтируемый в контейнер |
| `UPLOAD_FOLDER` | compose, backend, nginx | каталог загрузок |
| `PROD_BACKEND_HOST_PORT` | compose.yaml | порт бэкенда на хосте (5002) |
| `PROD_FRONTEND_HOST_PORT` | compose.yaml | порт фронтенда на хосте (8080) |
| `DEV_BACKEND_HOST_PORT` | compose.dev.yaml | порт бэкенда на хосте (5002) |
| `DEV_FRONTEND_HOST_PORT` | compose.dev.yaml | порт Vite dev-server (5173) |
| `VITE_API_BASE_URL` | frontend | база URL API для браузера; в обоих стеках `/api` |
| `API_PROXY_TARGET` | frontend (dev) | адрес бэкенда для прокси Vite (`http://backend:5002`) |
| `VITE_APP_FAVICON_PATH` | frontend (dev) | отдельный фавикон для dev-сборки |

`VITE_API_BASE_URL` в `compose.yaml` передаётся как build-аргумент с **захардкоженным**
значением `/api`. Это сделано намеренно: подстановка из окружения могла бы «запечь»
в бандл недосягаемый из браузера адрес вида `http://backend:5002`.

## Типичные проблемы

**Порт уже занят.** Ошибка `address already in use` при старте — совпали `*_HOST_PORT`
у двух стеков или порт занят локальным запуском. Проверьте `docker compose ps` и
измените порт в env-файле.

**`unable to open database file`.** Не создан каталог из `DB_PATH`, либо путь в
`DATABASE_URL` указан с меньшим числом слэшей, либо у пользователя контейнера нет прав
на запись.

**Изменения бэкенда не видны в prod.** Симптом молчаливый: бэкенд продолжает работать
на старом коде, в логах ничего нет. В prod-стеке код копируется в образ (`COPY . .`),
а не монтируется, поэтому нужна пересборка:

```bash
docker compose --env-file .env.prod up -d --build backend
```

Убедиться, что образ старше правок, можно так:

```bash
docker image inspect recipes-and-notes-backend --format '{{.Created}}'
```

**Фронтенд в dev не подхватил новую зависимость.** Compose Watch пересобирает образ
только при изменении `package.json`/`package-lock.json`; зависимости, поставленные
вручную внутрь контейнера, теряются после пересоздания. В логах Vite это выглядит так:

```
[vite] Internal server error: Failed to resolve import "some-package"
from "src/stores/recipes.ts". Does the file exist?
```

а при `npm run build` — как `Error: Rollup failed to resolve import "some-package"`.
Решение: установить на хосте (`npm install some-package`) и дождаться пересборки образа
Compose Watch, либо пересобрать вручную:

```bash
docker compose -f compose.dev.yaml --env-file .env.dev build frontend
```

**Загруженные файлы отдаются 404.** Если запрос дошёл до бэкенда
(`/api/static/uploads/...`), ответ будет JSON от обработчика 404:

```json
{
  "error": "404 Not Found: File not found"
}
```

Это значит, что файла нет в `UPLOAD_FOLDER` внутри контейнера бэкенда — не совпадает
или не смонтирован путь. Если же файл отдаёт nginx по внутреннему `/internal_files/`
(механизм `X-Accel-Redirect`), то в `docker logs frontend` появится строка вида:

```
open() "/path/to/uploads/file.pdf" failed (2: No such file or directory)
```

Причина — `alias` в `location /internal_files/` в `frontend/nginx.conf` не совпадает
со значением `UPLOAD_FOLDER`, либо каталог не смонтирован в контейнер фронтенда.

**`--watch` ничего не синхронит.** Самая частая причина — запуск с `-d`: Compose
отказывается и завершается с ошибкой (проверено на Compose v5.1.0):

```
--detach cannot be combined with --abort-on-container-exit, --abort-on-container-failure, --attach, --attach-dependencies or --watch
```

Watch работает только в foreground: `./dev.sh` без дополнительных флагов. Если же
контейнеры поднимаются, но синхронизации нет, Compose печатает предупреждение с упоминанием
`COMPOSE_ENABLE_WATCH` (точный текст зависит от версии) — включите поддержку:

```bash
export COMPOSE_ENABLE_WATCH=1
./dev.sh
```
