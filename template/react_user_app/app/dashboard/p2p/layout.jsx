"use client";
import { Icon } from "@iconify/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const layout = ({ children }) => {
  const pathname = usePathname();
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [selectedText, setSelectedText] = useState("More");
  const dropdownRef = useRef(null);

  const isActive = (path) => {
    return pathname.startsWith(path);
  };

  // Hide navigation for these routes
  const hideNavigation = pathname.includes("/dashboard/p2p/add-success");

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Update selected text based on current route
  useEffect(() => {
    if (pathname === "/dashboard/p2p/payment-accounts") {
      setSelectedText("Payment Accounts");
    } else if (pathname === "/dashboard/p2p/my-ads") {
      setSelectedText("My Ads");
    } else if (pathname === "/dashboard/p2p/create-ad") {
      setSelectedText("Create Ad");
    } else if (pathname === "/dashboard/p2p/apply-verification") {
      setSelectedText("Apply Verification");
    } else {
      setSelectedText("More");
    }
  }, [pathname]);

  const handleDropdownToggle = () => {
    setIsDropdownOpen(!isDropdownOpen);
  };

  const handleMenuItemClick = (text) => {
    setSelectedText(text);
    setIsDropdownOpen(false);
  };

  return (
    <div>
      {!hideNavigation && (
        <div className="mb-[30px] pb-[30px] flex flex-wrap justify-end gap-3 items-center border-b border-[rgba(45,45,45,0.16)]">
          <div className="inline-flex gap-3">
            <Link
              href="/dashboard/p2p/p2p-trading"
              className={`px-4 h-[36px] flex items-center justify-center rounded-[10px] font-semibold text-[14px] transition-colors duration-200 border-b-2
              ${
                isActive("/dashboard/p2p/p2p-trading")
                  ? "bg-[rgba(116,69,255,0.08)] border-user-primary text-user-primary"
                  : "text-[rgba(45,45,45,0.80)] bg-[rgba(45,45,45,0.04)] border-[rgba(45,45,45,0.16)]"
              }`}
            >
              P2P
            </Link>
            <Link
              href="/dashboard/p2p/my-orders"
              className={`px-4 h-[36px] flex items-center justify-center rounded-[10px] font-semibold text-[14px] transition-colors duration-200 border-b-2
              ${
                isActive("/dashboard/p2p/my-orders")
                  ? "bg-[rgba(116,69,255,0.08)] border-user-primary text-user-primary"
                  : "text-[rgba(45,45,45,0.80)] bg-[rgba(45,45,45,0.04)] border-[rgba(45,45,45,0.16)]"
              }`}
            >
              My Orders
            </Link>
            <div className="relative" ref={dropdownRef}>
              <div
                onClick={handleDropdownToggle}
                className={`flex items-center gap-2 px-4 h-[36px] cursor-pointer rounded-[10px] font-semibold text-[14px] transition-colors duration-200 border-b-2
                ${
                  isActive("/dashboard/p2p/payment-accounts") ||
                  isActive("/dashboard/p2p/my-ads") ||
                  isActive("/dashboard/p2p/create-ad") ||
                  isActive("/dashboard/p2p/all-chat") ||
                  isActive("/dashboard/p2p/apply-verification")
                    ? "bg-[rgba(116,69,255,0.08)] border-user-primary text-user-primary"
                    : "text-[rgba(45,45,45,0.80)] bg-[rgba(45,45,45,0.04)] border-[rgba(45,45,45,0.16)]"
                }`}
              >
                <p>{selectedText}</p>
                <Icon
                  icon="lucide:chevron-down"
                  width="20"
                  height="20"
                  className={`transition-transform duration-300 ${
                    isDropdownOpen ? "rotate-180" : ""
                  }`}
                />
              </div>
              <ul
                className={`absolute top-full right-0 mt-2 bg-white border-2 border-[rgba(116,69,255,0.16)] rounded-[12px] shadow-lg z-10 transform transition-all duration-300 origin-top min-w-[200px] z-50
                ${
                  isDropdownOpen
                    ? "opacity-100 scale-y-100 translate-y-0"
                    : "opacity-0 scale-y-0 -translate-y-2 pointer-events-none"
                }`}
              >
                <li className="hover:text-user-primary hover:bg-[rgba(116,69,255,0.04)] transition-all duration-300 text-sm font-medium w-full py-2 px-4">
                  <Link
                    href="/dashboard/p2p/payment-accounts"
                    className="w-full block"
                    onClick={() => handleMenuItemClick("Payment Accounts")}
                  >
                    Payment Accounts
                  </Link>
                </li>
                <li className="hover:text-user-primary hover:bg-[rgba(116,69,255,0.04)] transition-all duration-300 text-sm font-medium w-full py-2 px-4">
                  <Link
                    href="/dashboard/p2p/my-ads"
                    className="w-full block"
                    onClick={() => handleMenuItemClick("My Ads")}
                  >
                    My Ads
                  </Link>
                </li>
                <li className="hover:text-user-primary hover:bg-[rgba(116,69,255,0.04)] transition-all duration-300 text-sm font-medium w-full py-2 px-4">
                  <Link
                    href="/dashboard/p2p/create-ad"
                    className="w-full block"
                    onClick={() => handleMenuItemClick("Create Ad")}
                  >
                    Create Ad
                  </Link>
                </li>
                <li className="hover:text-user-primary hover:bg-[rgba(116,69,255,0.04)] transition-all duration-300 text-sm font-medium w-full py-2 px-4">
                  <Link
                    href="/dashboard/p2p/apply-verification"
                    className="w-full block"
                    onClick={() => handleMenuItemClick("Apply Verification")}
                  >
                    Apply Verification
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}
      <div>{children}</div>
    </div>
  );
};

export default layout;
