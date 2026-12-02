# Рецепты и заметки

Одностраничное веб-приложение (SPA/PWA) для ведения личных рецептов и заметок.
Состоит из Flask-API (бэкенд) и Vue 3 приложения (фронтенд), которые запускаются
как два контейнера через Docker Compose.

## Возможности

### Рецепты (реализовано)
- создание, редактирование и удаление рецептов: название, ингредиенты, способ
  приготовления, ссылки, комментарий;
- категории рецептов — создание, переименование, удаление;
- поиск по названию (`title_search`) и по ингредиентам (`search`);
- избранное: пометка рецепта и фильтр «только избранные»;
- постраничный вывод списка рецептов (`RECIPES_PER_PAGE` в `backend/config.py`);
- прикрепление файла к рецепту: `doc`, `docx`, `pdf`, `png`, `jpg`, `jpeg`, `mp4`, `mp3`.

### Заметки (в разработке)
Раздел `/notes` во фронтенде пока является заготовкой: страница показывает пустую
таблицу «Дневник» с колонками «Дата», «Теги», «Описание», «Ссылки». Модель данных,
API и логика заметок на бэкенде ещё не реализованы.

## Технологии

| Слой | Стек |
| --- | --- |
| Backend | Python 3.11, Flask 3.1, SQLAlchemy 2.0, Flask-Migrate (Alembic), Flask-CORS, SQLite, Gunicorn |
| Frontend | Vue 3, TypeScript, Vite 7, Pinia, Vue Router, vite-plugin-pwa, ESLint 9 |
| Инфраструктура | Docker Compose, nginx (раздача сборки и прокси `/api`) |

## Архитектура

```
Браузер
   │  http://host:8080 (prod) или :5173 (dev)
   ▼
Frontend ── nginx (prod) / Vite dev-server (dev)
   │  все запросы идут по относительному пути /api/...
   ▼
Backend  ── Flask + Gunicorn, порт 5002 внутри сети compose
   │
   ├── SQLite (путь задаётся DATABASE_URL)
   └── каталог загрузок (UPLOAD_FOLDER)
```

Браузер не знает адреса бэкенда: `/api` проксируется nginx в production
(`frontend/nginx.conf`) и Vite dev-server в разработке
(`frontend/vite.config.ts`).

## Структура проекта

```
.
├── backend/            # Flask API (см. backend/README.md)
├── frontend/           # Vue 3 + TypeScript SPA (см. frontend/README.md)
├── compose.yaml        # prod-стек: nginx-раздача сборки, порты 8080 / 5002
├── compose.dev.yaml    # dev-стек: Vite dev-server + hot reload, порты 5173 / 5002
├── dev.sh              # ./dev.sh  — запуск dev-стека (compose.dev.yaml, .env.dev)
├── boot.sh             # ./boot.sh — сборка и запуск prod-стека (compose.yaml, .env.prod)
├── .env-dev.example    # шаблон конфигурации для dev (.env.dev)
├── .env-prod.example   # шаблон конфигурации для prod (.env.prod)
└── DOCKER.md           # команды Docker
```

## Быстрый старт (Docker)

### Требования
- Docker и Docker Compose (с включённым Compose Watch для dev-режима);
- Node.js `^20.19.0 || >=22.12.0` — только для запуска фронтенда без Docker.

### 1. Создать файлы конфигурации
```bash
cp .env-prod.example .env.prod
cp .env-dev.example  .env.dev
```
В обоих файлах нужно указать реальные пути `UPLOAD_FOLDER`, `DATABASE_URL` и `DB_PATH`,
а в `.env.prod` — свой `SECRET_KEY`. Назначение переменных описано ниже.

### 2. Запустить приложение

Prod-режим (сборка фронтенда, раздача через nginx):
```bash
./boot.sh
# эквивалент: docker compose --env-file .env.prod up -d --build
```

Dev-режим (hot reload фронтенда и бэкенда):
```bash
./dev.sh
# эквивалент: docker compose -f compose.dev.yaml --env-file .env.dev up --watch
```

### Адреса

| Режим | Frontend | Backend API |
| --- | --- | --- |
| Prod | http://localhost:8080 | http://localhost:5002 |
| Dev | http://localhost:5173 | http://localhost:5002 |

Порты задаются в env-файлах (`PROD_FRONTEND_HOST_PORT`, `PROD_BACKEND_HOST_PORT`,
`DEV_FRONTEND_HOST_PORT`, `DEV_BACKEND_HOST_PORT`), поэтому dev- и prod-стеки могут
работать одновременно. Внутри контейнеров порт бэкенда всегда 5002.

### Полезные команды Docker

Пересобрать все контейнеры:
```bash
docker compose --env-file .env.prod up -d --build
```

Пересобрать только фронтенд:
```bash
docker compose --env-file .env.prod up -d --build frontend
```

Пересоздать фронтенд в dev-стеке:
```bash
docker compose -f compose.dev.yaml --env-file .env.dev up -d --force-recreate frontend
```

Остановить dev-стек вместе с томами:
```bash
docker compose -f compose.dev.yaml --env-file .env.dev down --volumes
```

Flask-команды внутри контейнера:
```bash
docker compose -f compose.dev.yaml --env-file .env.dev exec backend flask db migrate -m "message"
docker compose -f compose.dev.yaml --env-file .env.dev exec backend flask db upgrade
```

Больше команд — в [DOCKER.md](DOCKER.md).

## Запуск без Docker

### Backend
```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
flask db upgrade
flask run --host=0.0.0.0 --port=5002
```

### Frontend
```bash
cd frontend
npm install
API_PROXY_TARGET=http://127.0.0.1:5002 npm run dev
```

`API_PROXY_TARGET` говорит Vite, куда пересылать `/api`, когда бэкенд запущен не в
контейнере compose-сети. Без него прокси целится в `http://backend:5002`.

## Переменные окружения

Корневые `.env.dev` / `.env.prod` читаются Docker Compose:

| Переменная | Назначение |
| --- | --- |
| `SECRET_KEY` | ключ сессий Flask |
| `FLASK_DEBUG` | `1` — режим отладки, `0` — продакшен |
| `DATABASE_URL` | строка подключения SQLAlchemy, например `sqlite:////data/app.db` |
| `DB_PATH` | путь к файлу БД, монтируемый в контейнер как volume |
| `UPLOAD_FOLDER` | каталог загруженных файлов (монтируется в оба контейнера) |
| `PROD_BACKEND_HOST_PORT` / `PROD_FRONTEND_HOST_PORT` | порты prod-стека на хосте (5002 / 8080) |
| `DEV_BACKEND_HOST_PORT` / `DEV_FRONTEND_HOST_PORT` | порты dev-стека на хосте (5002 / 5173) |
| `VITE_API_BASE_URL` | база URL API для браузера; в обоих стеках `/api` |
| `API_PROXY_TARGET` | адрес бэкенда для прокси Vite dev-server (`http://backend:5002`) |
| `VITE_APP_FAVICON_PATH` | путь к фавикону (например, отдельный для dev) |

Отдельные примеры есть и внутри частей проекта: `backend/.env.example`,
`frontend/.env.example`.

## Документация

- [backend/README.md](backend/README.md) — API, модель данных, миграции.
- [frontend/README.md](frontend/README.md) — структура SPA, скрипты, сборка.
- [frontend/PWA_SETUP.md](frontend/PWA_SETUP.md) — иконки и настройки PWA.
- [DOCKER.md](DOCKER.md) — команды Docker.