# E2E-сетка Фазы 2 — Playwright (SNARK-портал)

Каталог сценариев: `tests/e2e/` (Playwright), роли из `scripts/seed-dev-users.ts` + `scripts/seed-demo.ts`.

## Что внутри

| Файл | Назначение |
|---|---|
| `playwright.config.ts` | baseURL `http://localhost:3000`, проект `chromium`, `webServer` = `pnpm dev`, `globalSetup` = логин всех ролей |
| `global-setup.ts` | Вход через `POST /api/auth/login` для admin/hr_manager/employee, storageState → `tests/e2e/.auth/*.json` |
| `helpers/auth.ts` | `credentialsFor(role)`, `loginViaApi`, `loginViaUi`, `apiAs`, `apiWithoutAuth`, demo-учётки |
| `acl.admin.spec.ts` | `/admin*`: admin/hr позитив, employee → 403, API-границы (`/api/admin/users` — только admin) |
| `acl.modules.spec.ts` | dashboard/tasks/chat/profile для всех ролей + негатив без сессии (401 API, `/login`) |
| `acl.vacations-tickets.spec.ts` | Отпуска (profile-вкладка + API) и заявки (`/support`) + 403 на админских API |
| `auth.spec.ts` | Сквозные: login UI, неверный пароль, logout, 401 без куки, refresh |

## Установка (однократно, решение оператора — ~300 МБ браузеров)

Playwright **не установлен** в проекте (нет в devDependencies) — каркас подготовлен, но пакеты и браузеры ставит оператор:

```bash
pnpm add -D @playwright/test        # в корне репозитория
npx playwright install chromium      # ~300 МБ; можно --with-deps на CI/Linux
```

> `tests/e2e/.auth/` создаётся globalSetup'ом в рантайме — добавьте его в `.gitignore`
> (например, строку `tests/e2e/.auth/`), чтобы storageState с токенами не попал в git.

## Подготовка учёток (перед первым прогоном)

1. Заполните пароли в `.env.local` (шаблон — `.env.example`):
   - `DEV_ADMIN_PASSWORD`, `DEV_HR_PASSWORD`, `DEV_EMPLOYEE_PASSWORD` — dev-учётки (роли admin / hr_manager / employee);
   - `DEMO_PASSWORD` — пароль 10 demo-сотрудников (`pnpm db:seed`).
2. Поднимите БД и посейте пользователей:
   ```bash
   docker compose up -d db          # или имеющийся Postgres из DATABASE_URL
   pnpm db:seed                     # demo-сотрудники (роль employee, пароль DEMO_PASSWORD)
   pnpm seed:dev-users              # admin@snark.ru / hr@snark.ru / employee@snark.ru
   ```
3. Учётки, которые E2E использует автоматически:
   - admin — `DEV_ADMIN_EMAIL` (по умолчанию `admin@snark.ru`)
   - hr_manager — `DEV_HR_EMAIL` (по умолчанию `hr@snark.ru`)
   - employee — `DEV_EMPLOYEE_EMAIL` (по умолчанию `employee@snark.ru`)

## Запуск

```bash
# dev-сервер поднимет сам webServer (pnpm dev); повторное использование уже запущенного — автоматически
npx playwright test                 # весь набор (chromium, sequential)
npx playwright test acl.admin       # только админ-сетка
npx playwright test --grep "без сессии"
npx playwright test --headed        # с окном браузера
npx playwright show-report          # HTML-отчёт после прогона
```

- Режим: `USE_MOCK_DB=false` + `COOKIE_SECURE=false` в `.env.local` (HTTP localhost).
- В mock-режиме (`USE_MOCK_DB=true`) тоже работает: mock-login читает те же `DEV_*_PASSWORD` из `.env.local`.

## Как добавить новую учётку в сетку

- **Роль из существующего набора** — правьте только спецификации: `credentialsFor("role")` уже всё подхватывает.
- **Новая роль/юзер в БД** — добавьте в `scripts/seed-dev-users.ts` (или создайте через `/api/admin/users`), задайте пароль в `.env.local`, затем зарегистрируйте роль в `helpers/auth.ts` (`ROLES`, `CREDENTIAL_ENV`) и globalSetup подхватит её автоматически.
- **Demo-сотрудники**: `DEMO_ACCOUNT_EMAILS` в `helpers/auth.ts` синхронизирован с `scripts/seed-demo.ts`; пароль — из `DEMO_PASSWORD`.

## Известные особенности (проверено по коду 2026-08-25)

- Страницы без сессии: middleware редиректит на `/login`; API — `401` (`requireAuth`).
- `/admin*` для employee: middleware возвращает **JSON 403** `{"error":"Недостаточно прав доступа"}` (спеки проверяют status + текст).
- `/admin/tickets` для hr_manager: page-level guard редиректит на `/admin`; API `/api/admin/tickets` — только `admin` (403 для hr/employee).
- `/admin/vacations` и `/api/admin/vacations` — `admin` + `hr_manager`.
- Вкладка «Отпуск» — на `/profile` (кастомные кнопки-табы, не radix), остаток дней грузится из `/api/vacations/balance`.
