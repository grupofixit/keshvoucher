"use client";
import userLine from "@/assets/dashboard/user/user-line.png";
import logoutIcon from "@/assets/icon/logout-icon.svg";
import CommonLogoutModal from "@/components/common/CommonLogoutModal";
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import { useUser } from "@/context/UserContext";
import { getSettingValue } from "@/utils/utils";
import { Icon } from "@iconify/react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const UserDropdown = () => {
  const [userDropdown, setUserDropdown] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const dropdownRef = useRef(null);
  const router = useRouter();
  const pathname = usePathname();
  const { user, loading, logout, logoutLoading, setLogoutLoading } = useUser();
  const t = useT();
  const { settings } = useSettings();
  const isShowTicket = getSettingValue(settings, "user_ticket");

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setUserDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // close on route change
  useEffect(() => {
    setUserDropdown(false);
  }, [pathname]);

  return (
    <>
      <div className="relative" ref={dropdownRef}>
        <button
          className="flex items-center space-x-3 cursor-pointer rounded-lg transition-colors duration-200"
          onClick={() => setUserDropdown((prev) => !prev)}
        >
          {user?.avatar_path ? (
            <Image
              src={user?.avatar_path}
              width={50}
              height={50}
              alt="User avatar"
              unoptimized
              className="rounded-full w-[35px] h-[35px] sm:w-[40px] sm:h-[40px] flex-shrink-0"
            />
          ) : (
            <div className="w-[35px] h-[35px] sm:w-[44px] sm:h-[44px] flex-shrink-0 rounded-full bg-gray-300 flex items-center justify-center animate-pulse">
              {/* fallback icon */}
            </div>
          )}
        </button>

        {/* Dropdown with animation */}
        <div
          className={`absolute rtl:left-0 ltr:right-0 mt-[10px] w-[238px] bg-white border-2 border-[rgba(116,69,255,0.16)] rounded-[16px] z-10  transform transition-all duration-300 origin-top shadow-lg ${
            userDropdown
              ? "opacity-100 scale-y-100"
              : "opacity-0 scale-y-0 pointer-events-none"
          }`}
        >
          <div className="flex items-center gap-[10px] sm:gap-[16px] py-[12px] px-[16px]">
            <div>
              {user?.avatar_path ? (
                <Image
                  src={user?.avatar_path}
                  width={50}
                  height={50}
                  alt="User avatar"
                  unoptimized
                  className="rounded-full w-[35px] h-[35px] sm:w-[44px] sm:h-[44px] flex-shrink-0"
                />
              ) : (
                <div className="w-[35px] h-[35px] sm:w-[44px] sm:h-[44px] flex-shrink-0 rounded-full bg-gray-300 flex items-center justify-center animate-pulse"></div>
              )}
            </div>
            <div>
              {user?.full_name ? (
                <div>
                  <h3 className="text-[16px] font-bold text-user-text">
                    {user?.full_name}
                  </h3>
                  <p className="text-[13px] font-medium text-[rgba(45,45,45,0.8)]">
                    {user?.username}
                  </p>
                </div>
              ) : (
                <div>
                  <div className="h-[16px] w-[100px] bg-gray-300 rounded-full animate-pulse"></div>
                  <div className="h-[13px] w-[80px] bg-gray-300 rounded-full mt-[4px] animate-pulse"></div>
                </div>
              )}
            </div>
          </div>
          <div>
            <Image
              src={userLine}
              width={50}
              height={50}
              alt="User line"
              className="rounded-full w-full h-[1px]"
            />
          </div>
          <ul>
            <li>
              <Link
                href="/dashboard/settings"
                className="group px-[16px] py-[12px] flex items-center gap-[6px]"
              >
                <span>
                  <Icon
                    icon="lucide:settings"
                    width="16"
                    height="16"
                    className="text-user-text group-hover:text-user-primary"
                  />
                </span>
                <span className="text-[14px] font-medium text-user-text group-hover:text-user-primary">
                  {t("sidebarNav.settings")}
                </span>
              </Link>
            </li>
            <li>
              <Link
                href="/dashboard/settings/password-settings"
                className="group px-[16px] py-[12px] flex items-center gap-[6px]"
              >
                <span>
                  <Icon
                    icon="lucide:lock"
                    width="16"
                    height="16"
                    className="text-user-text group-hover:text-user-primary"
                  />
                </span>
                <span className="text-[14px] font-medium text-user-text group-hover:text-user-primary">
                  {t("sidebarNav.changePassword")}
                </span>
              </Link>
            </li>
            {isShowTicket === "1" && (
              <li>
                <Link
                  href="/dashboard/support-ticket"
                  className="group px-[16px] py-[12px] flex items-center gap-[6px]"
                >
                  <span>
                    <Icon
                      icon="lucide:headset"
                      width="16"
                      height="16"
                      className="text-user-text group-hover:text-user-primary"
                    />
                  </span>
                  <span className="text-[14px] font-medium text-user-text group-hover:text-user-primary">
                    {t("sidebarNav.supportTicket")}
                  </span>
                </Link>
              </li>
            )}
            <li>
              <button
                onClick={() => setShowLogoutModal(true)}
                className="group px-[16px] py-[12px] flex items-center gap-[6px] cursor-pointer w-full"
              >
                <span>
                  <Icon
                    icon="lucide:log-out"
                    width="16"
                    height="16"
                    className="text-user-error group-hover:text-red-600"
                  />
                </span>
                <span className="text-[14px] font-medium text-user-error group-hover:text-red-600">
                  {t("sidebarNav.logout")}
                </span>
              </button>
            </li>
          </ul>
        </div>
      </div>
      <CommonLogoutModal
        isOpen={showLogoutModal}
        onClose={() => setShowLogoutModal(false)}
        modalWidth="360px"
        footer={
          <>
            <button
              onClick={() => setShowLogoutModal(false)}
              className="group primary-button primary-button-xl primary-border w-full"
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">
                {t("buttonText.cancel")}
              </span>
            </button>
            <button
              onClick={logout}
              className="group primary-button primary-button-xl primary-error-btn w-full"
              disabled={logoutLoading}
            >
              <span className="primary-button-hover-effect primary-button-hover-effect-error"></span>
              <span className="primary-button-text">
                {logoutLoading
                  ? t("buttonText.loggingOut")
                  : t("buttonText.logout")}
              </span>
            </button>
          </>
        }
      >
        <div className="flex flex-col items-center">
          <div className="mb-[22px]">
            <Image
              src={logoutIcon}
              width={100}
              height={100}
              alt="Logout"
              className="h-[56px] w-[56px] rtl:rotate-180"
            />
          </div>
          <h3 className="text-[30px] font-extrabold text-center text-user-text pb-[10px]">
            {t("title.areYouSure")}
          </h3>
          <p className="text-[rgba(45,45,45,0.60)] text-[16px] text-center font-medium">
            {t("title.notAbleToUndo")}
          </p>
        </div>
      </CommonLogoutModal>
    </>
  );
};

export default UserDropdown;
