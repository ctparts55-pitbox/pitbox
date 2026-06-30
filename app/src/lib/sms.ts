/**
 * Интеграция с sms.ru
 * Документация: https://sms.ru/api
 */

const SMSRU_API_URL = 'https://sms.ru/sms/send';

interface SmsResult {
  success: boolean;
  error?: string;
}

/**
 * Отправить SMS через sms.ru
 * @param phone — номер в формате 79991234567
 * @param message — текст SMS
 * @param apiKey — ключ sms.ru (системный или владельца)
 */
export async function sendSms(
  phone: string,
  message: string,
  apiKey?: string
): Promise<SmsResult> {
  const key = apiKey || process.env.SMSRU_API_KEY;
  if (!key) {
    console.error('[SMS] API-ключ sms.ru не указан');
    return { success: false, error: 'API-ключ не настроен' };
  }

  // В dev-режиме — не отправляем реальные SMS
  if (process.env.NODE_ENV === 'development') {
    console.log(`[SMS DEV] → ${phone}: ${message}`);
    return { success: true };
  }

  try {
    const params = new URLSearchParams({
      api_id: key,
      to: normalizePhone(phone),
      msg: message,
      json: '1',
    });

    const response = await fetch(`${SMSRU_API_URL}?${params.toString()}`);
    const data = await response.json();

    // sms.ru: status_code 100 = успешно
    if (data.status_code === 100) {
      return { success: true };
    }

    console.error('[SMS] Ошибка sms.ru:', data);
    return { success: false, error: `sms.ru error: ${data.status_code}` };
  } catch (err) {
    console.error('[SMS] Ошибка отправки:', err);
    return { success: false, error: 'Ошибка соединения с sms.ru' };
  }
}

/** Генерация 4-значного кода */
export function generateCode(): string {
  return Math.floor(1000 + Math.random() * 9000).toString();
}

/** Нормализация номера: +7 (999) 123-45-67 → 79991234567 */
export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('8') && digits.length === 11) {
    return '7' + digits.slice(1);
  }
  if (digits.startsWith('+')) {
    return digits.slice(1);
  }
  return digits;
}

/** Валидация российского номера */
export function isValidRussianPhone(phone: string): boolean {
  const digits = normalizePhone(phone);
  return /^7\d{10}$/.test(digits);
}
