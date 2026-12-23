"use client";
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import { getSettingValue } from "@/utils/utils";
import Link from "next/link";
import { usePathname } from "next/navigation";

const layout = ({ children }) => {
  const pathname = usePathname();
  const { settings } = useSettings();
  const sitePasscodeVerification = getSettingValue(
    settings,
    "passcode_verification"
  );
  const t = useT();

  const isActive = (path) => {
    return pathname === path;
  };

  // Hide navigation for these routes
  const hideNavigation = pathname.includes("/kyc-details");

  return (
    <div>
      {!hideNavigation && (
        <div className="inline-flex flex-wrap gap-3 mb-[30px] bg-white p-[6px] rounded-[16px] border-2 border-user-input-border">
          <Link
            href="/dashboard/settings/account-settings"
            className={`px-4 py-[10px] rounded-[10px] font-bold text-[14px] transition-colors duration-200
              ${
                isActive("/dashboard/settings/account-settings")
                  ? "bg-user-primary text-white"
                  : "text-user-text"
              }`}
          >
            {t("label.accountSettings")}
          </Link>
          <Link
            href="/dashboard/settings/password-settings"
            className={`px-4 py-[10px] rounded-[10px] font-bold text-[14px] transition-colors duration-200
              ${
                isActive("/dashboard/settings/password-settings")
                  ? "bg-user-primary text-white"
                  : "text-user-text"
              }`}
          >
            {t("label.passwordSettings")}
          </Link>
          <Link
            href="/dashboard/settings/kyc-history"
            className={`px-4 py-[10px] rounded-[10px] font-bold text-[14px] transition-colors duration-200
              ${
                isActive("/dashboard/settings/kyc-history")
                  ? "bg-user-primary text-white"
                  : "text-user-text"
              }`}
          >
            {t("label.kycHistory")}
          </Link>
          <Link
            href="/dashboard/settings/two-fa-security"
            className={`px-4 py-[10px] rounded-[10px] font-bold text-[14px] transition-colors duration-200
              ${
                isActive("/dashboard/settings/two-fa-security")
                  ? "bg-user-primary text-white"
                  : "text-user-text"
              }`}
          >
            {t("label.twoFaSettings")}
          </Link>
          {sitePasscodeVerification === "1" && (
            <Link
              href="/dashboard/settings/passcode"
              className={`px-4 py-[10px] rounded-[10px] font-bold text-[14px] transition-colors duration-200
              ${
                isActive("/dashboard/settings/passcode")
                  ? "bg-user-primary text-white"
                  : "text-user-text"
              }`}
            >
              {t("label.passcodeSettings")}
            </Link>
          )}
        </div>
      )}
      <div>{children}</div>
    </div>
  );
};

export default layout;
