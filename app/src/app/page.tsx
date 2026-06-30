import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-primary px-6 text-center">
      <div className="mb-8">
        <h1 className="mb-2 text-4xl font-bold tracking-tight text-white">
          Pit-Box
        </h1>
        <p className="text-lg text-blue-200">
          CRM для автосервисов
        </p>
      </div>

      <div className="flex w-full max-w-xs flex-col gap-3">
        <Link href="/auth/owner" className="btn-accent w-full text-center">
          Войти как владелец
        </Link>
        <Link href="/auth/client" className="btn-ghost w-full text-center !text-blue-200 hover:!bg-white/10">
          Я клиент автосервиса
        </Link>
      </div>

      <footer className="mt-auto pb-6 pt-12">
        <p className="text-caption text-blue-300/60">
          Разработано:{' '}
          <a
            href="https://vk.com/ultra_sto"
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-blue-200"
          >
            Касайханов Ерлан
          </a>
        </p>
      </footer>
    </main>
  );
}
