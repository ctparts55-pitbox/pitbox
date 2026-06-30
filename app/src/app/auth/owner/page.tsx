'use client';

import { useState, useRef, useEffect, FormEvent } from 'react';
import { useRouter } from 'next/navigation';

type Step = 'phone' | 'code';

export default function OwnerAuthPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState(['', '', '', '']);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [countdown, setCountdown] = useState(0);

  const codeRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Таймер повторной отправки
  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  // Форматирование номера: +7 (999) 123-45-67
  function formatPhone(value: string): string {
    const digits = value.replace(/\D/g, '');
    let d = digits;

    // Если начинает с 8, заменяем на 7
    if (d.startsWith('8')) d = '7' + d.slice(1);
    // Если без 7, добавляем
    if (d.length > 0 && !d.startsWith('7')) d = '7' + d;

    if (d.length === 0) return '';
    if (d.length <= 1) return '+7';
    if (d.length <= 4) return `+7 (${d.slice(1)}`;
    if (d.length <= 7) return `+7 (${d.slice(1, 4)}) ${d.slice(4)}`;
    if (d.length <= 9) return `+7 (${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7)}`;
    return `+7 (${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7, 9)}-${d.slice(9, 11)}`;
  }

  function handlePhoneChange(value: string) {
    const digits = value.replace(/\D/g, '');
    if (digits.length <= 11) {
      setPhone(formatPhone(value));
      setError('');
    }
  }

  // Шаг 1: отправить код
  async function handleSendCode(e: FormEvent) {
    e.preventDefault();
    const digits = phone.replace(/\D/g, '');
    if (digits.length !== 11) {
      setError('Введите номер полностью');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/auth/send-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: digits }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || 'Ошибка отправки');
        return;
      }

      // DEV: показываем код в консоли
      if (data.devCode) {
        console.log('DEV CODE:', data.devCode);
      }

      setStep('code');
      setCountdown(60);
      // Фокус на первый инпут кода
      setTimeout(() => codeRefs.current[0]?.focus(), 100);
    } catch {
      setError('Не удалось отправить код');
    } finally {
      setLoading(false);
    }
  }

  // Ввод кода по одной цифре
  function handleCodeInput(index: number, value: string) {
    if (!/^\d*$/.test(value)) return;

    const newCode = [...code];
    newCode[index] = value.slice(-1);
    setCode(newCode);
    setError('');

    // Автопереход на следующий инпут
    if (value && index < 3) {
      codeRefs.current[index + 1]?.focus();
    }

    // Если все 4 цифры введены — автоотправка
    if (value && index === 3) {
      const fullCode = newCode.join('');
      if (fullCode.length === 4) {
        handleVerifyCode(fullCode);
      }
    }
  }

  function handleCodeKeyDown(index: number, key: string) {
    if (key === 'Backspace' && !code[index] && index > 0) {
      codeRefs.current[index - 1]?.focus();
    }
  }

  // Шаг 2: проверить код
  async function handleVerifyCode(fullCode: string) {
    const digits = phone.replace(/\D/g, '');
    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/auth/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: digits, code: fullCode }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || 'Ошибка проверки');
        setCode(['', '', '', '']);
        codeRefs.current[0]?.focus();
        return;
      }

      // Успешная авторизация → редирект
      if (data.hasOrganization) {
        router.push('/dashboard');
      } else {
        router.push('/setup');
      }
    } catch {
      setError('Не удалось проверить код');
      setCode(['', '', '', '']);
    } finally {
      setLoading(false);
    }
  }

  // Повторная отправка
  async function handleResend() {
    if (countdown > 0) return;
    setCode(['', '', '', '']);
    const digits = phone.replace(/\D/g, '');

    try {
      const res = await fetch('/api/auth/send-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: digits }),
      });
      const data = await res.json();

      if (res.ok) {
        setCountdown(60);
        codeRefs.current[0]?.focus();
        if (data.devCode) console.log('DEV CODE:', data.devCode);
      } else {
        setError(data.error || 'Ошибка повторной отправки');
      }
    } catch {
      setError('Не удалось отправить код');
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background-light px-6 dark:bg-background-dark">
      <div className="w-full max-w-sm">
        {/* Логотип */}
        <div className="mb-10 text-center">
          <h1 className="text-h1 font-bold text-primary dark:text-white">
            Pit-Box
          </h1>
          <p className="mt-1 text-small text-slate-500 dark:text-slate-400">
            Вход для владельцев автосервисов
          </p>
        </div>

        {/* Шаг 1: номер телефона */}
        {step === 'phone' && (
          <form onSubmit={handleSendCode} className="space-y-4">
            <div>
              <label htmlFor="phone" className="mb-1.5 block text-small font-medium text-slate-700 dark:text-slate-300">
                Номер телефона
              </label>
              <input
                id="phone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                autoFocus
                className="input-field text-center text-lg tracking-wider"
                placeholder="+7 (___) ___-__-__"
                value={phone}
                onChange={(e) => handlePhoneChange(e.target.value)}
              />
            </div>

            {error && (
              <p className="text-small text-red-500">{error}</p>
            )}

            <button
              type="submit"
              disabled={loading || phone.replace(/\D/g, '').length !== 11}
              className="btn-primary w-full"
            >
              {loading ? 'Отправка...' : 'Получить код'}
            </button>
          </form>
        )}

        {/* Шаг 2: ввод кода */}
        {step === 'code' && (
          <div className="space-y-4">
            <div className="text-center">
              <p className="text-small text-slate-600 dark:text-slate-400">
                Код отправлен на
              </p>
              <p className="mt-0.5 text-body font-semibold text-slate-800 dark:text-white">
                {phone}
              </p>
              <button
                onClick={() => { setStep('phone'); setCode(['', '', '', '']); setError(''); }}
                className="mt-1 text-small text-primary underline dark:text-blue-400"
              >
                Изменить
              </button>
            </div>

            {/* 4 инпута для кода */}
            <div className="flex justify-center gap-3">
              {code.map((digit, i) => (
                <input
                  key={i}
                  ref={(el) => { codeRefs.current[i] = el; }}
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleCodeInput(i, e.target.value)}
                  onKeyDown={(e) => handleCodeKeyDown(i, e.key)}
                  className="h-14 w-14 rounded-input border border-slate-200 bg-white text-center text-2xl font-bold text-slate-800 outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/20 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
                />
              ))}
            </div>

            {error && (
              <p className="text-center text-small text-red-500">{error}</p>
            )}

            {loading && (
              <p className="text-center text-small text-slate-500">Проверка...</p>
            )}

            {/* Повторная отправка */}
            <div className="text-center">
              {countdown > 0 ? (
                <p className="text-small text-slate-400">
                  Отправить повторно через {countdown} сек
                </p>
              ) : (
                <button
                  onClick={handleResend}
                  className="text-small font-medium text-primary underline dark:text-blue-400"
                >
                  Отправить код повторно
                </button>
              )}
            </div>
          </div>
        )}

        <footer className="mt-16 text-center">
          <p className="text-caption text-slate-400">
            Разработано:{' '}
            <a
              href="https://vk.com/ultra_sto"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-slate-600"
            >
              Касайханов Ерлан
            </a>
          </p>
        </footer>
      </div>
    </main>
  );
}
