"use client";
import copyIcon from "@/assets/dashboard/icon/copy-icon.svg";
import sidebarArrowRight from "@/assets/dashboard/icon/dashboard-arrow-right.svg";
import logoutIcon from "@/assets/dashboard/icon/logout-icon.svg";
import agentIdIcon from "@/assets/dashboard/sidebar-icon/agent-id-icon.svg";
import changePasswordIcon from "@/assets/dashboard/sidebar-icon/chnage-password-icon.svg";
import notificationIcon from "@/assets/dashboard/sidebar-icon/notification-icon.svg";
import profileSettingsIcon from "@/assets/dashboard/sidebar-icon/profile-settings-icon.svg";
import supportTicketIcon from "@/assets/dashboard/sidebar-icon/support-ticket-icon.svg";
import userLine from "@/assets/dashboard/user/user-line.png";
import CommonLogoutModal from "@/components/common/CommonLogoutModal";
import { Spinner } from "@/components/ui/spinner";
import { useT } from "@/context/TranslationContext";
import { useUser } from "@/context/UserContext";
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
  const [copied, setCopied] = useState(false);
  const { user, loading, logout, logoutLoading, setLogoutLoading } = useUser();
  const t = useT();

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

  const menuItems = [
    {
      label: t("label.accountSettings"),
      href: "/dashboard/settings",
      icon: profileSettingsIcon,
    },
    {
      label: t("label.passwordSettings"),
      href: "/dashboard/change-password",
      icon: changePasswordIcon,
    },
    {
      label: t("sidebarNav.notifications"),
      href: "/dashboard/notifications",
      icon: notificationIcon,
    },
    {
      label: t("sidebarNav.supportTicket"),
      href: "/dashboard/support-tickets",
      icon: supportTicketIcon,
    },
  ];

  // copy account number
  const handleCopy = () => {
    if (!user?.user?.account_number) return;
    navigator.clipboard.writeText(user.user.account_number);
    setCopied(true);

    setTimeout(() => {
      setCopied(false);
    }, 3000);
  };

  return (
    <>
      <div className="relative" ref={dropdownRef}>
        <button
          className="flex items-center space-x-3 cursor-pointer rounded-lg transition-colors duration-200"
          onClick={() => setUserDropdown((prev) => !prev)}
        >
          {user?.user?.avatar ? (
            <Image
              src={user?.user?.avatar}
              width={50}
              height={50}
              alt="User"
              unoptimized
              className="w-[40px] h-[40px] rounded-full"
            />
          ) : (
            <div className="w-[35px] h-[35px] sm:w-[44px] sm:h-[44px] flex-shrink-0 rounded-full bg-gray-300 flex items-center justify-center animate-pulse"></div>
          )}
        </button>

        <div
          className={`absolute rtl:left-0 ltr:right-0 mt-[10px] w-[260px] sm:w-[313px] bg-white border-2 border-[rgba(12,3,16,0.10)] rounded-[8px] z-10  transform transition-all duration-300 origin-top shadow-lg ${
            userDropdown
              ? "opacity-100 scale-y-100"
              : "opacity-0 scale-y-0 pointer-events-none"
          }`}
        >
          <div className="flex items-center gap-[10px] sm:gap-[16px] py-[16px] px-[16px]">
            <div>
              {user?.user?.avatar ? (
                <Image
                  src={user?.user?.avatar}
                  width={50}
                  height={50}
                  alt="User"
                  unoptimized
                  className="w-[44px] h-[44px] rounded-full"
                />
              ) : (
                <div className="w-[35px] h-[35px] sm:w-[44px] sm:h-[44px] flex-shrink-0 rounded-full bg-gray-300 flex items-center justify-center animate-pulse"></div>
              )}
            </div>
            <div>
              {user?.user?.full_name ? (
                <div>
                  <h3 className="text-[16px] font-bold text-agent-text">
                    {user?.user?.full_name}
                  </h3>
                  <p className="text-[13px] font-medium text-[#0C0310]">
                    {user?.user?.username}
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
              className="rounded-full w-full h-[2px]"
            />
          </div>
          <ul>
            <li>
              <div className="group px-[16px] py-[16px] flex items-center justify-between gap-[6px] hover:bg-[#F8F2FB] relative overflow-hidden after:content-[''] after:w-full after:h-[1px] after:bg-[rgba(12,3,16,0.10)] after:absolute after:bottom-0 after:rtl:right-[53px] after:ltr:left-[53px] transition-colors duration-200">
                <div className="flex items-center gap-[13px]">
                  <span>
                    <Image
                      src={agentIdIcon}
                      alt="arrow"
                      width={16}
                      height={16}
                    />
                  </span>
                  <span className="text-[14px] font-bold text-agent-text group-hover:text-agent-primary">
                    {t("user.AID")}: {user?.user?.account_number}
                  </span>
                </div>
                <div className="relative">
                  {copied && (
                    <span className="absolute top-0 rtl:right-[-60px] ltr:left-[-60px] bg-agent-text text-white text-[10px] px-2 py-1 rounded z-10">
                      {t("user.copy")}!
                    </span>
                  )}

                  <button className="copy-btn" onClick={handleCopy}>
                    <Image src={copyIcon} alt="copy" width={16} height={16} />
                  </button>
                </div>
              </div>
            </li>
            {menuItems.map((item, index) => (
              <li key={index}>
                <Link
                  href={item.href}
                  className="group px-[16px] py-[16px] flex items-center justify-between gap-[6px] hover:bg-[#F8F2FB] relative overflow-hidden after:content-[''] after:w-full after:h-[1px] after:bg-[rgba(12,3,16,0.10)] after:absolute after:bottom-0 after:rtl:right-[53px] after:ltr:left-[53px] transition-colors duration-200"
                >
                  <div className="flex items-center gap-[13px]">
                    <span>
                      <Image
                        src={item.icon}
                        alt="icon"
                        width={16}
                        height={16}
                      />
                    </span>
                    <span className="text-[14px] font-bold text-agent-text group-hover:text-agent-primary">
                      {item.label}
                    </span>
                  </div>

                  <Image
                    src={sidebarArrowRight}
                    alt="arrow"
                    width={16}
                    height={16}
                    className="rtl:rotate-180"
                  />
                </Link>
              </li>
            ))}
            <li>
              <button
                onClick={() => setShowLogoutModal(true)}
                className="group px-[16px] py-[16px] flex items-center justify-between gap-[6px] hover:bg-[#F8F2FB] w-full"
              >
                <div className="flex items-center gap-[13px]">
                  <span>
                    <Image
                      src={logoutIcon}
                      alt="logout"
                      width={16}
                      height={16}
                      className="w-[16px] h-[16px] shrink-0 rtl:rotate-180"
                    />
                  </span>
                  <span className="text-[14px] font-bold text-agent-error group-hover:text-agent-error">
                    {t("sidebarNav.logout")}
                  </span>
                </div>

                <Image
                  src={sidebarArrowRight}
                  alt="arrow"
                  width={16}
                  height={16}
                  className="rtl:rotate-180"
                />
              </button>
            </li>
          </ul>
        </div>
      </div>
      <CommonLogoutModal
        isOpen={showLogoutModal}
        onClose={() => setShowLogoutModal(false)}
        footer={
          <>
            <button
              onClick={logout}
              className="group primary-button error-color-btn w-full"
              disabled={logoutLoading}
            >
              <span className="primary-button-hover-effect error-button-hover-effect"></span>
              <span className="primary-button-text">
                {logoutLoading ? (
                  <div className="flex items-center gap-2">
                    <Spinner />
                    {t("buttonText.loggingOut")}
                  </div>
                ) : (
                  t("title.YesLogout")
                )}
              </span>
            </button>
          </>
        }
      >
        <div className="flex flex-col items-center">
          <div className="mb-[30px]">
            <div className="flex justify-center items-center w-[60px] h-[60px] rounded-full bg-[rgba(220,60,34,0.10)]">
              <Image
                src={logoutIcon}
                width={100}
                height={100}
                alt="Logout"
                className="h-[30px] w-[30px] rtl:rotate-180"
              />
            </div>
          </div>
          <h3 className="text-[24px] font-bold text-center text-user-text pb-[12px]">
            {t("title.logoutAccount")}
          </h3>
          <p className="text-[rgba(45,45,45,0.60)] text-[16px] text-center font-medium">
            {t("title.areYouSureToLogout")}
          </p>
        </div>
      </CommonLogoutModal>
    </>
  );
};

export default UserDropdown;
