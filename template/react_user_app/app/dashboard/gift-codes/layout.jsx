"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const layout = ({ children }) => {
  const pathname = usePathname();

  const isActive = (path) => {
    return pathname === path;
  };

  // Hide navigation for these routes
  const hideNavigation = pathname.includes("/gift-codes/create-gift");

  return (
    <div>
      {!hideNavigation && (
        <div className="inline-flex gap-3 mb-[30px] bg-white p-[6px] rounded-[16px] border-2 border-user-input-border">
          <Link
            href="/dashboard/gift-codes/gift-redeem"
            className={`px-4 py-[10px] rounded-[10px] font-bold text-[14px] transition-colors duration-200
              ${
                isActive("/dashboard/gift-codes/gift-redeem")
                  ? "bg-user-primary text-white"
                  : "text-user-text"
              }`}
          >
            Gift Redeem
          </Link>
          <Link
            href="/dashboard/gift-codes/my-gifts"
            className={`px-4 py-[10px] rounded-[10px] font-bold text-[14px] transition-colors duration-200
              ${
                isActive("/dashboard/gift-codes/my-gifts")
                  ? "bg-user-primary text-white"
                  : "text-user-text"
              }`}
          >
            My Gifts
          </Link>
        </div>
      )}
      <div>{children}</div>
    </div>
  );
};

export default layout;
