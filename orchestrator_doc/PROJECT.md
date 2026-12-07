# SNARK: рамка проекта

Якорь для каждой сессии (шаблон Control Hub Kit 2.2.0). Меняется при смене архитектуры, веток,
окружений или распределения ролей. Текущее состояние — в [`PROGRESS.md`](PROGRESS.md).

## 1. Что строим

Внутренний корпоративный портал ПКФ «Снарк» для ~1500 сотрудников офиса и производства:
справочник и оргструктура, новости, документы, база знаний, цифровое рабочее пространство (ЦРП),
задачи, чат, протоколы совещаний, админ-панель. Сейчас главное — пилот ЦРП на одном участке
(«Замечания цеха», «Задачи конструкторам») на Ubuntu-стенде `portal.snark.ru` и обработка
обращений пилота. Продуктовый контекст — `.cursor/rules/project-context.mdc`, живое ТЗ — [`SPEC.md`](SPEC.md).

**Оператор:** Василий. Задаёт приоритеты, даёт APPROVE и «go», вводит секреты, администрирует сервер.
**Хаб:** `orchestrator_doc/` внутри монорепозитория (`/Users/vasilii/Desktop/code /v0-project-snark-1/orchestrator_doc`).

## 2. Репозитории

| Репо | Локальный путь | Remote | Рабочая ветка | Роль | Порт |
|---|---|---|---|---|---|
| `v0-project-snark` | `/Users/vasilii/Desktop/code /v0-project-snark-1` | `origin` → `github.com/VasiliiLbyte/v0-project-snark` | `feature/tasks-rewrite` | монорепо: portal, protocols, хаб | 3000, 8000 |
| `SNARK` (чужой) | — | `snark` → `github.com/19orion86/SNARK` | `main` | внешний контур, только чтение (§9) | — |

> **Ветки разошлись.** Выпуски пилота идут из `feature/tasks-rewrite`. Дефолтная ветка GitHub —
> `main`, она отстаёт (`origin/main` — июль 2026), локальная `main` содержит CHAT-REWRITE (`3182444`).
> `snark/main` развивается отдельно. Объединение — отдельная задача с APPROVE по
> [октябрьскому ТЗ](../docs/22_10_2026_TASK_MERGE_UNIFIED.md). Ветку при clone указывать явно.

**Target внутри монорепо:**

| Target | Каталог | Что |
|---|---|---|
| `snark-portal` | корень: `app/`, `components/`, `lib/`, `hooks/`, `types/`, `tests/`, `middleware.ts` | Next.js-портал |
| `snark-protocols` | `services/protocols/` | FastAPI + Celery: STT, LLM, протоколы совещаний |
| хаб | `orchestrator_doc/` | память проекта и оркестрация, кода приложения нет |

**Порядок при зависимостях:** `snark-protocols` (API) → `snark-portal` (proxy/UI) → выпуск.

**Замороженные:** рабочий сервер `192.168.1.236` — до `SYNC-SERVER` ([SNARK-001, SNARK-004](DECISIONS.md)).

## 3. Окружения

| Окружение | URL | Проверка | Что там | Кто выпускает |
|---|---|---|---|---|
| Ubuntu-пилот | `https://portal.snark.ru` (`192.168.3.204`, сети `192.168.3.0/24`, `192.168.0.0/24`) | `python3 deploy/ubuntu/access/client.py status`; HTTPS и вход | см. «Последнее обновление» в `PROGRESS.md` | агент через шлюз после «go» оператора |
| Локальный демо-стенд | `http://127.0.0.1:56644` | вход, главная | ветка с пилотом, PostgreSQL и MinIO в Docker | агент |
| Локальный QA | `http://127.0.0.1:56646` | — | отдельная база для проверок | агент |
| Разработка | `http://localhost:3000`, protocols `:8000` | — | `pnpm dev` | — |
| Рабочий сервер | `192.168.1.236` | — | заморожен до `SYNC-SERVER` | оператор |

Пилот: Ubuntu Server 24.04, Docker Compose (`compose.ubuntu.yml`), PostgreSQL 16, RustFS, Caddy,
сертификат Let’s Encrypt до 25.02.2027. Раннбук: [`DEPLOY.md`](DEPLOY.md).

## 4. Стек

| Target | Язык / фреймворк | БД / хранилище | Тесты | Особенности |
|---|---|---|---|---|
| portal | Next.js 16 (App Router), TypeScript, Tailwind, shadcn/ui | PostgreSQL (Drizzle), S3 (MinIO / RustFS), JWT | Vitest, Playwright (`tests/e2e/`) | Next.js изменился — читать `node_modules/next/dist/docs/`; миграции только `pnpm db:generate`; mock только через `lib/config/mode.ts` |
| protocols | Python, FastAPI, Celery | PostgreSQL (Alembic), Redis | ruff, pytest | ffmpeg, STT/LLM ключи, `HF_TOKEN`; контракт — [`API_CONTRACT.md`](API_CONTRACT.md) |

## 5. Команды проверки

| Target | Typecheck / lint | Тесты | Сборка | Локальный запуск |
|---|---|---|---|---|
| portal | `pnpm typecheck` · `pnpm lint` | `pnpm test` · `npx playwright test` (поднимает `pnpm dev`, нужны PostgreSQL и MinIO) | `pnpm build` | `pnpm dev` |
| protocols | `cd services/protocols && ruff check src/` | `pytest -q` | — | см. `services/protocols/README.md` |

Перед коммитом обязательно: `pnpm typecheck && pnpm test && pnpm lint` и `git diff --check`.
Известные предупреждения ESLint (два, в `scripts/`) записаны в `LOG.md`; новые недопустимы.
Шлюз выпуска сам повторяет `typecheck`, `test`, `lint`.

## 6. Источники правды

| Что | Где правда | Где НЕ правда |
|---|---|---|
| Схема БД | `lib/db/schema.ts` и `lib/db/migrations/` (Drizzle) | отрисованные страницы, демо-данные |
| Права и роли | серверные проверки в коде, [`SPEC.md`](SPEC.md) → «Роли» | скрытые пункты меню |
| Контракт portal ↔ protocols | код protocols, затем [`API_CONTRACT.md`](API_CONTRACT.md) | память агента |
| Что стоит на пилоте | `client.py status`, версия внизу меню | `PROGRESS.md` без evidence |
| Окружение пилота | `/srv/snark/.env.local` (читает администратор) | `.env.production.example`, бэкапы |
| Решения оператора | [`DECISIONS.md`](DECISIONS.md) | старые записи `LOG.md` |

## 7. Исключения из ролей

Одна роль, исключений нет: ведущий агент сам пишет код, включая вёрстку и дизайн. Администрирование
сервера (SSH под администратором, `.env.local`, шаблон шлюза, сертификаты, DNS) выполняет оператор
или администратор стенда.

## 8. Роли, среды и модели

Решение [SNARK-008](DECISIONS.md). Подключение сред — [`playbook/ENVIRONMENTS.md`](playbook/ENVIRONMENTS.md).

| Роль / тип задачи | Среда | Модель |
|---|---|---|
| Ведущий агент (план, код, самопроверка, журнал, выпуск после «go») | Codex в корне репо | по умолчанию из `~/.codex/config.toml` |
| Ведущий агент: миграции, права, персональные данные, S3, выпуск, рефактор 5+ файлов, слияние веток | Codex | сильнейшая доступная, reasoning `high` или выше, APPROVE плана |
| Второй взгляд на diff рискованной задачи | Codex, системный навык `$review-agent` | та же |
| Надзор, рабочий оркестратор, отдельные исполнители | не назначены | — |

## 9. Внешние контуры

| Контур | Репо контура | Что может | Контракт |
|---|---|---|---|
| Команда репозитория `19orion86/SNARK` | remote `snark` | развивает свою `main` (assistant-rag, portal-dorabotka и др.) | только чтение; перенос кода — задача с APPROVE по [октябрьскому ТЗ](../docs/22_10_2026_TASK_MERGE_UNIFIED.md) |
