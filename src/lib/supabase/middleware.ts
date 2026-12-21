import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"
import { getPublicEnv } from "@/lib/env"

const PUBLIC_PATHS = ["/login", "/register", "/auth"]
const AUTH_PAGES = ["/login", "/register"]

function startsWithAny(pathname: string, prefixes: string[]) {
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`))
}

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request })
  const { supabaseUrl, supabaseAnonKey } = getPublicEnv()

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        )
      },
    },
  })

  // Jangan taruh kode apa pun di antara createServerClient dan getClaims.
  // getClaims menyegarkan token yang kedaluwarsa dan memverifikasi JWT; dengan signing key
  // asimetris ini tanpa panggilan ke server Auth di setiap klik.
  const { data } = await supabase.auth.getClaims()
  const user = data?.claims.sub ? data.claims : null

  const { pathname } = request.nextUrl

  if (!user && !startsWithAny(pathname, PUBLIC_PATHS)) {
    const url = request.nextUrl.clone()
    url.pathname = "/login"
    url.search =
      pathname === "/"
        ? ""
        : `?next=${encodeURIComponent(pathname + request.nextUrl.search)}`
    return redirectWithCookies(url, response)
  }

  if (user && (pathname === "/" || startsWithAny(pathname, AUTH_PAGES))) {
    const url = request.nextUrl.clone()
    url.pathname = "/dashboard"
    url.search = ""
    return redirectWithCookies(url, response)
  }

  return response
}

function redirectWithCookies(url: URL, from: NextResponse) {
  const redirect = NextResponse.redirect(url)
  from.cookies.getAll().forEach((cookie) => {
    redirect.cookies.set(cookie.name, cookie.value)
  })
  return redirect
}
