"use client";
import NoDataFound from "@/components/common/NoDataFound";
import Pagination from "@/components/common/Pagination";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { useEffect, useState } from "react";

const Notification = () => {
  const network = new NetworkService();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const t = useT();

  // Get all notifications
  const getAllNotifications = async () => {
    setLoading(true);
    try {
      const response = await network.get(ApiPath.notifications, {
        for: "user",
        page: currentPage,
        per_page: perPage,
      });

      const meta = response.data.data.meta;
      setPerPage(meta.per_page);
      setLastPage(meta.last_page);
      setTotal(meta.total);
      setNotifications(response.data.data);
      setUnreadCount(response.data.data.unread_count);
    } finally {
      setLoading(false);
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

  // notification styles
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

  // page change
  const handlePageClick = (event) => {
    const selectedPage = event.selected + 1;
    setCurrentPage(selectedPage);
  };

  useEffect(() => {
    getAllNotifications();
  }, [currentPage]);

  // notification skeleton loader
  const renderSkeleton = () =>
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => (
      <div
        key={i}
        className="py-[10px] sm:py-[16px] px-[10px] sm:px-[30px] flex flex-col sm:flex-row items-start gap-[10px] sm:gap-[16px] border-b border-b-[rgba(45,45,45,0.10)] justify-between animate-pulse"
      >
        <div className="flex items-start gap-[10px] sm:gap-[16px] w-full sm:w-auto">
          <div className="rounded-full h-[30px] w-[30px] flex-shrink-0 bg-gray-300"></div>
          <div className="w-full flex-shrink-0 space-y-1">
            <div className="h-4 bg-gray-300 rounded w-[200px]"></div>
            <div className="h-3 bg-gray-200 rounded w-[150px]"></div>
            <div className="h-3 bg-gray-200 rounded w-[80px]"></div>
          </div>
        </div>
      </div>
    ));

  return (
    <div>
      {loading ? (
        <div className="all-notification">{renderSkeleton()}</div>
      ) : (
        <div className="all-notification">
          {notifications?.unread_count > 0 && (
            <div className="flex justify-end mb-[20px]">
              <button
                className="primary-button primary-button-xl"
                onClick={markAllAsRead}
              >
                {t("buttonText.markAsRead")}
              </button>
            </div>
          )}
          {notifications?.notifications?.length === 0 ? (
            <div className="h-[calc(100vh-180px)] flex justify-center items-center">
              <NoDataFound message="No notifications found" />
            </div>
          ) : (
            <>
              {notifications?.notifications?.map((notification, index) => {
                const { icon, bg } =
                  notificationStyles[notification.type] ||
                  notificationStyles.default;

                return (
                  <div key={index}>
                    <div
                      className={`${
                        notification.is_read ? "" : "notification-gradient"
                      } py-[10px] sm:py-[16px] px-[10px] sm:px-[30px] flex flex-col sm:flex-row items-start gap-[10px] sm:gap-[16px] border-b border-b-[rgba(45,45,45,0.10)] justify-start sm:justify-between`}
                    >
                      <div className="flex items-start gap-[10px] sm:gap-[16px]">
                        <div
                          className={`icon ${bg} rounded-full h-[30px] w-[30px] flex items-center justify-center flex-shrink-0`}
                        >
                          <i
                            className={`${icon} text-[18px] text-white flex justify-center items-center`}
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
                    </div>
                  </div>
                );
              })}

              {notifications?.notifications?.length > 0 && (
                <div className="mt-[30px]">
                  <Pagination
                    lastPage={lastPage}
                    handlePageClick={handlePageClick}
                    currentPage={currentPage}
                    perPage={perPage}
                    total={total}
                  />
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default Notification;
