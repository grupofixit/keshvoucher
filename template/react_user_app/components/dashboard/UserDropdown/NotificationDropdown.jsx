"use client";
import NoDataFound from "@/components/common/NoDataFound";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { Icon } from "@iconify/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const NotificationDropdown = () => {
  const network = new NetworkService();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationDropdown, setNotificationDropdown] = useState(false);
  const dropdownRef = useRef(null);
  const router = useRouter();
  const pathname = usePathname();
  const t = useT();

  // Get all notifications
  const getAllNotifications = async () => {
    try {
      const response = await network.get(ApiPath.notifications, {
        for: "user",
      });

      setNotifications(response?.data?.data);
      setUnreadCount(response?.data?.data?.unread_count);
    } finally {
    }
  };

  // mark all as read
  const markAllAsRead = async () => {
    try {
      setNotifications((prev) => {
        if (!prev?.notifications) return prev;
        return {
          ...prev,
          notifications: prev.notifications.map((n) => ({
            ...n,
            is_read: true,
          })),
          unread_count: 0,
        };
      });
      setUnreadCount(0);

      await network.post(
        ApiPath.markAsReadNotification,
        {},
        {
          for: "user",
        }
      );
    } finally {
    }
  };

  // notification styles based on type
  const notificationStyles = {
    user_mail: {
      icon: "fi fi-rr-envelope",
      bg: "bg-[#FF9F81]",
    },
    user_manual_deposit_approved: {
      icon: "fi fi-rr-shield-check",
      bg: "bg-[#14AE6F]",
    },
    user_manual_deposit_rejected: {
      icon: "fi fi-rr-vote-nay",
      bg: "bg-[#EC4963]",
    },
    user_invoice_payment: {
      icon: "fi fi-rr-credit-card",
      bg: "bg-[#14AE6F]",
    },
    user_request_money: {
      icon: "fi fi-rr-loan",
      bg: "bg-[#FFAB65]",
    },
    user_gift_redeemed: {
      icon: "fi fi-rr-basket-shopping-simple",
      bg: "bg-[#7D5CFF]",
    },
    user_receive_money: {
      icon: "fi fi-rr-hand-bill",
      bg: "bg-[#9000FF]",
    },
    user_referral_join: {
      icon: "fi fi-rr-referral",
      bg: "bg-[#087070]",
    },
    user_ticket_reply: {
      icon: "fi fi-rr-tickets",
      bg: "bg-[#00A2FF]",
    },
    user_ticket_closed: {
      icon: "fi fi-rr-tickets",
      bg: "bg-gray-500",
    },
    user_cash_in: {
      icon: "fi fi-rr-inbox-in",
      bg: "bg-[#FFAA00]",
    },
    kyc_action: {
      icon: "fi fi-rr-lock",
      bg: "bg-[#B75931]",
    },
    forgot_password: {
      icon: "fi fi-rr-password-lock",
      bg: "bg-[#A6B28B]",
    },
    email_verification: {
      icon: "fi fi-rr-newsletter-subscribe",
      bg: "bg-[#799EFF]",
    },
    forgot_password_otp: {
      icon: "fa-lock",
      bg: "bg-orange-400",
    },
    message: {
      icon: "fi fi-rr-envelope",
      bg: "bg-[#FF9F81]",
    },
    default: {
      icon: "fi fi-rr-newsletter-subscribe",
      bg: "bg-gray-400",
    },
  };

  useEffect(() => {
    getAllNotifications();
  }, []);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setNotificationDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // close on route change
  useEffect(() => {
    setNotificationDropdown(false);
  }, [pathname]);

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        className="w-[35px] h-[35px] sm:w-[40px] sm:h-[40px] flex-shrink-0 rounded-full bg-white flex items-center justify-center cursor-pointer"
        onClick={() => setNotificationDropdown((prev) => !prev)}
      >
        <span className="relative">
          <Icon
            icon="lucide:bell"
            width="18"
            height="18"
            className="text-user-text"
          />
          {unreadCount > 0 && (
            <span className="absolute top-0 rtl:left-0 ltr:right-0 w-2 h-2 bg-red-500 rounded-full"></span>
          )}
        </span>
      </button>

      {/* Dropdown with animation */}
      <div
        className={`absolute rtl:left-0 ltr:right-0 mt-[10px] w-[255px] sm:w-[433px] bg-white border-2 border-[rgba(116,69,255,0.16)] rounded-[16px] shadow-lg z-10 transform transition-all duration-300 origin-top ${
          notificationDropdown
            ? "opacity-100 scale-y-100"
            : "opacity-0 scale-y-0 pointer-events-none"
        }`}
      >
        <div>
          <div className="flex justify-between items-center px-[10px] sm:px-[30px] py-[10px] sm:py-[24px] border-b border-b-[rgba(45,45,45,0.16)]">
            <h3 className="text-base sm:text-lg font-bold text-user-text">
              {t("title.notifications")}
            </h3>
            <div className="flex items-center gap-1 sm:gap-[20px]">
              {notifications?.unread_count > 0 && (
                <button
                  onClick={markAllAsRead}
                  className="text-[12px] sm:text-[14px] font-semibold text-user-primary cursor-pointer"
                >
                  {t("buttonText.markAsRead")}
                </button>
              )}
              <button
                className="cursor-pointer text-user-paragraph"
                onClick={() => setNotificationDropdown(false)}
              >
                <Icon icon="lucide:x" width="24" height="24" />
              </button>
            </div>
          </div>
          <div className="max-h-[532px] overflow-y-auto">
            {notifications?.notifications?.length === 0 ? (
              <>
                <div className="my-4">
                  <NoDataFound message="No notifications found" />
                </div>
              </>
            ) : (
              <>
                {notifications?.notifications?.map((notification) => {
                  const { icon, bg } =
                    notificationStyles[notification.type] ||
                    notificationStyles.default;

                  return (
                    <div
                      key={notification.id}
                      className={`${
                        notification.is_read ? "" : "notification-gradient"
                      } py-[10px] sm:py-[16px] px-[10px] sm:px-[30px] flex items-start gap-[10px] sm:gap-[16px] border-b border-b-[rgba(45,45,45,0.10)]`}
                    >
                      <div
                        className={`icon ${bg} rounded-full h-[25px] w-[25px] sm:h-[30px] sm:w-[30px] flex items-center justify-center flex-shrink-0`}
                      >
                        <i
                          className={`${icon} text-[12px] sm:text-[18px] text-white flex justify-center items-center`}
                        ></i>
                      </div>
                      <div className="content">
                        <h4 className="text-[16px] font-bold text-user-text mb-[6px]">
                          {notification.title}
                        </h4>
                        <p className="text-[14px] font-medium text-[rgba(45,45,45,0.80)] mb-[10px] two-line-ellipsis">
                          {notification.message}
                        </p>
                        <span className="block text-[12px] font-medium text-[rgba(45,45,45,0.60)]">
                          {notification.created_at}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </>
            )}
          </div>
          {notifications?.notifications?.length > 0 && (
            <div className="flex justify-center items-center py-[16px] px-[30px]">
              <Link
                href="/dashboard/notifications"
                className="text-[14px] font-bold text-user-primary"
              >
                {t("buttonText.viewAll")}
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default NotificationDropdown;
