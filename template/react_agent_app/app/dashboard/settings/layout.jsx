"use client";
import { useT } from "@/context/TranslationContext";
import Link from "next/link";
import { usePathname } from "next/navigation";

const layout = ({ children }) => {
  const pathname = usePathname();
  const t = useT();

  const isActive = (path) => {
    return pathname === path;
  };

  // Hide navigation for these routes
  const hideNavigation = pathname.includes("/kyc-details");

  return (
    <div>
      {!hideNavigation && (
        <div>
          <div className="flex justify-between items-center mb-[35px]">
            <h4 className="text-[24px] font-semibold text-agent-text">
              {t("sidebarNav.settings")}
            </h4>
          </div>
          <div className="bg-white rounded-t-[8px] p-[20px] border-b border-[rgba(12,3,16,0.10)]">
            <div className="flex flex-wrap items-center gap-5">
              <div>
                <Link
                  href="/dashboard/settings/account-settings"
                  className={`text-[14px] font-semibold relative after:content-[''] after:w-full after:h-[2px] after:absolute after:bottom-[0px] after:left-0 py-[10px] ${
                    isActive("/dashboard/settings/account-settings")
                      ? "after:bg-agent-primary text-agent-text"
                      : "after:bg-[rgba(12,3,16,0.10)] text-agent-paragraph"
                  }`}
                >
                  {t("label.accountSettings")}
                </Link>
              </div>
              <div>
                <Link
                  href="/dashboard/settings/password-settings"
                  className={`text-[14px] font-semibold relative after:content-[''] after:w-full after:h-[2px] after:absolute after:bottom-[0px] after:left-0 py-[10px] ${
                    isActive("/dashboard/settings/password-settings")
                      ? "after:bg-agent-primary text-agent-text"
                      : "after:bg-[rgba(12,3,16,0.10)] text-agent-paragraph"
                  }`}
                >
                  {t("label.passwordSettings")}
                </Link>
              </div>
              <div>
                <Link
                  href="/dashboard/settings/kyc-history"
                  className={`text-[14px] font-semibold relative after:content-[''] after:w-full after:h-[2px] after:absolute after:bottom-[0px] after:left-0 py-[10px] ${
                    isActive("/dashboard/settings/kyc-history")
                      ? "after:bg-agent-primary text-agent-text"
                      : "after:bg-[rgba(12,3,16,0.10)] text-agent-paragraph"
                  }`}
                >
                  {t("label.kycHistory")}
                </Link>
              </div>
              <div>
                <Link
                  href="/dashboard/settings/two-fa-security"
                  className={`text-[14px] font-semibold relative after:content-[''] after:w-full after:h-[2px] after:absolute after:bottom-[0px] after:left-0 py-[10px] ${
                    isActive("/dashboard/settings/two-fa-security")
                      ? "after:bg-agent-primary text-agent-text"
                      : "after:bg-[rgba(12,3,16,0.10)] text-agent-paragraph"
                  }`}
                >
                  {t("label.twoFaSettings")}
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
      <div>{children}</div>
    </div>
  );
};

export default layout;
