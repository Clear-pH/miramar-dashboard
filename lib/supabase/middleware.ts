import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Refresh the session
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // API routes are default-deny: no session -> 401. Only login/logout (/api/auth)
  // and the cron endpoints (own CRON_SECRET bearer check) are reachable signed out.
  // Routes still enforce their own role checks on top of this.
  const path = request.nextUrl.pathname;
  if (
    !user &&
    path.startsWith("/api") &&
    !path.startsWith("/api/auth/") &&
    !path.startsWith("/api/cron/")
  ) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  // Unauthenticated users -> redirect to /login
  if (
    !user &&
    !request.nextUrl.pathname.startsWith("/login") &&
    !request.nextUrl.pathname.startsWith("/auth") &&
    !request.nextUrl.pathname.startsWith("/_next") &&
    !request.nextUrl.pathname.startsWith("/favicon") &&
    !request.nextUrl.pathname.startsWith("/api")
  ) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  // The Supabase project is shared with the Gracewater dashboard (2026-12-04):
  // its users live in the same auth pool but have no `profiles` row, only a
  // `gracewater_members` row. A signed-in user without a profile is not a
  // Mira Mar user: sign them out and refuse. Cron + login/logout stay open.
  if (
    user &&
    !path.startsWith("/api/auth/") &&
    !path.startsWith("/api/cron/") &&
    !path.startsWith("/auth") &&
    !path.startsWith("/_next")
  ) {
    const { data: member } = await supabase
      .from("profiles")
      .select("id")
      .eq("id", user.id)
      .maybeSingle();

    if (!member) {
      await supabase.auth.signOut();
      const denied = path.startsWith("/api")
        ? NextResponse.json({ error: "No access" }, { status: 403 })
        : (() => {
            const url = request.nextUrl.clone();
            url.pathname = "/login";
            url.search = "?error=no_access";
            return NextResponse.redirect(url);
          })();
      // carry the cleared session cookies onto the response we return
      supabaseResponse.cookies.getAll().forEach((c) => denied.cookies.set(c));
      return denied;
    }
  }

  // Authenticated users at /login -> redirect to dashboard
  if (user && request.nextUrl.pathname.startsWith("/login")) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  // Role / permission enforcement for protected pages (API routes enforce their own).
  // /admin/*          -> role = admin
  // /reconciliation/* -> role = admin OR can_reconcile
  if (user) {
    const needsAdmin = path === "/admin" || path.startsWith("/admin/");
    const needsReconcile =
      path === "/reconciliation" || path.startsWith("/reconciliation/");

    if (needsAdmin || needsReconcile) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role, can_reconcile")
        .eq("id", user.id)
        .single();

      const isAdmin = profile?.role === "admin";
      const allowed = needsAdmin ? isAdmin : isAdmin || !!profile?.can_reconcile;

      if (!allowed) {
        const url = request.nextUrl.clone();
        url.pathname = "/";
        url.search = "?denied=1";
        return NextResponse.redirect(url);
      }
    }
  }

  return supabaseResponse;
}
