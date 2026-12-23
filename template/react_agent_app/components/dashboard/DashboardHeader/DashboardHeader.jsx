"use client";
import { HiOutlineBars3CenterLeft } from "react-icons/hi2";
import NotificationDropdown from "../UserDropdown/NotificationDropdown";
import UserDropdown from "../UserDropdown/UserDropdown";
import LanguageDropdown from "../UserDropdown/LanguageDropdown";

const DashboardHeader = ({ onMenuClick }) => {
  return (
    <header className="bg-white border-b border-gray-200 h-[80px] shrink-0 sticky top-0 z-50">
      <div className="flex items-center justify-between h-full px-6">
        <div className="flex items-center gap-4">
          <button
            className="text-gray-700 hover:text-gray-900 block lg:hidden"
            onClick={onMenuClick}
          >
            <HiOutlineBars3CenterLeft className="text-2xl" />
          </button>
        </div>

        <div className="flex items-center gap-3 sm:gap-4">
          <LanguageDropdown />
          <NotificationDropdown />
          <UserDropdown />
        </div>
      </div>
    </header>
  );
};

export default DashboardHeader;
