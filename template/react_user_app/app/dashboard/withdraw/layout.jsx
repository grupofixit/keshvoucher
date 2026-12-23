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
  const hideNavigation =
    pathname.includes("/withdraw-account/add-withdraw-account") ||
    (pathname.includes("/withdraw-account/") &&
      pathname.includes("/edit-withdraw-account"));

  return (
    <div>
      {!hideNavigation && (
        <div className="inline-flex gap-3 mb-[30px] bg-white p-[6px] rounded-[16px] border-2 border-user-input-border">
          <Link
            href="/dashboard/withdraw/withdraw-money"
            className={`px-4 py-[10px] rounded-[10px] font-bold text-[14px] transition-colors duration-200
              ${
                isActive("/dashboard/withdraw/withdraw-money")
                  ? "bg-user-primary text-white"
                  : "text-user-text"
              }`}
          >
            {t("sidebarNav.withdraw")}
          </Link>
          <Link
            href="/dashboard/withdraw/withdraw-account"
            className={`px-4 py-[10px] rounded-[10px] font-bold text-[14px] transition-colors duration-200
              ${
                isActive("/dashboard/withdraw/withdraw-account")
                  ? "bg-user-primary text-white"
                  : "text-user-text"
              }`}
          >
            {t("sidebarNav.withdrawAccount")}
          </Link>
        </div>
      )}
      <div>{children}</div>
    </div>
  );
};

export default layout;
