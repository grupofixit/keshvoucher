import NavigationEvents from "@/components/common/NavigationEvents";
import { RegisterInfoProvider } from "@/context/RegisterInfoContext";
import { SettingsProvider } from "@/context/settingsContext";
import { TranslationProvider } from "@/context/TranslationContext";
import { UserProvider } from "@/context/UserContext";
import { getDictionary } from "@/lib/i18n/get-dictionary";
import { getLocale } from "@/lib/i18n/get-locale";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { getSelectedLanguage, loadLanguages } from "@/utils/serverUtils";
import { getSetting } from "@/utils/utils";
import { Plus_Jakarta_Sans } from "next/font/google";
import { ToastContainer } from "react-toastify";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta-sans",
});

export const dynamic = "force-dynamic";

const networkService = new NetworkService();

async function getSettings() {
  const res = await networkService.globalGet(ApiPath.allSettings);
  return res?.data?.data || {};
}

export async function generateMetadata() {
  try {
    const data = await getSettings();
    const settings = data || {};
    const siteFavicon = getSetting(settings, "site_favicon");
    const siteTitle = getSetting(settings, "site_title");

    return {
      title: siteTitle || "Qunzo",
      description: "Empower Your Financial Journey",
      icons: {
        icon: siteFavicon || "/favicon.png",
      },
    };
  } catch (err) {
    console.error("Failed to fetch settings:", err);
    return {
      title: "Qunzo",
      description: "Empower Your Financial Journey",
      icons: { icon: "/favicon.png" },
    };
  }
}

export default async function RootLayout({ children }) {
  const locale = await getLocale();
  const dictionary = await getDictionary(locale);
  const languages = await loadLanguages();
  const selectedLanguage = getSelectedLanguage(languages, locale);
  return (
    <html
      lang={locale}
      className={`${plusJakartaSans.variable}`}
      dir={selectedLanguage.is_rtl ? "rtl" : "ltr"}
    >
      <body className={plusJakartaSans.className}>
        <NavigationEvents />
        <ToastContainer
          position="top-right"
          autoClose={3000}
          hideProgressBar={false}
          newestOnTop={false}
          closeOnClick
          pauseOnFocusLoss
          draggable
          pauseOnHover
        />
        <TranslationProvider
          initialLang={locale}
          initialTranslations={dictionary}
        >
          <SettingsProvider>
            <UserProvider>
              <RegisterInfoProvider>{children}</RegisterInfoProvider>
            </UserProvider>
          </SettingsProvider>
        </TranslationProvider>
      </body>
    </html>
  );
}
