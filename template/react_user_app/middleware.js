import { activeTheme } from "@/utils/themeConfig";
import { NextResponse } from "next/server";
import { getDefaultLanguage, loadLanguages } from "./utils/serverUtils";

const SETTINGS_CACHE_TTL_MS = 5 * 1000;
const MAINTENANCE_FROM_COOKIE = "__maintenance_from";

let cachedMaintenanceMode = false;
let maintenanceCacheTimestamp = 0;

const isMaintenancePath = (pathname) => pathname === "/maintenance";

const readMaintenanceFromSettings = (settings) => {
  if (!Array.isArray(settings)) return false;
  const item = settings.find((entry) => entry?.name === "maintenance_mode");
  return item?.value === "1";
};

const isSafeInternalPath = (path) => {
  if (!path) return false;
  if (!path.startsWith("/")) return false;
  if (path.startsWith("//")) return false;
  return true;
};

const resolvePostMaintenancePath = (request) => {
  const from = request.cookies.get(MAINTENANCE_FROM_COOKIE)?.value;
  if (isSafeInternalPath(from)) return from;
  return "/";
};

const fetchMaintenanceMode = async ({ bypassCache = false } = {}) => {
  const now = Date.now();
  if (!bypassCache && now - maintenanceCacheTimestamp < SETTINGS_CACHE_TTL_MS) {
    return cachedMaintenanceMode;
  }

  const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (!baseUrl) return false;

  try {
    const response = await fetch(`${baseUrl}/get-settings`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });

    if (!response.ok) {
      if (response.status === 503) {
        cachedMaintenanceMode = true;
      }
      maintenanceCacheTimestamp = now;
      return cachedMaintenanceMode;
    }

    const payload = await response.json();
    const settings = payload?.data?.settings || payload?.data?.data?.settings;
    cachedMaintenanceMode = readMaintenanceFromSettings(settings);
    maintenanceCacheTimestamp = now;
    return cachedMaintenanceMode;
  } catch {
    return cachedMaintenanceMode;
  }
};

export async function middleware(request) {
  const token = request.cookies.get("token");
  const { pathname, search } = request.nextUrl;

  // New cookies for verification steps
  const personalInfo = request.cookies.get("personalInfo")?.value;
  const kycVerify = request.cookies.get("kycVerify")?.value;

  // ============================================
  // 1. LOCALE/LANGUAGE HANDLING (First Priority)
  // ============================================
  const response = NextResponse.next();

  // Check if locale cookie exists, if not set default
  const locale = request.cookies.get("NEXT_LOCALE")?.value;

  if (!locale) {
    const languages = await loadLanguages();
    const defaultLang = getDefaultLanguage(languages)?.locale || "en";
    response.cookies.set("NEXT_LOCALE", defaultLang, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365, // 1 year
    });
  }

  // ============================================
  // 2. EXCLUDE STATIC ASSETS & API ROUTES
  // ============================================
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/static") ||
    pathname.startsWith("/lang") ||
    pathname.startsWith("/locales") ||
    pathname === "/favicon.ico" ||
    pathname === "/favicon.png" ||
    pathname.endsWith(".json") ||
    pathname.endsWith(".css") ||
    pathname.endsWith(".js") ||
    pathname.endsWith(".woff") ||
    pathname.endsWith(".woff2") ||
    pathname.endsWith(".eot")
  ) {
    return response;
  }

  // ============================================
  // 3. GLOBAL MAINTENANCE MODE REDIRECT
  // ============================================
  const maintenanceMode = await fetchMaintenanceMode();
  const onMaintenancePath = isMaintenancePath(pathname);

  if (maintenanceMode && !onMaintenancePath) {
    const redirectUrl = new URL("/maintenance", request.url);
    const fromPath = `${pathname}${search || ""}`;
    const redirectResponse = NextResponse.redirect(redirectUrl);

    if (isSafeInternalPath(fromPath)) {
      redirectResponse.cookies.set(MAINTENANCE_FROM_COOKIE, fromPath, {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
      });
    }

    return redirectResponse;
  }

  if (!maintenanceMode && onMaintenancePath) {
    const destination = resolvePostMaintenancePath(request);
    const redirectResponse = NextResponse.redirect(new URL(destination, request.url));
    redirectResponse.cookies.delete(MAINTENANCE_FROM_COOKIE);
    return redirectResponse;
  }

  // ============================================
  // 4. REGISTRATION & VERIFICATION ROUTES
  // ============================================
  if (pathname.startsWith("/auth/register")) {
    return response;
  }
  if (pathname.startsWith("/auth/step-verification")) {
    return response;
  }

  // ============================================
  // 5. BLOCK AUTH ROUTES IF TOKEN EXISTS
  // ============================================
  if (
    token &&
    pathname.startsWith("/auth") &&
    !pathname.startsWith("/auth/step-verification")
  ) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  // Allow login + 2FA pages
  if (
    pathname === "/auth/login" ||
    pathname.startsWith("/auth/login/two-fa-verification-page")
  ) {
    return response;
  }

  // Allow access to login page
  if (pathname === "/auth/login") {
    return response;
  }

  // ============================================
  // 6. PROTECTED ROUTES AUTHENTICATION
  // ============================================
  const protectedPaths = ["/dashboard", "/profile", "/settings"];

  // Redirect unauthenticated users to login with callbackUrl
  if (!token && protectedPaths.some((path) => pathname.startsWith(path))) {
    const loginUrl = new URL("/auth/login", request.url);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // ============================================
  // 7. PERSONAL INFO + KYC VERIFICATION
  // ============================================
  const isProtected = protectedPaths.some((path) => pathname.startsWith(path));
  const needsVerification =
    isProtected && (personalInfo !== "true" || kycVerify !== "true");

  if (token && needsVerification) {
    return NextResponse.redirect(
      new URL("/auth/step-verification/success-status", request.url),
    );
  }

  // ============================================
  // 8. THEME REWRITING LOGIC
  // ============================================
  // This REWRITES the request. The URL in the browser remains "localhost:3000",
  // but Next.js serves the content from "/themes/theme-one/page.js".
  if (
    !pathname.startsWith("/auth") &&
    !protectedPaths.some((path) => pathname.startsWith(path)) &&
    !pathname.startsWith("/themes") &&
    !isMaintenancePath(pathname)
  ) {
    const url = request.nextUrl.clone();
    // Point to the active theme folder
    url.pathname = `/themes/${activeTheme}${pathname}`;

    // Create rewrite response with locale cookie
    const rewriteResponse = NextResponse.rewrite(url);

    // Copy locale cookie to rewrite response
    if (!locale) {
      const languages = await loadLanguages();
      const defaultLang = getDefaultLanguage(languages)?.locale || "en";
      rewriteResponse.cookies.set("NEXT_LOCALE", defaultLang, {
        path: "/",
        maxAge: 60 * 60 * 24 * 365,
      });
    }

    return rewriteResponse;
  }

  return response;
}

export const config = {
  // Match all routes to allow rewriting the root "/"
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*|locales).*)"],
};
