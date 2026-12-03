# E2E-сетка Фазы 2 — Playwright (SNARK-портал)

Каталог сценариев: `tests/e2e/` (Playwright), роли из `scripts/seed-dev-users.ts` + `scripts/seed-demo.ts`.

## Что внутри

| Файл | Назначение |
|---|---|
| `playwright.config.ts` | baseURL `http://localhost:3000`, проект `chromium`, `webServer` = `npx pnpm@9.15.4 dev`, `globalSetup` = логин всех ролей |
| `global-setup.ts` | Вход через `POST /api/auth/login` для администратора и двух руководителей отделов, storageState → `tests/e2e/.auth/*.json` |
| `helpers/auth.ts` | `credentialsFor(role)`, `loginViaApi`, `loginViaUi`, `apiAs`, `apiLoggedInAs`, `apiWithoutAuth`, demo-учётки |
| `acl.admin.spec.ts` | `/admin*`: администратор получает доступ, руководитель отдела видит страницу запрета, API-границы (`/api/admin/users` — только admin) |
| `acl.modules.spec.ts` | dashboard/tasks/chat/profile для всех ролей + негатив без сессии (401 API, `/login`) |
| `acl.vacations-tickets.spec.ts` | API отпусков и отсутствие вкладки в профиле и заявки (`/support`) + 403 на админских API |
| `acl.write.spec.ts` | Mutation-ACL: чужие задачи 404, chat 403, assignee DELETE 403 / PATCH+comment OK |
| `auth.spec.ts` | Сквозные: login UI, неверный пароль, logout, 401 без куки, refresh |
| `journeys.spec.ts` | Product journeys: задача, чат+SSE, заявка, отпуск (4 сценария) |
| `shop-remarks.spec.ts` | ЦРП и «Замечания цеха»: счётчики по роли, навигация, цикл замечания, уведомления, вложения и права |
| `feedback.spec.ts` | Обратная связь о портале: предложение и ответ, снимок экрана, ручное вложение, повтор отправки и права доступа |
| `helpers/dates.ts` | `workingVacationRange()` — Mon–Wed, offset +21d |
| `helpers/chat.ts` | `credentialsForDemo()`, `loginDemoContext()`, `waitForChatSse()`, `createDirectChannel()` |
| `helpers/acl-write.ts` | `setupAclWriteFixtures()` — foreign/owned task + private channel |
| `helpers/toast.ts` | `expectToast(page, title)` |

## Установка (однократно, решение оператора — ~300 МБ браузеров)

Playwright **не установлен** в проекте (нет в devDependencies) — каркас подготовлен, но пакеты и браузеры ставит оператор:

```bash
npx pnpm@9.15.4 add -D @playwright/test   # в корне репозитория
npx playwright install chromium             # ~300 МБ; можно --with-deps на CI/Linux
```

> `tests/e2e/.auth/` создаётся globalSetup'ом в рантайме и уже в `.gitignore`
> (`tests/e2e/.auth/`), чтобы storageState с токенами не попал в git.
>
> `baseURL` берётся из `PORT` / `BASE_URL` (`helpers/auth.ts` → `e2eBaseURL()`),
> согласованно в `playwright.config.ts`, `global-setup.ts` и API-хелперах.

## Подготовка учёток (перед первым прогоном)

1. Заполните пароли в `.env.local` (шаблон — `.env.example`):
   - `DEV_ADMIN_PASSWORD`, `DEV_HR_PASSWORD`, `DEV_EMPLOYEE_PASSWORD` — dev-учётки (администратор и два руководителя отдела);
   - `DEMO_PASSWORD` — пароль 10 demo-сотрудников (`pnpm db:seed`).
2. Поднимите БД и посейте пользователей:
   ```bash
   docker compose up -d db          # или имеющийся Postgres из DATABASE_URL
   pnpm db:seed                     # demo-сотрудники (роль department_head, пароль DEMO_PASSWORD)
   pnpm seed:dev-users              # admin@snark.ru / hr@snark.ru / employee@snark.ru
   pnpm seed:activity               # tasks/tickets/vacations для journey и ACL
   ```
3. Учётки, которые E2E использует автоматически:
   - admin — `DEV_ADMIN_EMAIL` (по умолчанию `admin@snark.ru`)
   - second_department_head — `DEV_HR_EMAIL` (по умолчанию `hr@snark.ru`)
   - department_head — `DEV_EMPLOYEE_EMAIL` (по умолчанию `employee@snark.ru`)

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

### Пилот «Замечания цеха»

На отдельной тестовой БД примените миграции, посейте dev- и demo-учётки и заведите тестовый участок. В `SHOP_REMARKS_PILOT_CONFIG` укажите UUID этого участка, учётку `DEV_EMPLOYEE_EMAIL` как мастера и `DEV_HR_EMAIL` как координатора. В `technologistIds` добавьте UUID `i.ivanov@snark.ru` и `a.petrova@snark.ru` в этом порядке. Тесты используют `DEV_ADMIN_EMAIL` и `m.sidorov@snark.ru` для проверки доступа без назначения.

Запуск сценариев пилота на настроенном стенде

```bash
SHOP_REMARKS_E2E=true pnpm test:e2e:playwright tests/e2e/shop-remarks.spec.ts
```

Для сценария загрузки укажите отдельный тестовый бакет в настройках S3 и добавьте `SHOP_REMARKS_S3_E2E=true`. Сценарий сохраняет учебные файлы в этом бакете. Проверяются регистрация без модели, загрузка и скачивание PDF, JPG/JPEG, PNG и STEP/STP.

Для проверки смены фото в шапке задайте `PROFILE_AVATAR_SAVE_E2E=true` только на изолированном стенде. Тест меняет аватар тестовой учётной записи руководителя и проверяет фото и часы на главной после перехода из профиля.

### Замечания и предложения о портале

На отдельной тестовой PostgreSQL примените миграции и выполните `pnpm seed:dev-users && pnpm db:seed`.
Для сценариев с изображениями подключите отдельный закрытый бакет MinIO. Разрешите в CORS хранилища
запросы `PUT` с `Content-Type` от адреса тестового портала.

```bash
FEEDBACK_E2E=true FEEDBACK_S3_E2E=true pnpm test:e2e:playwright tests/e2e/feedback.spec.ts
```

При запуске только с `FEEDBACK_E2E=true` выполняется сценарий без вложений.
Временные загрузки находятся под префиксом `portal-feedback/staging/`.

## Как добавить новую учётку в сетку

- **Роль из существующего набора** — правьте только спецификации: `credentialsFor("role")` уже всё подхватывает.
- **Новая роль/юзер в БД** — добавьте в `scripts/seed-dev-users.ts` (или создайте через `/api/admin/users`), задайте пароль в `.env.local`, затем добавьте тестовую учётку в `helpers/auth.ts` (`TEST_ACCOUNTS`, `CREDENTIAL_ENV`) и globalSetup подхватит её автоматически.
- **Demo-сотрудники**: `DEMO_ACCOUNT_EMAILS` в `helpers/auth.ts` синхронизирован с `scripts/seed-demo.ts`; пароль — из `DEMO_PASSWORD`.

## Известные особенности (проверено по коду 2026-08-25)

- Страницы без сессии: middleware редиректит на `/login`; API — `401` (`requireAuth`).
- `/admin*` для руководителя отдела: middleware делает rewrite на `/forbidden` с заголовком «Недостаточно прав доступа». Административные API отвечают 403.
- Все страницы и API админ-панели доступны только администратору.
- В профиле доступен статус «В отпуске». Подача заявки и остаток дней проверяются через API отпусков.

## Product journeys (`journeys.spec.ts`)

Перед прогоном (помимо dev-учёток):

```bash
npx pnpm@9.15.4 db:seed          # demo-сотрудники; обязателен DEMO_PASSWORD в .env.local
npx pnpm@9.15.4 seed:activity    # baseline tasks/tickets/vacations
```

| Сценарий | Роль / контекст | Ключевые селекторы |
|---|---|---|
| Задача | department_head storageState | `#task-title`, «Поставить задачу», «Начать», «Комментарий...» |
| Чат + SSE | department_head (A) + demo `i.ivanov@snark.ru` (B) | `#employee-search`, два browser context, B подключает SSE до DM, fallback `?channel=` |
| Заявка | department_head | `#ticket-subject`, `#ticket-description`, «Отправить заявку» |
| Отпуск | department_head | POST и GET `/api/vacations`, статус `pending` |

Journey-тесты перед каждым сценарием обновляют сессию через `loginViaApi` (обход D-2: устаревший access JWT после длинного ACL-прогона). Для чата peer на стороне demo отображается как **«Сидоров Иван»** (не «Иван Сидоров»).

Запуск только journey: `DEMO_PASSWORD=… npx playwright test journeys`

## ACL write (`acl.write.spec.ts`)

API-only mutation-матрица (без UI). Fixtures в `beforeAll` через `apiLoggedInAs` (свежий login, не disk storageState):

| Ресурс | Создание |
|---|---|
| `foreignTaskId` | admin `POST /api/tasks` assignee=admin |
| `ownedTaskId` | admin `POST /api/tasks` assignee=department_head |
| `foreignChannelId` | admin `POST /api/chat/channels` group, `memberIds: []` |

| Поверхность | Чужой ресурс | Код |
|---|---|---|
| Tasks | нет доступа | **404** `NOT_FOUND` (скрытие существования) |
| Tasks | assignee DELETE | **403** `FORBIDDEN` |
| Tasks | assignee PATCH / comment / participants | **200** / **201** / **200** |
| Chat | не член канала | **403** `FORBIDDEN` |

Зависимости: `USE_MOCK_DB=false`, `pnpm seed:dev-users` (+ опционально `seed:activity`).  
Запуск: `npx playwright test acl.write`

Ожидаемый гейт: **63 passed** (52 ACL/auth/journeys + 11 acl.write).

## E2E в CI

Job `e2e` в [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) запускается вместе с `portal` (тот же paths-filter, включая `playwright.config.ts`).

На runner:

1. Postgres 16 (`portal_ci` / `ci_password`) как GitHub Actions service.
2. `USE_MOCK_DB=false` + CI-only пароли в job `env` → запись `.env.local` (нужен для `drizzle.config.ts`).
3. `pnpm db:migrate` → `seed:dev-users` → `db:seed` → `seed:activity`.
4. `npx playwright install --with-deps chromium` → `npx playwright test` (`CI=true`: свой webServer, retries=2).
5. Artifact `playwright-report` при любом исходе (`if: always()`), retention 7 дней.

MinIO / `seed:content` не требуются (нет document E2E). Пароли в workflow — только CI-заглушки, не прод-секреты.

Локально по-прежнему: seeds + `npx playwright test` (см. секции выше).
