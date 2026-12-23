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
  const token = request.cookies.get("token")?.value;
  const { pathname } = request.nextUrl;

  const personalInfo = request.cookies.get("personalInfo")?.value;
  const kycVerify = request.cookies.get("kycVerify")?.value;

  // Create ONE reusable response
  const response = NextResponse.next();

  // =========================
  // Locale cookie
  // =========================
  const locale = request.cookies.get("NEXT_LOCALE")?.value;

  if (!locale) {
    const languages = await loadLanguages();
    const defaultLang = getDefaultLanguage(languages)?.locale || "en";

    response.cookies.set("NEXT_LOCALE", defaultLang, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365, // 1 year
    });
  }

  // =========================
  // Excluded paths
  // =========================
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

  // =========================
  // Allow public auth routes
  // =========================
  if (
    pathname.startsWith("/auth/register") ||
    pathname.startsWith("/auth/login/two-fa-verification-page") ||
    pathname.startsWith("/auth/step-verification")
  ) {
    return response;
  }

  // =========================
  // Logged in but visiting auth → redirect dashboard
  // =========================
  if (token && pathname.startsWith("/auth")) {
    const redirect = NextResponse.redirect(new URL("/dashboard", request.url));

    if (!locale) {
      const languages = await loadLanguages();
      const defaultLang = getDefaultLanguage(languages)?.locale || "en";

      redirect.cookies.set("NEXT_LOCALE", defaultLang, {
        path: "/",
        maxAge: 60 * 60 * 24 * 365,
      });
    }

    return redirect;
  }

  const protectedPaths = ["/dashboard", "/profile", "/settings"];

  // =========================
  // Not logged in → redirect to login
  // =========================
  if (!token && protectedPaths.some((p) => pathname.startsWith(p))) {
    const loginUrl = new URL("/auth/login", request.url);
    loginUrl.searchParams.set("callbackUrl", pathname);

    const redirect = NextResponse.redirect(loginUrl);

    if (!locale) {
      const languages = await loadLanguages();
      const defaultLang = getDefaultLanguage(languages)?.locale || "en";

      redirect.cookies.set("NEXT_LOCALE", defaultLang, {
        path: "/",
        maxAge: 60 * 60 * 24 * 365,
      });
    }

    return redirect;
  }

  // =========================
  // KYC / Personal Info Enforcement
  // =========================
  const needsVerification =
    protectedPaths.some((p) => pathname.startsWith(p)) &&
    (personalInfo !== "true" || kycVerify !== "true");

  if (token && needsVerification) {
    return NextResponse.redirect(
      new URL("/auth/step-verification/success-status", request.url),
    );
  }

  return response;
}

export const config = {
  matcher: [
    "/auth/login",
    "/dashboard/:path*",
    "/auth/:path*",
    "/dashboard",
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\..*|locales).*)",
  ],
};
