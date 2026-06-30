import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sendSms, generateCode, normalizePhone, isValidRussianPhone } from '@/lib/sms';
import {
  saveSmsCode,
  checkSmsRateLimit,
  checkSmsDailyLimit,
} from '@/lib/redis';

const sendCodeSchema = z.object({
  phone: z.string().min(10).max(20),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = sendCodeSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Некорректный номер телефона' },
        { status: 400 }
      );
    }

    const phone = normalizePhone(parsed.data.phone);

    if (!isValidRussianPhone(phone)) {
      return NextResponse.json(
        { error: 'Введите российский номер телефона' },
        { status: 400 }
      );
    }

    // Rate-limit: 1 SMS в 60 секунд
    const rateOk = await checkSmsRateLimit(phone);
    if (!rateOk) {
      return NextResponse.json(
        { error: 'Подождите минуту перед повторной отправкой' },
        { status: 429 }
      );
    }

    // Дневной лимит: 5 SMS
    const dailyOk = await checkSmsDailyLimit(phone);
    if (!dailyOk) {
      return NextResponse.json(
        { error: 'Превышен лимит SMS на сегодня. Попробуйте завтра' },
        { status: 429 }
      );
    }

    const code = generateCode();

    // Сохраняем код в Redis (5 минут)
    await saveSmsCode(phone, code);

    // Отправляем SMS
    const result = await sendSms(phone, `Pit-Box: ваш код — ${code}`);

    if (!result.success) {
      return NextResponse.json(
        { error: 'Не удалось отправить SMS. Попробуйте позже' },
        { status: 500 }
      );
    }

    // В dev-режиме возвращаем код (для отладки)
    const devCode = process.env.NODE_ENV === 'development' ? code : undefined;

    return NextResponse.json({
      success: true,
      message: 'Код отправлен',
      ...(devCode && { devCode }),
    });
  } catch (err) {
    console.error('[send-code]', err);
    return NextResponse.json(
      { error: 'Внутренняя ошибка сервера' },
      { status: 500 }
    );
  }
}
