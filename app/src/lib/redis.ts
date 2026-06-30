import Redis from 'ioredis';

const globalForRedis = globalThis as unknown as { redis: Redis };

export const redis =
  globalForRedis.redis ??
  new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: 3,
    retryStrategy(times) {
      if (times > 3) return null;
      return Math.min(times * 200, 2000);
    },
  });

if (process.env.NODE_ENV !== 'production') globalForRedis.redis = redis;

// ============================================
// SMS-коды: хранение и rate-limiting
// ============================================

const SMS_CODE_TTL = 300;        // 5 минут
const SMS_RATE_LIMIT_TTL = 60;   // 1 SMS в 60 секунд
const SMS_DAILY_LIMIT = 5;       // макс 5 SMS/день на номер
const SMS_DAILY_TTL = 86400;     // 24 часа

/** Сохранить SMS-код */
export async function saveSmsCode(phone: string, code: string): Promise<void> {
  await redis.setex(`sms:code:${phone}`, SMS_CODE_TTL, code);
}

/** Получить сохранённый код */
export async function getSmsCode(phone: string): Promise<string | null> {
  return redis.get(`sms:code:${phone}`);
}

/** Удалить код после успешной верификации */
export async function deleteSmsCode(phone: string): Promise<void> {
  await redis.del(`sms:code:${phone}`);
}

/** Проверить rate-limit (1 SMS в минуту) */
export async function checkSmsRateLimit(phone: string): Promise<boolean> {
  const key = `sms:rate:${phone}`;
  const exists = await redis.exists(key);
  if (exists) return false; // слишком часто
  await redis.setex(key, SMS_RATE_LIMIT_TTL, '1');
  return true;
}

/** Проверить дневной лимит (5 SMS/день) */
export async function checkSmsDailyLimit(phone: string): Promise<boolean> {
  const key = `sms:daily:${phone}`;
  const count = await redis.incr(key);
  if (count === 1) {
    await redis.expire(key, SMS_DAILY_TTL);
  }
  return count <= SMS_DAILY_LIMIT;
}

/** Счётчик неверных попыток ввода кода */
export async function incrementFailedAttempts(phone: string): Promise<number> {
  const key = `sms:fails:${phone}`;
  const count = await redis.incr(key);
  if (count === 1) {
    await redis.expire(key, SMS_CODE_TTL);
  }
  return count;
}

export async function resetFailedAttempts(phone: string): Promise<void> {
  await redis.del(`sms:fails:${phone}`);
}
