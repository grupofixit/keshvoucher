"use client";
import { formatTitle } from "@/utils/utils";
import { Icon } from "@iconify/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { HiOutlineBars3CenterLeft } from "react-icons/hi2";
import LanguageDropdown from "../UserDropdown/LanguageDropdown";
import NotificationDropdown from "../UserDropdown/NotificationDropdown";
import UserDropdown from "../UserDropdown/UserDropdown";

const DashboardHeader = ({ onMenuClick }) => {
  const path = usePathname();
  const title = formatTitle(path);

  return (
    <header className="bg-user-bg-one border-b border-[rgba(45,45,45,0.1)] h-[80px] sticky top-0 z-50">
      <div className="flex items-center justify-between h-full px-[10px] sm:px-[30px]">
        <div className="flex items-center gap-1 sm:gap-4">
          <button
            className="text-gray-700 hover:text-gray-900 block lg:hidden"
            onClick={onMenuClick}
          >
            <HiOutlineBars3CenterLeft className="text-2xl" />
          </button>
          <h2 className="text-[12px] sm:text-[18px] font-bold text-user-text">
            {title}
          </h2>
        </div>

        <div className="flex items-center gap-2 sm:gap-4">
          <LanguageDropdown />
          <div className="w-[40px] h-[40px] flex-shrink-0 rounded-full bg-white hidden sm:flex items-center justify-center">
            <Link
              href="/dashboard/gift-codes
              "
              className="w-full h-full flex items-center justify-center"
            >
              <Icon
                icon="lucide:gift"
                width="18"
                height="18"
                className="text-user-text"
              />
            </Link>
          </div>
          <NotificationDropdown />
          <UserDropdown />
        </div>
      </div>
    </header>
  );
};

export default DashboardHeader;
