# PIT-BOX — Деплой на VPS (Фаза 1)

## Что имеем после установки

- PostgreSQL 16 с RLS-изоляцией и ограниченным пользователем
- Redis 7 для SMS-кодов и rate-limiting
- Caddy с автоматическим HTTPS для pit-box.ru
- Next.js 14 приложение с SMS-авторизацией
- PWA-манифест для установки на телефон

---

## Шаг 1: Подготовка VPS

Подключитесь к серверу и выполните:

```bash
# Обновляем систему
sudo apt update && sudo apt upgrade -y

# Docker
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER

# Docker Compose (plugin)
sudo apt install -y docker-compose-plugin

# Перелогинимся для применения группы docker
exit
```

Зайдите снова по SSH и проверьте:

```bash
docker --version
docker compose version
```

---

## Шаг 2: DNS

В панели управления доменом pit-box.ru создайте A-запись:

```
pit-box.ru → IP_ВАШЕГО_СЕРВЕРА
```

Caddy автоматически получит SSL-сертификат при первом запуске.

---

## Шаг 3: Перенос файлов

Вариант А — через Git (рекомендуется):

```bash
# На VPS
sudo mkdir -p /opt/pitbox
sudo chown $USER:$USER /opt/pitbox

# На локальной машине — запушьте проект в репозиторий, затем:
# На VPS:
cd /opt
git clone ВАШ_РЕПОЗИТОРИЙ pitbox
```

Вариант Б — через scp:

```bash
# На локальной машине
scp -r pitbox/ user@IP_СЕРВЕРА:/opt/pitbox/
```

---

## Шаг 4: Генерация секретов и .env

```bash
cd /opt/pitbox

# Генерируем безопасные пароли
DB_ADMIN_PASS=$(openssl rand -base64 24)
DB_APP_PASS=$(openssl rand -base64 24)
JWT_SEC=$(openssl rand -base64 48)

cat > .env << EOF
DB_ADMIN_PASSWORD=${DB_ADMIN_PASS}
DB_PASSWORD=${DB_APP_PASS}
JWT_SECRET=${JWT_SEC}
SMSRU_API_KEY=ВАШ_КЛЮЧ_ОТ_SMSRU
SUPERADMIN_PHONE=+77001234567
EOF

echo "=== СОХРАНИТЕ ЭТИ ДАННЫЕ ==="
cat .env
echo "==========================="
```

Замените `SMSRU_API_KEY` на реальный ключ из личного кабинета sms.ru.

---

## Шаг 5: Права на скрипты

```bash
chmod +x /opt/pitbox/postgres/init.sh
chmod +x /opt/pitbox/backups/backup.sh
```

---

## Шаг 6: Установка зависимостей и первая сборка

```bash
cd /opt/pitbox/app

# Устанавливаем Node.js 20 (если нет)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# Устанавливаем зависимости и генерируем Prisma клиент
npm ci
npx prisma generate
```

---

## Шаг 7: Запуск

```bash
cd /opt/pitbox
docker compose up -d
```

Проверьте статус:

```bash
docker compose ps
docker compose logs -f app     # логи приложения
docker compose logs -f postgres # логи БД
docker compose logs -f caddy    # логи веб-сервера
```

Все 4 контейнера должны быть в состоянии `running` / `healthy`.

---

## Шаг 8: Проверка

```bash
# HTTPS работает?
curl -I https://pit-box.ru

# БД инициализирована?
docker compose exec postgres psql -U pitbox_admin -d pitbox -c "\\dt"

# RLS включён?
docker compose exec postgres psql -U pitbox_admin -d pitbox -c "
  SELECT tablename, rowsecurity
  FROM pg_tables
  WHERE schemaname = 'public' AND rowsecurity = true;
"

# Redis работает?
docker compose exec redis redis-cli ping
```

---

## Шаг 9: Бэкапы (cron)

```bash
# Добавляем ежедневный бэкап в 03:00
(crontab -l 2>/dev/null; echo "0 3 * * * /opt/pitbox/backups/backup.sh >> /var/log/pitbox-backup.log 2>&1") | crontab -

# Проверяем
crontab -l
```

---

## Шаг 10: Иконки PWA

Создайте два PNG-файла с логотипом Pit-Box:
- `app/public/icons/icon-192.png` (192×192)
- `app/public/icons/icon-512.png` (512×512)

После добавления пересоберите:

```bash
cd /opt/pitbox
docker compose build app
docker compose up -d app
```

---

## Структура проекта

```
/opt/pitbox/
├── docker-compose.yml          # оркестрация контейнеров
├── .env                        # секреты (не коммитить!)
├── .gitignore
├── app/                        # Next.js приложение
│   ├── Dockerfile
│   ├── package.json
│   ├── next.config.js
│   ├── tsconfig.json
│   ├── tailwind.config.ts
│   ├── postcss.config.js
│   ├── prisma/
│   │   └── schema.prisma       # модель данных
│   ├── public/
│   │   ├── manifest.json       # PWA
│   │   └── icons/
│   └── src/
│       ├── middleware.ts        # защита маршрутов
│       ├── app/
│       │   ├── layout.tsx
│       │   ├── page.tsx         # лендинг
│       │   ├── globals.css
│       │   ├── auth/owner/      # SMS-авторизация
│       │   ├── dashboard/       # заглушка (Фаза 1)
│       │   ├── setup/           # заглушка (Фаза 1)
│       │   └── api/auth/
│       │       ├── send-code/   # отправка SMS
│       │       ├── verify-code/ # проверка кода
│       │       └── logout/
│       └── lib/
│           ├── prisma.ts        # клиент + RLS-обёртка
│           ├── redis.ts         # коды + rate-limit
│           ├── sms.ts           # интеграция sms.ru
│           └── auth.ts          # JWT + cookies
├── caddy/
│   └── Caddyfile               # HTTPS + reverse proxy
├── postgres/
│   └── init.sh                 # схема БД + RLS + права
└── backups/
    └── backup.sh               # pg_dump ежедневно
```

---

## Полезные команды

```bash
# Логи в реальном времени
docker compose logs -f app

# Перезапуск приложения после изменений
docker compose build app && docker compose up -d app

# Зайти в БД
docker compose exec postgres psql -U pitbox_admin -d pitbox

# Ручной бэкап
/opt/pitbox/backups/backup.sh

# Полный перезапуск
docker compose down && docker compose up -d
```

---

## Следующий шаг

Когда всё работает — откройте новый чат:

```
Работаю над модулем [Регистрация организации + настройка сервиса].
Контекст — в спецификации.
Инфраструктура и SMS-авторизация — развёрнуты.
```
