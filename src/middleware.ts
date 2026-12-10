import NextAuth from 'next-auth'
import { NextResponse } from 'next/server'
import { authConfig } from '@/lib/auth.config'

const { auth } = NextAuth(authConfig)

const ALLOWED_ORIGINS = new Set([
  'http://localhost:8080',
  'http://localhost:3000',
  'http://localhost:5173',
  'https://localhost'
])

const HYBRID_API_PREFIXES = [
  '/api/v1/',
  '/api/agenda/app',
  '/api/equipo/app',
  '/api/obra/app',
  '/api/tipo-orden-trabajo/app'
]

function getAllowedOrigin(request: Request) {
  const origin = request.headers.get('origin')
  return origin && ALLOWED_ORIGINS.has(origin) ? origin : null
}

function isHybridApiRoute(pathname: string) {
  return HYBRID_API_PREFIXES.some(prefix => pathname === prefix || pathname.startsWith(prefix))
}

export default auth(request => {
  const pathname = request.nextUrl?.pathname || ''
  const allowedOrigin = getAllowedOrigin(request)

  if (/^\/(en|fr|ar)\/login\/?$/i.test(pathname)) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  if (request.method === 'OPTIONS') {
    return new NextResponse(null, {
      status: 200,
      headers: {
        ...(allowedOrigin ? { 'Access-Control-Allow-Origin': allowedOrigin } : {}),
        'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-session-token, x-session-id',
        'Access-Control-Allow-Credentials': 'true'
      }
    })
  }

  const isLoggedIn = !!request.auth?.user

  if (pathname.startsWith('/api/auth') || pathname === '/api/v1/login') {
    return NextResponse.next()
  }

  if (isHybridApiRoute(pathname)) {
    return NextResponse.next()
  }

  if (pathname.startsWith('/api')) {
    if (!isLoggedIn) {
      return NextResponse.json(
        { error: 'No autenticado' },
        {
          status: 401,
          headers: allowedOrigin
            ? { 'Access-Control-Allow-Origin': allowedOrigin, 'Access-Control-Allow-Credentials': 'true' }
            : undefined
        }
      )
    }
    const response = NextResponse.next()
    if (allowedOrigin) {
      response.headers.set('Access-Control-Allow-Origin', allowedOrigin)
      response.headers.set('Access-Control-Allow-Credentials', 'true')
    }
    return response
  }

  const isLoginRoute = pathname === '/login' || pathname.startsWith('/login/')
  if (!isLoggedIn && !isLoginRoute) {
    const loginUrl = new URL('/login', request.url)
    const target = `${pathname}${request.nextUrl.search || ''}`
    if (target && target !== '/') {
      loginUrl.searchParams.set('callbackUrl', target)
    }
    return NextResponse.redirect(loginUrl)
  }

  if (isLoggedIn && isLoginRoute) {
    return NextResponse.redirect(new URL('/', request.url))
  }

  const response = NextResponse.next()
  if (allowedOrigin) {
    response.headers.set('Access-Control-Allow-Origin', allowedOrigin)
    response.headers.set('Access-Control-Allow-Credentials', 'true')
  }
  return response
})

export const config = {
  matcher: ['/((?!.+\\.[\\w]+$|_next).*)', '/', '/(api|trpc)(.*)']
}
