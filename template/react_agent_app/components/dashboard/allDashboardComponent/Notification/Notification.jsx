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
        for: "agent",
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
        className="w-full flex flex-col sm:flex-row items-start sm:items-center justify-between gap-[10px] p-[16px] rounded-[11px] mb-[12px] last:mb-0 animate-pulse"
      >
        <div className="flex items-center gap-[10px] sm:gap-[16px] w-full sm:w-auto">
          <div className="rounded-full h-[40px] w-[40px] flex-shrink-0 bg-gray-300"></div>
          <div className="w-full flex-shrink-0">
            <div className="h-3 bg-gray-200 rounded w-[150px] mb-3"></div>
            <div className="h-3 bg-gray-200 rounded w-[80px]"></div>
          </div>
        </div>
        {/* <div className="h-[32px] w-[100px] bg-gray-300 rounded-md"></div> */}
      </div>
    ));

  return (
    <>
      <div>
        <div className="flex flex-wrap justify-between items-center mb-[35px]">
          <h4 className="text-[24px] font-semibold text-agent-text">
            {t("sidebarNav.notifications")}
          </h4>
          <div>
            <button className="primary-button-3" onClick={markAllAsRead}>
              {t("buttonText.markAsRead")}
            </button>
          </div>
        </div>
        <div className="bg-white rounded-[8px] p-[20px]">
          {loading ? (
            <div className="all-notification">{renderSkeleton()}</div>
          ) : (
            <div className="all-notification">
              {notifications?.notifications?.length === 0 ? (
                <div className="h-[calc(100vh-180px)] flex justify-center items-center">
                  <NoDataFound message="No notifications found" />
                </div>
              ) : (
                <>
                  {notifications?.notifications?.map((notification) => {
                    const { icon, bg } =
                      notificationStyles[notification.type] ||
                      notificationStyles.default;

                    return (
                      <div
                        className={`${
                          notification.is_read ? "" : "bg-[#F3F3F3]"
                        } w-full flex flex-col sm:flex-row items-start sm:items-center justify-between gap-[10px] p-[16px] rounded-[11px] mb-[12px] last:mb-0`}
                      >
                        <div className="left flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-[16px]">
                          <div
                            className={`${
                              notification.is_read ? "bg-[#F3F3F3]" : "bg-white"
                            } w-[40px] h-[40px] rounded-full flex items-center justify-center flex-shrink-0`}
                          >
                            <i
                              className={`${icon} text-agent-text text-[18px]`}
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
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          )}
        </div>
      </div>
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
  );
};

export default Notification;
