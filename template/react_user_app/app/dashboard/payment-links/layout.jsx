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
  const hideNavigation = pathname.includes(
    "/create-payment-link/payment-link-list/details"
  );

  return (
    <div>
      {!hideNavigation && (
        <div className="inline-flex gap-3 mb-[30px] bg-white p-[6px] rounded-[16px] border-2 border-user-input-border">
          <Link
            href="/dashboard/payment-links"
            className={`px-4 py-[10px] rounded-[10px] font-bold text-[14px] transition-colors duration-200
              ${
                isActive("/dashboard/payment-links")
                  ? "bg-user-primary text-white"
                  : "text-user-text"
              }`}
          >
            {t("title.paymentLinkList")}
          </Link>
          <Link
            href="/dashboard/payment-links/create-payment-link"
            className={`px-4 py-[10px] rounded-[10px] font-bold text-[14px] transition-colors duration-200
              ${
                isActive("/dashboard/payment-links/create-payment-link")
                  ? "bg-user-primary text-white"
                  : "text-user-text"
              }`}
          >
            {t("title.createPaymentLink")}
          </Link>
        </div>
      )}
      <div>{children}</div>
    </div>
  );
};

export default layout;
