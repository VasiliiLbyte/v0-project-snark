# СНАРК на Ubuntu

Регламент для отдельного стенда портала в корпоративной сети и VPN. Компоненты стенда — один Next.js, PostgreSQL 16, локальный RustFS и Caddy. Для переключения рабочего сервера действует отдельный этап [SYNC-SERVER](DECISIONS.md#snark-004-2026-08-25--sync-server-отложен-оператором).

## Подготовка

1. Ubuntu Server 24.04 LTS, Docker Engine с Compose и Buildx. Образы рассчитаны на `linux/amd64`. Сборщику нужен доступ к реестрам образов, npm и шрифтам Next.js.
2. Назначьте два внутренних DNS-имени, одно для портала, второе для файлов. Оба указывают на внутренний IP Ubuntu. Установите цепочку сертификатов для обоих имён в `/srv/snark/tls/fullchain.pem` и ключ в `/srv/snark/tls/privkey.pem`. Клиентские устройства должны доверять корпоративному УЦ. Разрешите TCP 443 со стороны офиса и VPN.
3. Создайте каталоги. RustFS в закреплённом образе работает с UID и GID `10001`.

   ```bash
   sudo install -d -m 0750 /srv/snark/data/postgres /srv/snark/tls
   sudo install -d -o 10001 -g 10001 -m 0750 /srv/snark/data/rustfs
   sudo test -e /srv/snark/.env.local || sudo install -o "$(id -un)" -g "$(id -gn)" -m 0600 .env.production.example /srv/snark/.env.local
   ```

4. Заполните `/srv/snark/.env.local`. Укажите SHA релиза в `SNARK_RELEASE`, внутренний IP в `SNARK_BIND_IP`, имена и HTTPS-адреса. Сгенерируйте отдельные пароли PostgreSQL и JWT-секреты командой `openssl rand -hex 32` для каждого значения. Задайте две разные пары S3-ключей. Учётка RustFS с правами администратора используется при инициализации бакета, портал получает права на свой бакет.

## Первый запуск

Из каталога проверенного релиза выполните команды ниже. Первое применение миграций и создание учёток выполняются на чистой базе.

```bash
dc() { docker compose --env-file /srv/snark/.env.local -f compose.ubuntu.yml "$@"; }

dc config --quiet
dc --profile setup build portal portal-tools
dc up -d --wait postgres rustfs
dc run --rm s3-init
dc run --rm portal-tools
dc run --rm portal-tools pnpm init:users
dc up -d --wait caddy
dc ps
```

Caddy публикует только HTTPS. Через файловое имя доступны запросы к объектам закрытого бакета. RustFS разрешает CORS с адреса портала. Подписанные ссылки используют файловое HTTPS-имя, а серверные операции идут по внутреннему адресу Docker.

Проверьте вход, обновление сессии, отправку обращения со снимком и его просмотр. Для пилота «Замечания цеха» создайте участок, задайте `SHOP_REMARKS_PILOT_CONFIG` по [инструкции](../README.md#стенд-замечания-цеха) и примените окружение через `dc up -d portal`. Проверьте регистрацию, назначение и скачивание PDF/STEP. В журналах для диагностики используйте `dc logs --tail 100 portal caddy rustfs`.

## Пилотный HTTPS-доступ по IP

Для пилота в локальной подсети выпустите сертификат с IP в поле SAN через выделенный локальный УЦ. Разместите серверный сертификат и ключ в тех же файлах в `SNARK_TLS_DIR`. Клиентам передайте публичный сертификат УЦ и его SHA-256 для проверки перед добавлением в доверенные. В `.env.local` задайте внутренний IP в `SNARK_BIND_IP`, `PORTAL_HOST` и `S3_HOST`, адрес `https://<IP>` в `PORTAL_ORIGIN` и `S3_PUBLIC_ENDPOINT`, фактическую подсеть в `SNARK_LAN_CIDR`. Используйте тот же порядок запуска с этим определением `dc`:

```bash
dc() { docker compose --env-file /srv/snark/.env.local -f compose.ubuntu.yml -f compose.ubuntu.ip.yml "$@"; }
```

Порт 443 слушает указанный IP. Caddy допускает подключения из заданной подсети и отдаёт вложения по подписанным ссылкам с того же адреса. При переходе на два DNS-имени заполните адреса и сертификат по разделу «Подготовка», верните основное определение `dc` и выполните `dc up -d --wait caddy`.

## Обновление, копия и откат

Перед обновлением сохраните предыдущий SHA, файл окружения в защищённом хранилище и согласованную копию данных. Следующие команды приостанавливают приём запросов на время копирования. Пример использует стандартный путь данных.

```bash
(
  set -eu
  umask 077
  backup_dir="$PWD/snark-backup-$(date +%Y%m%d-%H%M%S)"
  mkdir "$backup_dir"
  trap 'dc up -d --wait caddy' EXIT
  dc stop caddy portal rustfs
  dc exec -T postgres pg_dump -U postgres -Fc snark_portal > "$backup_dir/postgres.dump"
  dc exec -T postgres pg_restore --list < "$backup_dir/postgres.dump" >/dev/null
  sudo tar --numeric-owner -C /srv/snark/data -cpf - rustfs > "$backup_dir/rustfs.tar"
)
```

Скопируйте оба архива за пределы сервера. Для проверки восстановления выберите отдельный Compose-проект, другой каталог данных и другой адрес стенда. Распакуйте том RustFS с сохранением владельцев. Поднимите чистый PostgreSQL с теми же ролями и восстановите архив командой `pg_restore --exit-on-error -U postgres -d snark_portal`. Сверьте записи и откройте исходные вложения.

Для обновления укажите новый SHA, соберите образы, примените миграции через `dc run --rm portal-tools` и выполните `dc up -d --wait caddy`. Для отката приложения верните предыдущий SHA и запустите соответствующий образ. Если миграция несовместима со старой сборкой, восстановите согласованную копию базы и S3 в отдельном окружении и проверьте её перед переключением. Зафиксируйте SHA и результат смоука в журнале.

## Выкладка через отдельный SSH-ключ

На пилоте `192.168.3.204` учётная запись `snark-deploy` принимает только четыре команды через закреплённый SSH-ключ. Клиент использует SSH-алиас `snark-ubuntu-204`, проверяет известный ключ сервера и берёт закрытый ключ из `~/.ssh/snark-ubuntu-204-release`.

```bash
python3 deploy/ubuntu/access/client.py status
python3 deploy/ubuntu/access/client.py build
python3 deploy/ubuntu/access/client.py deploy <идентификатор из строки READY>
python3 deploy/ubuntu/access/client.py backup <тот же идентификатор> /защищённый/каталог/snark-backup.cms
```

Сборка берёт текущие файлы портала из рабочей копии, включая новые файлы проекта. На стенде Dockerfile, Compose и Caddy загружаются из шаблона `/etc/snark-deploy/template` с правами `root`. Обновление шаблона выполняет администратор действующего стенда. Учётная запись выкладки входит только в одноимённую группу. SSH запрещает оболочку и перенаправление портов. Единственная команда `sudo` для неё — `/usr/local/sbin/snark-deploy-gateway` без аргументов.

Сборка проверяет сохранность ранее применённых миграций и читаемость журнала Drizzle внутри контейнера. Перед выкладкой сценарий сохраняет PostgreSQL и RustFS, проверяет восстановление базы и держит HTTPS закрытым до проверки новой сборки. При сбое до публикации он возвращает прежний релиз. Копия CMS зашифрована отдельным сертификатом резервного копирования. Для восстановления вне сервера нужны соответствующий сертификат и закрытый ключ из `~/.ssh/snark-ubuntu-204-release-backup.*`.

Для отзыва доступа администратор удаляет ключ из `/var/lib/snark-deploy/.ssh/authorized_keys`. Сценарий первоначальной установки и исходники шлюза лежат в [`deploy/ubuntu/access/`](../deploy/ubuntu/access/).
