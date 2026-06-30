#!/bin/bash
# ============================================
# PIT-BOX: Ежедневный бэкап PostgreSQL
# Cron: 0 3 * * * /opt/pitbox/backups/backup.sh
# ============================================

set -euo pipefail

BACKUP_DIR="/opt/pitbox/backups/dumps"
DATE=$(date +%Y%m%d_%H%M)
KEEP_DAILY=7
KEEP_WEEKLY=4

mkdir -p "$BACKUP_DIR"

echo "[$(date)] Начинаю бэкап..."

docker exec pitbox-postgres pg_dump \
  -U pitbox_admin \
  -d pitbox \
  --format=custom \
  --compress=9 \
  > "$BACKUP_DIR/pitbox_${DATE}.dump"

echo "[$(date)] Бэкап создан: pitbox_${DATE}.dump"

# Удаляем дневные бэкапы старше $KEEP_DAILY дней
find "$BACKUP_DIR" -name "pitbox_*.dump" -mtime +$KEEP_DAILY -delete

echo "[$(date)] Старые бэкапы удалены. Готово."

# TODO: Загрузка в Яндекс Object Storage (бакет pitbox-backups)
# aws s3 cp "$BACKUP_DIR/pitbox_${DATE}.dump" \
#   s3://pitbox-backups/ \
#   --endpoint-url=https://storage.yandexcloud.net
