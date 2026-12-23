"use client";
import logoutIcon from "@/assets/icon/logout-icon.svg";
import CommonLogoutModal from "@/components/common/CommonLogoutModal";
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import { useUser } from "@/context/UserContext";
import { getSettingValue } from "@/utils/utils";
import {
  ArrowDownToLine,
  ArrowLeftRight,
  Banknote,
  BanknoteArrowDown,
  Bell,
  BowArrow,
  CreditCard,
  Gift,
  GitFork,
  HandCoins,
  IdCard,
  LayoutGrid,
  Link2,
  LogOut,
  MessageSquareCode,
  ReceiptText,
  RefreshCcw,
  ScanQrCode,
  SendHorizontal,
  SendToBack,
  Settings,
  WalletMinimal,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { MdKeyboardArrowDown, MdKeyboardArrowUp } from "react-icons/md";

const DashboardSidebar = ({ isOpen, setIsOpen }) => {
  const currentPath = usePathname();
  const [openDropdown, setOpenDropdown] = useState(null);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [addons, setAddons] = useState({});
  const { user, loading, logout, logoutLoading, setLogoutLoading } = useUser();
  const t = useT();
  const { settings } = useSettings();
  const siteLogo = getSettingValue(settings, "site_logo");
  const siteLogoHeight = getSettingValue(settings, "site_logo_height");
  const isShowVirtualCard = getSettingValue(settings, "virtual_card");
  const isShowDeposit = getSettingValue(settings, "user_deposit");
  const isShowTransfer = getSettingValue(settings, "user_transfer");
  const isShowBillPayment = getSettingValue(settings, "user_pay_bill");
  const isShowCashOut = getSettingValue(settings, "user_cashout");
  const isShowGift = getSettingValue(settings, "user_gift");
  const isShowPayment = getSettingValue(settings, "user_payment");
  const isShowInvoice = getSettingValue(settings, "user_invoice");
  const isShowRequestMoney = getSettingValue(settings, "user_request_money");
  const isShowExchange = getSettingValue(settings, "user_exchange");
  const isShowWithdraw = getSettingValue(settings, "user_withdraw");
  const isShowReferral = getSettingValue(settings, "sign_up_referral");

  const toggleDropdown = (key) => {
    setOpenDropdown((prev) => (prev === key ? null : key));
  };

  useEffect(() => {
    const dropdownPaths = [
      "/dashboard/add-money",
      "/dashboard/make-payment",
      "/dashboard/request-money",
      "/dashboard/transfer",
      "/dashboard/cash-out",
      "/dashboard/withdraw",
      "/dashboard/bill-payments",
      "/dashboard/bill-payments/airtime",
      "/dashboard/bill-payments/electricity",
      "/dashboard/bill-payments/internet",
      "/dashboard/bill-payments/water-bill",
      "/dashboard/bill-payments/cables",
      "/dashboard/bill-payments/education",
      "/dashboard/withdraw/withdraw-money",
      "/dashboard/withdraw/withdraw-account",
    ];

    if (dropdownPaths.includes(currentPath)) {
      setOpenDropdown("components");
    } else {
      setOpenDropdown(null);
    }
  }, [currentPath]);

  const isActive = (href) => {
    if (href === "/dashboard") {
      return currentPath === "/dashboard";
    }
    return currentPath.startsWith(href);
  };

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
          fixed inset-y-0 rtl:right-0 ltr:left-0 z-[90] w-[288px] bg-user-bg-one transform 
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
        <div className="flex items-center justify-center h-[80px] px-6 bg-primary border-b border-r border-[rgba(45,45,45,0.1)]">
          <Link href="/dashboard">
            {siteLogo ? (
              <Image
                src={siteLogo}
                alt="Logo"
                width={200}
                height={200}
                unoptimized
                className={`h-[${siteLogoHeight}px] w-auto`}
              />
            ) : (
              <div className="h-[30px] w-[100px] bg-gray-100 animate-pulse rounded"></div>
            )}
          </Link>
        </div>

        {/* Navigation */}
        <nav className="full-nav mt-[20px] px-4 h-[calc(100vh-350px)] overflow-y-auto hide-scrollbar">
          <ul className="space-y-[6px]">
            {/* Dashboard */}
            <li>
              <Link
                href="/dashboard"
                onClick={() => setOpenDropdown(null)}
                className={`group flex items-center px-[16px] py-[12px] text-[14px] font-medium rounded-[12px] transition-colors duration-200 ${
                  isActive("/dashboard")
                    ? "bg-white text-user-primary"
                    : "text-user-text hover:bg-white hover:text-user-primary"
                }`}
              >
                <LayoutGrid
                  className={`me-3 h-[16px] w-[16px] ${
                    isActive("/dashboard")
                      ? "text-user-primary"
                      : "text-user-text group-hover:text-user-primary"
                  }`}
                />
                {t("sidebarNav.dashboard")}
              </Link>
            </li>
            <li>
              <Link
                href="/dashboard/my-wallets"
                onClick={() => setOpenDropdown(null)}
                className={`group flex items-center px-[16px] py-[12px] text-[14px] font-medium rounded-[12px] transition-colors duration-200 ${
                  isActive("/dashboard/my-wallets")
                    ? "bg-white text-user-primary"
                    : "text-user-text hover:bg-white hover:text-user-primary"
                }`}
              >
                <WalletMinimal
                  className={`me-[16px] h-[16px] w-[16px] ${
                    isActive("/dashboard/my-wallets")
                      ? "text-user-primary"
                      : "text-user-text group-hover:text-user-primary"
                  }`}
                />
                {t("sidebarNav.myWallets")}
              </Link>
            </li>
            <li>
              <Link
                href="/dashboard/qr-code"
                onClick={() => setOpenDropdown(null)}
                className={`group flex items-center px-[16px] py-[12px] text-[14px] font-medium rounded-[12px] transition-colors duration-200 ${
                  isActive("/dashboard/qr-code")
                    ? "bg-white text-user-primary"
                    : "text-user-text hover:bg-white hover:text-user-primary"
                }`}
              >
                <ScanQrCode
                  className={`me-[16px] h-[16px] w-[16px] ${
                    isActive("/dashboard/qr-code")
                      ? "text-user-primary"
                      : "text-user-text group-hover:text-user-primary"
                  }`}
                />
                {t("sidebarNav.qrCode")}
              </Link>
            </li>
            <li>
              <button
                onClick={() => toggleDropdown("components")}
                className={`group flex items-center w-full px-4 py-3 text-sm font-medium rounded-lg transition-colors duration-200 cursor-pointer ${
                  openDropdown === "components"
                    ? "bg-white text-user-primary rounded-b-[0px]"
                    : "text-user-text hover:bg-white hover:text-user-primary"
                }`}
              >
                <CreditCard
                  className={`me-[16px] h-[16px] w-[16px] ${
                    openDropdown === "components"
                      ? "text-primary"
                      : "text-user-text group-hover:text-user-primary"
                  }`}
                />
                {t("sidebarNav.moneyOperations")}
                <span className="ms-auto transform transition-transform duration-300">
                  {openDropdown === "components" ? (
                    <MdKeyboardArrowUp className="text-xl" />
                  ) : (
                    <MdKeyboardArrowDown className="text-xl" />
                  )}
                </span>
              </button>

              <div
                className={`overflow-hidden transition-all duration-300 ease-in-out rounded-b-lg mb-2 ${
                  openDropdown === "components"
                    ? "max-h-[315px] opacity-100 bg-white"
                    : "max-h-0 opacity-0"
                }`}
              >
                <ul className="mt-2 ps-[28px]">
                  {isShowDeposit === "1" && (
                    <li>
                      <Link
                        href="/dashboard/add-money"
                        className={`flex items-center px-[16px] py-[12px] text-[13px] rounded-[16px] group ${
                          currentPath === "/dashboard/add-money"
                            ? "text-user-primary"
                            : "text-user-text hover:text-user-primary"
                        }`}
                      >
                        <Banknote
                          className={`me-[8px] h-[16px] w-[16px] ${
                            currentPath === "/dashboard/add-money"
                              ? "text-user-primary"
                              : "text-user-text group-hover:text-user-primary"
                          }`}
                        />
                        {t("sidebarNav.addMoney")}
                      </Link>
                    </li>
                  )}
                  {isShowPayment === "1" && (
                    <li>
                      <Link
                        href="/dashboard/make-payment"
                        className={`flex items-center px-[16px] py-[12px] text-[13px] rounded-[16px] group ${
                          currentPath === "/dashboard/make-payment"
                            ? "text-user-primary"
                            : "text-user-text hover:text-user-primary"
                        }`}
                      >
                        <HandCoins
                          className={`me-[8px] h-[16px] w-[16px] ${
                            currentPath === "/dashboard/make-payment"
                              ? "text-user-primary"
                              : "text-user-text group-hover:text-user-primary"
                          }`}
                        />
                        {t("sidebarNav.makePayment")}
                      </Link>
                    </li>
                  )}
                  {isShowRequestMoney === "1" && (
                    <li>
                      <Link
                        href="/dashboard/request-money"
                        className={`flex items-center px-[16px] py-[12px] text-[13px] rounded-[16px] group ${
                          currentPath === "/dashboard/request-money"
                            ? "text-user-primary"
                            : "text-user-text hover:text-user-primary"
                        }`}
                      >
                        <BowArrow
                          className={`me-[8px] h-[16px] w-[16px] ${
                            currentPath === "/dashboard/request-money"
                              ? "text-user-primary"
                              : "text-user-text group-hover:text-user-primary"
                          }`}
                        />
                        {t("sidebarNav.requestMoney")}
                      </Link>
                    </li>
                  )}
                  {isShowTransfer === "1" && (
                    <li>
                      <Link
                        href="/dashboard/transfer"
                        className={`flex items-center px-[16px] py-[12px] text-[13px] rounded-[16px] group ${
                          currentPath === "/dashboard/transfer"
                            ? "text-user-primary"
                            : "text-user-text hover:text-user-primary"
                        }`}
                      >
                        <SendHorizontal
                          className={`me-[8px] h-[16px] w-[16px] ${
                            currentPath === "/dashboard/transfer"
                              ? "text-user-primary"
                              : "text-user-text group-hover:text-user-primary"
                          }`}
                        />
                        {t("sidebarNav.transfer")}
                      </Link>
                    </li>
                  )}
                  {isShowCashOut === "1" && (
                    <li>
                      <Link
                        href="/dashboard/cash-out"
                        className={`flex items-center px-[16px] py-[12px] text-[13px] rounded-[16px] group ${
                          currentPath === "/dashboard/cash-out"
                            ? "text-user-primary"
                            : "text-user-text hover:text-user-primary"
                        }`}
                      >
                        <ArrowDownToLine
                          className={`me-[8px] h-[16px] w-[16px] ${
                            currentPath === "/dashboard/cash-out"
                              ? "text-user-primary"
                              : "text-user-text group-hover:text-user-primary"
                          }`}
                        />
                        {t("sidebarNav.cashOut")}
                      </Link>
                    </li>
                  )}
                  {isShowWithdraw === "1" && (
                    <li>
                      <Link
                        href="/dashboard/withdraw"
                        className={`flex items-center px-[16px] py-[12px] text-[13px] rounded-[16px] group ${
                          currentPath.startsWith("/dashboard/withdraw")
                            ? "text-user-primary"
                            : "text-user-text hover:text-user-primary"
                        }`}
                      >
                        <BanknoteArrowDown
                          className={`me-[8px] h-[16px] w-[16px] ${
                            currentPath.startsWith("/dashboard/withdraw")
                              ? "text-user-primary"
                              : "text-user-text group-hover:text-user-primary"
                          }`}
                        />
                        {t("sidebarNav.withdraw")}
                      </Link>
                    </li>
                  )}
                  {isShowBillPayment === "1" && (
                    <li>
                      <Link
                        href="/dashboard/bill-payments"
                        className={`flex items-center px-[16px] py-[12px] text-[13px] rounded-[16px] group ${
                          currentPath.startsWith("/dashboard/bill-payments")
                            ? "text-user-primary"
                            : "text-user-text hover:text-user-primary"
                        }`}
                      >
                        <ReceiptText
                          className={`me-[8px] h-[16px] w-[16px] ${
                            currentPath.startsWith("/dashboard/bill-payments")
                              ? "text-user-primary"
                              : "text-user-text group-hover:text-user-primary"
                          }`}
                        />
                        {t("sidebarNav.billPayments")}
                      </Link>
                    </li>
                  )}
                </ul>
              </div>
            </li>
          </ul>

          <ul className="space-y-[6px]">
            {user?.addons?.virtual_cards && isShowVirtualCard === "1" && (
              <li>
                <Link
                  href="/dashboard/virtual-card"
                  onClick={() => setOpenDropdown(null)}
                  className={`group flex items-center px-[16px] py-[12px] text-[14px] font-medium rounded-[12px] transition-colors duration-200 ${
                    isActive("/dashboard/virtual-card")
                      ? "bg-white text-user-primary"
                      : "text-user-text hover:bg-white hover:text-user-primary"
                  }`}
                >
                  <IdCard
                    className={`mr-3 h-[16px] w-[16px] ${
                      isActive("/dashboard/virtual-card")
                        ? "text-user-primary"
                        : "text-user-text group-hover:text-user-primary"
                    }`}
                  />
                  {t("allVirtualCard.virtualCard")}
                </Link>
              </li>
            )}
            {user?.addons?.p2p_trading && (
              <li>
                <Link
                  href="/dashboard/p2p"
                  onClick={() => setOpenDropdown(null)}
                  className={`group flex items-center px-[16px] py-[12px] text-[14px] font-medium rounded-[12px] transition-colors duration-200 ${
                    isActive("/dashboard/p2p")
                      ? "bg-white text-user-primary"
                      : "text-user-text hover:bg-white hover:text-user-primary"
                  }`}
                >
                  <SendToBack
                    className={`me-[16px] h-[16px] w-[16px] ${
                      isActive("/dashboard/p2p")
                        ? "text-user-primary"
                        : "text-user-text group-hover:text-user-primary"
                    }`}
                  />
                  {t("p2p.p2pTrading")}
                </Link>
              </li>
            )}
            <li>
              <Link
                href="/dashboard/transaction-history"
                onClick={() => setOpenDropdown(null)}
                className={`group flex items-center px-[16px] py-[12px] text-[14px] font-medium rounded-[12px] transition-colors duration-200 ${
                  isActive("/dashboard/transaction-history")
                    ? "bg-white text-user-primary"
                    : "text-user-text hover:bg-white hover:text-user-primary"
                }`}
              >
                <ArrowLeftRight
                  className={`me-3 h-[16px] w-[16px] ${
                    isActive("/dashboard/transaction-history")
                      ? "text-user-primary"
                      : "text-user-text group-hover:text-user-primary"
                  }`}
                />
                {t("sidebarNav.translationsHistory")}
              </Link>
            </li>
            <li>
              <Link
                href="/dashboard/received-requests"
                onClick={() => setOpenDropdown(null)}
                className={`group flex items-center px-[16px] py-[12px] text-[14px] font-medium rounded-[12px] transition-colors duration-200 ${
                  isActive("/dashboard/received-requests")
                    ? "bg-white text-user-primary"
                    : "text-user-text hover:bg-white hover:text-user-primary"
                }`}
              >
                <HandCoins
                  className={`me-[16px] h-[16px] w-[16px] ${
                    isActive("/dashboard/received-requests")
                      ? "text-user-primary"
                      : "text-user-text group-hover:text-user-primary"
                  }`}
                />
                {t("sidebarNav.receivedRequests")}
              </Link>
            </li>
            {isShowInvoice === "1" && (
              <li>
                <Link
                  href="/dashboard/payment-links"
                  onClick={() => setOpenDropdown(null)}
                  className={`group flex items-center px-[16px] py-[12px] text-[14px] font-medium rounded-[12px] transition-colors duration-200 ${
                    isActive("/dashboard/payment-links")
                      ? "bg-white text-user-primary"
                      : "text-user-text hover:bg-white hover:text-user-primary"
                  }`}
                >
                  <Link2
                    className={`me-[16px] h-[16px] w-[16px] ${
                      isActive("/dashboard/payment-links")
                        ? "text-user-primary"
                        : "text-user-text group-hover:text-user-primary"
                    }`}
                  />
                  {t("title.paymentLink")}
                </Link>
              </li>
            )}
            {isShowExchange === "1" && (
              <li>
                <Link
                  href="/dashboard/exchange"
                  onClick={() => setOpenDropdown(null)}
                  className={`group flex items-center px-[16px] py-[12px] text-[14px] font-medium rounded-[12px] transition-colors duration-200 ${
                    isActive("/dashboard/exchange")
                      ? "bg-white text-user-primary"
                      : "text-user-text hover:bg-white hover:text-user-primary"
                  }`}
                >
                  <RefreshCcw
                    className={`me-[16px] h-[16px] w-[16px] ${
                      isActive("/dashboard/exchange")
                        ? "text-user-primary"
                        : "text-user-text group-hover:text-user-primary"
                    }`}
                  />
                  {t("sidebarNav.exchange")}
                </Link>
              </li>
            )}
          </ul>
          <ul className="space-y-[6px] mt-2">
            {user?.addons?.gift_cards && (
              <li>
                <Link
                  href="/dashboard/gift-cards"
                  onClick={() => setOpenDropdown(null)}
                  className={`group flex items-center px-[16px] py-[12px] text-[14px] font-medium rounded-[12px] transition-colors duration-200 ${
                    isActive("/dashboard/gift-cards")
                      ? "bg-white text-user-primary"
                      : "text-user-text hover:bg-white hover:text-user-primary"
                  }`}
                >
                  <Gift
                    className={`me-[16px] h-[16px] w-[16px] ${
                      isActive("/dashboard/gift-cards")
                        ? "text-user-primary"
                        : "text-user-text group-hover:text-user-primary"
                    }`}
                  />
                  {t("sidebarNav.giftCards")}
                </Link>
              </li>
            )}
            {isShowGift === "1" && (
              <li>
                <Link
                  href="/dashboard/gift-codes"
                  onClick={() => setOpenDropdown(null)}
                  className={`group flex items-center px-[16px] py-[12px] text-[14px] font-medium rounded-[12px] transition-colors duration-200 ${
                    isActive("/dashboard/gift-codes")
                      ? "bg-white text-user-primary"
                      : "text-user-text hover:bg-white hover:text-user-primary"
                  }`}
                >
                  <MessageSquareCode
                    className={`me-[16px] h-[16px] w-[16px] ${
                      isActive("/dashboard/gift-codes")
                        ? "text-user-primary"
                        : "text-user-text group-hover:text-user-primary"
                    }`}
                  />
                  {t("sidebarNav.giftCode")}
                </Link>
              </li>
            )}
            {isShowReferral === "1" && (
              <li>
                <Link
                  href="/dashboard/inviting"
                  onClick={() => setOpenDropdown(null)}
                  className={`group flex items-center px-[16px] py-[12px] text-[14px] font-medium rounded-[12px] transition-colors duration-200 ${
                    isActive("/dashboard/inviting")
                      ? "bg-white text-user-primary"
                      : "text-user-text hover:bg-white hover:text-user-primary"
                  }`}
                >
                  <GitFork
                    className={`me-[16px] h-[16px] w-[16px] ${
                      isActive("/dashboard/inviting")
                        ? "text-user-primary"
                        : "text-user-text group-hover:text-user-primary"
                    }`}
                  />
                  {t("sidebarNav.inviting")}
                </Link>
              </li>
            )}
            <li>
              <Link
                href="/dashboard/notifications"
                onClick={() => setOpenDropdown(null)}
                className={`group flex items-center px-[16px] py-[12px] text-[14px] font-medium rounded-[12px] transition-colors duration-200 ${
                  isActive("/dashboard/notifications")
                    ? "bg-white text-user-primary"
                    : "text-user-text hover:bg-white hover:text-user-primary"
                }`}
              >
                <Bell
                  className={`me-3 h-[16px] w-[16px] ${
                    isActive("/dashboard/notifications")
                      ? "text-user-primary"
                      : "text-user-text group-hover:text-user-primary"
                  }`}
                />
                {t("sidebarNav.notifications")}
              </Link>
            </li>
          </ul>
        </nav>

        {/* user card */}
        <div className="absolute bottom-[30px] rtl:right-0 ltr:left-0 w-full">
          <div className="user-card bg-white mx-[16px] px-[24px] py-[30px] rounded-[20px]">
            <div className="flex items-center space-x-[16px]">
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
                  <div className="animate-pulse">
                    <div className="h-[16px] w-[100px] bg-gray-300 rounded-full animate-pulse"></div>
                    <div className="h-[13px] w-[80px] bg-gray-300 rounded-full mt-[4px] animate-pulse"></div>
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center justify-between mt-[40px]">
              <Link
                href="/dashboard/settings"
                onClick={() => setOpenDropdown(null)}
                className={`group flex items-center gap-[6px] text-[14px] hover:text-user-primary ${
                  isActive("/dashboard/settings")
                    ? "text-user-primary"
                    : "text-user-text"
                }`}
              >
                <Settings className="h-[16px] w-[16px]" />
                {t("sidebarNav.settings")}
              </Link>
              <button
                onClick={() => setShowLogoutModal(true)}
                className="flex items-center gap-[6px] text-user-error text-[14px] cursor-pointer px-[10px] py-[6px] hover:bg-user-error hover:text-white rounded-[8px] transition-all duration-200 ease-in-out"
              >
                <LogOut className="h-[16px] w-[16px]" />
                {t("sidebarNav.logout")}
              </button>
            </div>
          </div>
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

export default DashboardSidebar;
