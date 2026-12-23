"use client";
import sidebarArrowRight from "@/assets/dashboard/icon/dashboard-arrow-right.svg";
import logoutIcon from "@/assets/dashboard/icon/logout-icon.svg";
import addMoneyIcon from "@/assets/dashboard/sidebar-icon/add-money-icon.svg";
import cashInIcon from "@/assets/dashboard/sidebar-icon/cash-in-icon.svg";
import dashboardIcon from "@/assets/dashboard/sidebar-icon/dashboard-icon.svg";
import exchangeIcon from "@/assets/dashboard/sidebar-icon/exchnage-icon.svg";
import logoutIcon2 from "@/assets/dashboard/sidebar-icon/logout-icon.svg";
import myWalletsIcon from "@/assets/dashboard/sidebar-icon/my-wallets-icon.svg";
import notificationIcon from "@/assets/dashboard/sidebar-icon/notification-icon.svg";
import qrCodeIcon from "@/assets/dashboard/sidebar-icon/qrcode-icon.svg";
import settingsIcon from "@/assets/dashboard/sidebar-icon/settings-icon.svg";
import supportTicketIcon from "@/assets/dashboard/sidebar-icon/support-ticket-icon.svg";
import transactionIcon from "@/assets/dashboard/sidebar-icon/transaction-icon.svg";
import withdrawMoneyIcon from "@/assets/dashboard/sidebar-icon/withdraw-money-icon.svg";
import CommonLogoutModal from "@/components/common/CommonLogoutModal";
import { Spinner } from "@/components/ui/spinner";
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import { useUser } from "@/context/UserContext";
import { getSettingValue } from "@/utils/utils";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const DashboardSidebar = ({ isOpen, setIsOpen }) => {
  const currentPath = usePathname();
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const { user, loading, logout, logoutLoading, setLogoutLoading } = useUser();
  const { settings } = useSettings();
  const siteLogo = getSettingValue(settings, "site_logo");
  const siteLogoHeight = getSettingValue(settings, "site_logo_height");
  const t = useT();

  const isActive = (href) => {
    if (href === "/dashboard") {
      return currentPath === "/dashboard";
    }
    return currentPath.startsWith(href);
  };

  const menuItems = [
    {
      label: t("sidebarNav.dashboard"),
      href: "/dashboard",
      icon: dashboardIcon,
    },
    {
      label: t("sidebarNav.myWallets"),
      href: "/dashboard/my-wallets",
      icon: myWalletsIcon,
    },
    {
      label: t("sidebarNav.addMoney"),
      href: "/dashboard/add-money",
      icon: addMoneyIcon,
    },
    {
      label: t("sidebarNav.cashIn"),
      href: "/dashboard/cash-in",
      icon: cashInIcon,
    },
    {
      label: t("sidebarNav.withdraw"),
      href: "/dashboard/withdraw",
      icon: withdrawMoneyIcon,
    },
    {
      label: t("sidebarNav.exchange"),
      href: "/dashboard/exchange",
      icon: exchangeIcon,
    },
    {
      label: t("sidebarNav.translationsHistory"),
      href: "/dashboard/transactions",
      icon: transactionIcon,
    },
    {
      label: t("sidebarNav.qrCode"),
      href: "/dashboard/qr-code",
      icon: qrCodeIcon,
    },
    {
      label: t("sidebarNav.supportTicket"),
      href: "/dashboard/support-tickets",
      icon: supportTicketIcon,
    },
    {
      label: t("sidebarNav.notifications"),
      href: "/dashboard/notifications",
      icon: notificationIcon,
    },
    {
      label: t("sidebarNav.settings"),
      href: "/dashboard/settings",
      icon: settingsIcon,
    },
  ];

  return (
    <>
      {/* Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-40 lg:hidden"
          onClick={() => setIsOpen(false)}
        />
      )}
      <div
        className={`
          fixed inset-y-0 rtl:right-0 ltr:left-0 z-[100] w-[288px] bg-white transform 
          transition-transform duration-300 ease-in-out
          ${
            isOpen
              ? "translate-x-0"
              : "rtl:translate-x-full ltr:-translate-x-full"
          }
          lg:fixed lg:rtl:-translate-x-0 lg:ltr:translate-x-0 lg:flex lg:flex-col
        `}
      >
        {/* Logo */}
        <div className="flex items-center justify-center h-[80px] shrink-0 px-6 bg-white border-b border-r border-[rgba(61,53,64,0.10)]">
          <Link href="/">
            {siteLogo ? (
              <Image
                src={siteLogo}
                unoptimized
                alt="Logo"
                width={200}
                height={200}
                className={`h-[${siteLogoHeight}px] w-auto`}
              />
            ) : (
              <div className="h-[30px] w-[100px] bg-gray-100 animate-pulse rounded"></div>
            )}
          </Link>
        </div>

        {/* Navigation */}
        <nav className="full-nav mt-[30px] h-100vh overflow-y-auto hide-scrollbar">
          <ul>
            {menuItems.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={`group flex items-center justify-between ps-[30px] pe-[18px] py-[20px] text-[14px] relative overflow-hidden after:content-[""] after:w-full after:h-[1px] after:bg-[rgba(12,3,16,0.10)] after:absolute after:bottom-0 after:rtl:right-[53px] after:ltr:left-[53px] transition-colors duration-200 ${
                    isActive(item.href)
                      ? "bg-[#F8F2FB] text-agent-primary"
                      : "text-agent-text hover:bg-[#F8F2FB] hover:text-agent-primary"
                  }`}
                >
                  <div className="flex items-center">
                    <Image
                      src={item.icon}
                      alt={item.label}
                      width={20}
                      height={20}
                      className="me-3"
                    />
                    <span className="font-bold">{item.label}</span>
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
                className={`w-full group flex items-center justify-between ps-[30px] pe-[18px] py-[20px] text-[14px] transition-colors duration-200 relative after:content-[""] after:w-full after:h-[1px] after:bg-[rgba(12,3,16,0.10)] after:absolute after:bottom-0 after:rtl:right-[53px] after:ltr:left-[53px] overflow-hidden ${
                  isActive("/dashboard/logout")
                    ? "bg-[#F8F2FB] text-agent-error"
                    : "text-agent-error hover:bg-[#F8F2FB] hover:text-agent-error"
                }`}
              >
                <div className="flex items-center">
                  <Image
                    src={logoutIcon2}
                    alt="dashboard"
                    width={100}
                    height={100}
                    className="me-3 h-[20px] w-[20px] rtl:rotate-180"
                  />
                  <span className="font-bold">{t("sidebarNav.logout")}</span>
                </div>
                <div>
                  <Image
                    src={sidebarArrowRight}
                    alt="arrow"
                    width={100}
                    height={100}
                    className="ms-auto w-[16px] h-[16px]"
                  />
                </div>
              </button>
            </li>
          </ul>
        </nav>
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

export default DashboardSidebar;
