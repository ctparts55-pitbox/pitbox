import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/auth';

const PUBLIC_PATHS = [
  '/auth',
  '/api/auth',
  '/_next',
  '/favicon.ico',
  '/manifest.json',
  '/icons',
];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Пропускаем публичные пути
  if (PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  // Корневая — тоже публичная (лендинг)
  if (pathname === '/') {
    return NextResponse.next();
  }

  // Проверяем JWT из cookie
  const token = req.cookies.get('pitbox-token')?.value;
  if (!token) {
    return NextResponse.redirect(new URL('/auth/owner', req.url));
  }

  const session = await verifyToken(token);
  if (!session) {
    const response = NextResponse.redirect(new URL('/auth/owner', req.url));
    response.cookies.delete('pitbox-token');
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
