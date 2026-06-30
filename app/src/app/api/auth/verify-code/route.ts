import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { normalizePhone } from '@/lib/sms';
import {
  getSmsCode,
  deleteSmsCode,
  incrementFailedAttempts,
  resetFailedAttempts,
} from '@/lib/redis';
import { prisma } from '@/lib/prisma';
import { createToken, setAuthCookie } from '@/lib/auth';

const MAX_ATTEMPTS = 5;

const verifySchema = z.object({
  phone: z.string().min(10).max(20),
  code: z.string().length(4),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = verifySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Некорректные данные' },
        { status: 400 }
      );
    }

    const phone = normalizePhone(parsed.data.phone);
    const { code } = parsed.data;

    // Проверяем количество неверных попыток
    const failCount = await incrementFailedAttempts(phone);
    if (failCount > MAX_ATTEMPTS) {
      await deleteSmsCode(phone);
      return NextResponse.json(
        { error: 'Слишком много попыток. Запросите новый код' },
        { status: 429 }
      );
    }

    // Получаем сохранённый код из Redis
    const savedCode = await getSmsCode(phone);
    if (!savedCode) {
      return NextResponse.json(
        { error: 'Код истёк. Запросите новый' },
        { status: 400 }
      );
    }

    // Сравниваем коды
    if (savedCode !== code) {
      return NextResponse.json(
        { error: 'Неверный код' },
        { status: 400 }
      );
    }

    // Код верный — очищаем
    await deleteSmsCode(phone);
    await resetFailedAttempts(phone);

    // Ищем или создаём пользователя
    let user = await prisma.user.findUnique({
      where: { phone },
    });

    const isNewUser = !user;

    if (!user) {
      user = await prisma.user.create({
        data: {
          phone,
          phoneVerified: true,
        },
      });
    } else {
      await prisma.user.update({
        where: { id: user.id },
        data: {
          phoneVerified: true,
          lastLoginAt: new Date(),
        },
      });
    }

    // Проверяем: есть ли у пользователя организация (роль OWNER)?
    const ownerMembership = await prisma.organizationMember.findFirst({
      where: {
        userId: user.id,
        role: 'OWNER',
        deletedAt: null,
      },
      include: {
        organization: true,
      },
    });

    // Создаём JWT
    const token = await createToken({
      userId: user.id,
      phone: user.phone,
    });

    // Устанавливаем cookie
    await setAuthCookie(token);

    return NextResponse.json({
      success: true,
      isNewUser,
      hasOrganization: !!ownerMembership,
      user: {
        id: user.id,
        phone: user.phone,
        firstName: user.firstName,
        lastName: user.lastName,
      },
    });
  } catch (err) {
    console.error('[verify-code]', err);
    return NextResponse.json(
      { error: 'Внутренняя ошибка сервера' },
      { status: 500 }
    );
  }
}
