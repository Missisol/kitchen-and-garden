# Backend — API рецептов

Flask-приложение, предоставляющее JSON API для фронтенда «Рецепты и заметки».
Хранение — SQLite через SQLAlchemy, схема управляется миграциями Flask-Migrate.

Реализован раздел **рецептов** (рецепты + категории + избранные + файлы).
Раздел **заметок** на бэкенде ещё не реализован: API для него отсутствует,
каталоги `app/garden/` и `app/reserves/` пусты и в `create_app()` не регистрируются.

## Технологии

- Python 3.11
- Flask 3.1
- SQLAlchemy 2.0 (typed ORM) + Flask-SQLAlchemy
- Flask-Migrate / Alembic — миграции схемы
- Flask-CORS — запросы с другого origin при разработке
- Gunicorn — WSGI-сервер в Docker
- SQLite — база по умолчанию

## Структура

```
backend/
├── recipe.py              # точка входа: create_app() + контекст flask shell
├── config.py              # Config: БД, SECRET_KEY, UPLOAD_FOLDER, RECIPES_PER_PAGE
├── requirements.txt       # зависимости
├── .flaskenv              # FLASK_APP=recipe.py, FLASK_DEBUG=1
├── .env.example           # шаблон переменных окружения
├── boot.sh                # flask db upgrade + запуск gunicorn :5002
├── Dockerfile             # prod-образ (python:3.11-slim + gunicorn)
├── Dockerfile.dev         # dev-образ (flask run --reload)
├── migrations/            # Alembic-миграции
├── static/                # раздача статики; uploads/ — загруженные файлы
├── tests/                 # пока пусто
└── app/
    ├── __init__.py        # фабрика create_app(): db, migrate, cors, blueprints
    ├── models.py          # Category, Recipe
    ├── recipes/           # blueprint /categories, /recipes, /recipe
    │   ├── __init__.py
    │   └── routes.py
    ├── errors/            # app_errorhandler 404 / 500 → JSON
    ├── utils/
    │   └── secure_filename.py
    ├── garden/            # пусто (исторический раздел «Сад»)
    └── reserves/          # пусто
```

Приложение собирается фабрикой в `app/__init__.py`:

```python
from app import create_app
app = create_app()
```

`recipe.py` делает то же самое и добавляет контекст для `flask shell`
(`db`, `sa`, `so`, `Category`, `Recipe`).

## Быстрый старт

### Локально
```bash
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt

cp .env.example .env          # пример не содержит DATABASE_URL — добавьте его при необходимости
flask db upgrade              # применить миграции
flask run --host=0.0.0.0 -p 5002
```

`.flaskenv` уже задаёт `FLASK_APP=recipe.py`, поэтому `flask run` находит приложение.

### В Docker
```bash
# из корня проекта
docker compose -f compose.dev.yaml --env-file .env.dev up backend --watch   # dev
docker compose --env-file .env.prod up -d --build backend                   # prod
```

Контейнер слушает 5002; `boot.sh` перед запуском выполняет `flask db upgrade`.

### Обновление зависимостей
```bash
pip install <package>
pip freeze > requirements.txt
```

## Конфигурация

Значения берутся из переменных окружения (`config.py` содержит значения по умолчанию):

| Переменная | По умолчанию | Назначение |
| --- | --- | --- |
| `SECRET_KEY` | `you-will-never-guess` | ключ сессий/подписи Flask |
| `DATABASE_URL` | `sqlite:///<basedir>/app.db` | строка подключения SQLAlchemy |
| `UPLOAD_FOLDER` | `/app/static/uploads` | каталог загруженных файлов |
| `FLASK_APP` | `recipe.py` | точка входа `flask` CLI |
| `FLASK_DEBUG` | `1` в dev, `0` в prod | режим отладки |

Не читаемые из окружения настройки — в `config.py`:
- `ALLOWED_EXTENSIONS` — `doc`, `docx`, `pdf`, `png`, `jpg`, `jpeg`, `mp4`, `mp3`;
- `RECIPES_PER_PAGE` — размер страницы выдачи `/recipes`.

## Модель данных

### `Category` (`category`)

| Поле | Тип | Примечание |
| --- | --- | --- |
| `id` | Integer | PK |
| `name` | String(100) | индекс, unique, по умолчанию `''` |

Связь `recipes` → `Recipe` с `cascade='all, delete-orphan'`: при удалении категории
удаляются и её рецепты.

### `Recipe` (`recipe`)

| Поле | Тип | Примечание |
| --- | --- | --- |
| `id` | Integer | PK |
| `title` | String(100) | индекс, unique, обязателен при создании |
| `title_search` | String(100) | нормализованное название для поиска |
| `ingredients` | Text | индекс |
| `instructions` | Text | способ приготовления |
| `links` | Text | ссылки |
| `comment` | Text | комментарий |
| `timestamp` | DateTime | создаётся автоматически (UTC) |
| `version` | Integer | по умолчанию `0` |
| `category_id` | ForeignKey(`category.id`) | индекс, по умолчанию `1` |
| `file` | String(255) | имя закреплённого файла |
| `favorite` | Boolean, nullable | избранный ли рецепт |

Записываемые через API поля перечислены в `fields` внутри `app/recipes/routes.py`:
`title`, `title_search`, `ingredients`, `instructions`, `links`, `comment`,
`category_id`, `file`.

## API

Префикс `/api` добавляет nginx (prod) или прокси Vite (dev); сам бэкенд отдаёт
маршруты с корня. База при прямом обращении — `http://localhost:5002`.

### Категории

| Метод | Путь | Описание |
| --- | --- | --- |
| `GET` | `/categories` | список категорий по алфавиту |
| `POST` | `/categories` | создать (`{"name": "..."}`) → `201 {"id": n}` |
| `PATCH` | `/categories/<id>` | переименовать (`{"name": "..."}`) или удалить (`{"action": "delete"}` → `204`) |

### Рецепты

| Метод | Путь | Описание |
| --- | --- | --- |
| `GET` | `/recipes` | список с фильтрами и пагинацией |
| `POST` | `/recipes/<id>` | карточка рецепта (метод выбран не стандартно, так использует фронтенд) |
| `POST` | `/recipe` | создать → `201 {"id": n}`; без `title` — `400` |
| `PUT` | `/recipe/<id>` | обновить переданные поля |
| `DELETE` | `/recipe/<id>` | удалить рецепт и его файл → `204` |
| `POST` | `/recipe/<id>/favorite` | добавить в избранное |
| `DELETE` | `/recipe/<id>/favorite` | убрать из избранного |

Параметры строки запроса для `GET /recipes`:

| Параметр | Действие |
| --- | --- |
| `category_id` | фильтр по категории |
| `search` | подстрока в `ingredients` (без учёта регистра) |
| `title_search` | подстрока в `title_search` |
| `favorite` | `true` / `false` |
| `page` | номер страницы, по умолчанию `1` |

Ответ содержит `recipes`, `total_pages`, `total_items`, `page`, `per_page`.

### Файлы

| Метод | Путь | Описание |
| --- | --- | --- |
| `POST` | `/recipe/file` | multipart-загрузка поля `file` → `201 {"filename": "..."}` |
| `GET` | `/static/uploads/<filename>` | отдача файла; поддерживает `X-Accel-Redirect` для nginx |

`PUT /recipe/<id>` с `"file": null` удаляет прикреплённый файл с диска.

### Ошибки

`404` и `500` возвращаются как JSON (`{"error": "..."}`) благодаря
`app/errors/handlers.py`. Остальные обработчики ошибок маршрутов
возвращают `{"error": ...}` с кодом `400` / `500`.

## Миграции

```bash
flask db migrate -m "описание изменения"   # сгенерировать
flask db upgrade                            # применить
flask db downgrade                          # откатить одну
flask db downgrade base                     # откатить все
```

В Docker те же команды через контейнер:
```bash
docker compose -f compose.dev.yaml --env-file .env.dev exec backend flask db migrate -m "описание"
docker compose -f compose.dev.yaml --env-file .env.dev exec backend flask db upgrade
```

## Работа с БД из консоли

```bash
flask shell   # db, sa, so, Category, Recipe уже в контексте
```

```python
r = Recipe(title='Пирог', ingredients='Яблоки', instructions='Печь')
db.session.add(r)
db.session.commit()

query = sa.select(Recipe)
recipes = db.session.scalars(query).all()

c = db.session.get(Category, 3)
```

## Проверка

Автоматических тестов в `backend/tests/` пока нет. Быстрая проверка API:

```bash
curl http://localhost:5002/categories
curl "http://localhost:5002/recipes?page=1&favorite=true"
```



