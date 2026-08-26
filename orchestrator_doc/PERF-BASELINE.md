# PERF-BASELINE — Фаза 3 «Аналитика производительности» (2026-08-26)

Статус: baseline «до» зафиксирован, ревью 4/5 OK. Коммит в голове: [2026-08-26-06] (НЕ создан — распоряжение оператора).
Артефакты кластера: `.cluster/snark-phase3-perf-20260826/` (отчёты subagent_01..04, review.md, perf-results.md).

## 1. Метрики и целевые значения (источник: ТЗ «Встреча 15.07.26»)

| Метрика | Цель (ТЗ) | Факт (baseline, 2026-08-26) | Статус |
|---|---|---|---|
| API-списки, p95 | < 500 мс | **≤ 10 мс** (все 13 эндпоинтов) | ✅ запас ×50 |
| Страницы, TTFB | < 300 мс | **≤ 20 мс** (/login 3, /dashboard 18, /tasks 20) | ✅ запас ×15 |
| SSE real-time | < 2 с | **не замерено** (нужен SSE-клиент) | ⏳ отдельный замер |
| JS на страницу | ≤ 200–300 KB gz | 199–419 KB gz (см. §4) | ❌ превышение |
| Запросы БД (ключевые) | — | 0.008–0.029 мс (планы без индексов — Seq Scan+Sort) | ⚠️ на малых данных |

Контекст замера (важно для интерпретации): prod-сборка `next start` :3001, N=7 после прогрева,
учётка employee, **объёмы данных малы** (2–10 строк на горячих таблицах, users 474), хост под
нагрузкой (load ~5/12, AutoClaw 60% CPU). Инструмент: `pnpm perf:bench` (`scripts/perf-bench.ts`).

## 2. Ответ на вопрос «тормозит ли Docker?» — практически НЕТ

Измерено (subagent_01 + ревьюер):
- Лимитов CPU/RAM у контейнеров нет; загрузка: postgres ~5% CPU, ~300 МБ RAM суммарно из 7.65 ГБ VM.
- Сеть NAT localhost→контейнер: **0.24 мс** на соединение (единственный реальный «Docker-налог»;
  обнуляется пулом соединений — проверить пул в приложении, P-3).
- Диск: named volume 516–800 МБ/с против 1325–1392 МБ/с хоста (fsync-записи) — для БД 10 МБ несущественно.
- Bind-mount'ов нет → VirtioFS/gRPC-FUSE в горячем пути не участвуют. Postgres-конфиг — дефолт
  (shared_buffers 128MB, effective_cache_size 4GB) — для текущего масштаба достаточен.
- Реальные факторы производительности: **не Docker**, а хост-конкуренция (AutoClaw/браузеры),
  отсутствие индексов на ряде таблиц (§5), тяжёлые JS-бандлы (§4).

## 3. API-замеры (baseline «до»)

| Эндпоинт | Медиана, мс | p95, мс | p99, мс |
|---|---|---|---|
| /api/users/me | 8 | 10 | 10 |
| /api/tasks | 6 | 7 | 7 |
| /api/chat/channels | 6 | 7 | 7 |
| /api/vacations | 3 | 3 | 3 |
| /api/tickets | 4 | 6 | 6 |
| /api/news | 4 | 5 | 5 |
| /api/knowledge | 4 | 4 | 4 |
| /api/documents | 5 | 7 | 7 |
| /api/birthdays | 3 | 3 | 3 |
| /api/notifications | 3 | 3 | 3 |
| /api/tasks/stats | 5 | 5 | 5 |
| /api/events | 400 (нет query) | — | — |
| /login (HTML) | 2 | 3 | 3 |
| /dashboard (HTML) | 13 | 18 | 18 |
| /tasks (HTML) | 16 | 20 | 20 |

Примечания: /api/events → 400 без обязательного query-параметра (проверить валидацию, P-5);
«холодные» запросы 4–100 мс (прогрев). Повторный прогон: `pnpm perf:bench` (портал должен быть поднят).

## 4. Бандлы Next.js (prod, Turbopack, 50 JS + 2 CSS = 2.0 MB raw)

- **admin/employees: 419 KB gz** — превышение ×1.4–2 (xlsx 440 KB raw, статический импорт).
- Редакторы news/knowledge: 305 KB gz (react-markdown 112 KB raw, статический импорт).
- Большинство страниц 240–283 KB gz (у верхней границы); главная 199 KB gz — в норме.
- Framework-оверхед 183 KB gz/страницу (react-dom + scheduler + core-js 112 KB + ui-слой).
- Ручного code-splitting нет (next/dynamic = 0).
- Мёртвые зависимости: recharts, react-day-picker (+date-fns-jalali), sonner, vaul (в бандл не попадают).

## 5. БД: индексы (12 рекомендаций, HIGH)

| Индекс | Таблица (поля) | Эффект |
|---|---|---|
| idx_vacations_user_status_type_start | vacations (user_id, status, type, start_date DESC) | мои отпуска + баланс |
| idx_vacations_status_created | vacations (status, created_at DESC) | админ-список |
| idx_tickets_author_status_created | tickets (author_id, status, created_at DESC) | мои заявки |
| idx_chat_channel_members_user | chat_channel_members (user_id) | список чатов (сейчас Seq Scan 485 строк) |
| idx_news_status_pinned_published | news (status, is_pinned DESC, published_at DESC, created_at DESC) | главная страница |
| idx_documents_category_created | documents (category, created_at DESC) | каталог |
| idx_knowledge_pub_cat_updated | knowledge_articles (is_published, category, updated_at DESC) | список статей |
| idx_task_comments_task_created | task_comments (task_id, created_at) | комментарии (сейчас без индексов) |
| idx_tasks_creator_updated | tasks (creator_id, updated_at DESC) | myTasks-дашборд |
| idx_task_participants_user | task_participants (user_id) | ветка watcher |
| + FK-индексы (14 полей) | chat_messages(author_id, reply_to_id), news(author_id) и др. | ON DELETE без Seq Scan |
| pg_trgm GIN | users(first_name,last_name,email), tasks(title), documents(title), knowledge(title) | ILIKE %q% |

Существующие индексы (tasks assignee+status, chat_messages channel+created, notifications user+read+created)
корректны и используются (Index Scan подтверждён EXPLAIN). При ×100 объёмов Seq Scan+Sort станут
первым узким местом; pg_trgm обязателен для поиска.

## 6. План (Фаза 4 — оптимизация, ранжир)

1. **P-1 (High)**: бандлы — xlsx и react-markdown в next/dynamic, убрать core-js (browserslist), lazy-диалоги admin/users, удалить мёртвые зависимости.
2. **P-2 (High)**: миграция с 12 CREATE INDEX + pg_trgm (по одному коммиту на модуль, `db:generate` → пустая миграция проверяется).
3. **P-3 (Medium)**: проверить пул соединений приложения (drizzle/Pool) — единственный реальный «Docker-налог».
4. **P-5 (Low)**: /api/events — проверить валидацию query.
5. **P-6 (Low)**: SSE-замер (<2 с) отдельным инструментом.
6. **P-4 (Info)**: выключить лишний Homebrew postgres :5432 (мешает compose 5432:5432), почистить 24 exited-контейнера.

## 7. Как перезамерять (после оптимизаций)

```bash
pnpm build && PORT=3001 pnpm start   # прод-сборка
pnpm perf:bench                      # API/страницы → .cluster/.../perf-results.md
# БД: перезапустить _perf-db.ts (копия рядом с subagent_04.md) + pg_stat_user_tables за неделю
# бандлы: du -h .next/static/chunks/*.js | sort -rh | head
```
