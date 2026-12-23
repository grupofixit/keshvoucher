"use client";
import notificationIcon from "@/assets/dashboard/sidebar-icon/notification-icon.svg";
import userLine from "@/assets/dashboard/user/user-line.png";
import NoDataFound from "@/components/common/NoDataFound";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { Icon } from "@iconify/react";
import Image from "next/image";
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

  // console.log("notifications:", notifications);

  // Get all notifications
  const getAllNotifications = async () => {
    try {
      const response = await network.get(ApiPath.notifications, {
        for: "agent",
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
          for: "agent",
        }
      );
    } finally {
    }
  };

  // notification styles based on type
  const notificationStyles = {
    user_mail: {
      icon: "fi fi-rr-envelope-open",
    },
    user_manual_deposit_approved: {
      icon: "fi fi-rr-shield-check",
    },
    user_manual_deposit_rejected: {
      icon: "fi fi-rr-octagon-xmark",
    },
    user_invoice_payment: {
      icon: "fi fi-rr-receipt",
    },
    user_request_money: {
      icon: "fi fi-rr-loan",
    },
    user_gift_redeemed: {
      icon: "fi fi-rr-basket-shopping-simple",
    },
    user_receive_money: {
      icon: "fi fi-rr-hand-bill",
    },
    user_referral_join: {
      icon: "fi fi-rr-referral",
    },
    user_ticket_reply: {
      icon: "fi fi-rr-tickets",
    },
    user_ticket_closed: {
      icon: "fi fi-rr-tickets",
    },
    user_cash_in: {
      icon: "fi fi-rr-inbox-in",
    },
    kyc_action: {
      icon: "fi fi-rr-lock",
    },
    forgot_password: {
      icon: "fi fi-rr-password-lock",
    },
    email_verification: {
      icon: "fi fi-rr-newsletter-subscribe",
    },
    forgot_password_otp: {
      icon: "fa-lock",
    },
    message: {
      icon: "fi fi-rr-envelope",
    },
    default: {
      icon: "fi fi-rr-newsletter-subscribe",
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
          <Image
            src={notificationIcon}
            alt="Notification"
            width={20}
            height={20}
            className="w-[24px] h-[24px]"
          />
          {unreadCount > 0 && (
            <span className="absolute top-0 rtl:left-[2px] ltr:right-[2px] w-2 h-2 bg-red-500 rounded-full"></span>
          )}
        </span>
      </button>

      <div
        className={`absolute rtl:left-[-20px] ltr:right-[-20px] sm:rtl:left-0 sm:ltr:right-0 mt-[10px] w-[255px] sm:w-[433px] bg-white border-2 border-[rgba(26,32,44,0.16)] rounded-[8px] z-10 transform transition-all duration-300 origin-top ${
          notificationDropdown
            ? "opacity-100 scale-y-100"
            : "opacity-0 scale-y-0 pointer-events-none"
        }`}
      >
        <div>
          <div className="flex justify-between items-center px-[16px] py-[16px]">
            <h3 className="text-base sm:text-lg font-bold text-agent-text">
              {t("sidebarNav.notifications")}
            </h3>
            <div className="flex items-center gap-1 sm:gap-[20px]">
              <button
                className="cursor-pointer text-agent-paragraph"
                onClick={() => setNotificationDropdown(false)}
              >
                <Icon icon="lucide:x" width="24" height="24" />
              </button>
            </div>
          </div>
          <div>
            <Image
              src={userLine}
              alt="Notification"
              width={20}
              height={20}
              className="w-full h-[2px]"
            />
          </div>
          <div className="max-h-[532px] overflow-y-auto">
            <div className="px-[16px] py-[16px] space-y-[12px]">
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
                        className={`flex items-start gap-[10px] sm:gap-[16px] bg-[#F3F3F3] rounded-[10px] p-[10px] sm:p-[16px] ${
                          notification.is_read ? "" : "bg-[#F9EBFF]"
                        }`}
                      >
                        <div
                          className={`icon bg-white rounded-full h-[30px] w-[30px] sm:h-[40px] sm:w-[40px] flex items-center justify-center flex-shrink-0`}
                        >
                          <i
                            className={`${icon} text-[12px] sm:text-[18px] text-agent-text flex justify-center items-center`}
                          ></i>
                        </div>
                        <div>
                          <h6 className="text-[15px] font-semibold text-agent-text mb-[8px]">
                            {notification.title}
                          </h6>
                          <p className="text-[12px] font-medium text-[rgba(12,3,16,0.80)]">
                            {notification.created_at}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          </div>
          <div className="flex justify-between items-center px-[16px] py-[16px]">
            {notifications?.unread_count > 0 && (
              <button
                className="underline text-[14px] font-semibold text-agent-text"
                onClick={markAllAsRead}
              >
                {t("buttonText.markAsRead")}
              </button>
            )}
            <div
              className={`${
                notifications?.unread_count > 0 ? "" : "flex mx-auto"
              }`}
            >
              <Link
                href="/dashboard/notifications"
                className="text-[14px] font-semibold text-agent-primary"
              >
                {t("buttonText.viewAll")}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default NotificationDropdown;
