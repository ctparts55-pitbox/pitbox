import { getSession } from '@/lib/auth';
import { redirect } from 'next/navigation';

export default async function SetupPage() {
  const session = await getSession();
  if (!session) redirect('/auth/owner');

  return (
    <main className="min-h-screen bg-background-light p-6 dark:bg-background-dark">
      <div className="mx-auto max-w-lg">
        <div className="card">
          <h1 className="text-h2 font-bold text-primary dark:text-white">
            Настройка автосервиса
          </h1>
          <p className="mt-2 text-body text-slate-600 dark:text-slate-400">
            Этот модуль будет создан на следующем этапе.
          </p>
        </div>
      </div>
    </main>
  );
}
