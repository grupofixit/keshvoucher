"use client";

import cancelIcon from "@/assets/dashboard/p2p/cancelled.svg";
import disputeIcon from "@/assets/dashboard/p2p/disputed.svg";
import expiredIcon from "@/assets/dashboard/p2p/expired.svg";
import paidIcon from "@/assets/dashboard/p2p/paid.svg";
import successIcon from "@/assets/dashboard/p2p/success.svg";
import { useT } from "@/context/TranslationContext";
import { useCountdown } from "@/hooks/useCountdown";
import { Icon } from "@iconify/react";
import Image from "next/image";

const BuyerOrderStatusTitle = ({ orderDetails, handleCopyOrderNumber }) => {
  const remainingTime = useCountdown(orderDetails?.payment_deadline_at);
  const t = useT();

  switch (orderDetails?.status) {
    case "pending_payment":
      return (
        <div>
          <h5 className="text-user-text text-[20px] font-semibold mb-3">
            {t("p2p.orderCreatedPayTheSellerWithin")}{" "}
            <span className="text-user-primary">
              {remainingTime || "--:--"}
            </span>
          </h5>
          <p className="text-user-paragraph text-[14px] font-medium mb-7.5">
            {t("p2p.orderNumber")}:{" "}
            <span className="text-user-text font-semibold inline-flex items-center gap-2">
              {orderDetails?.order_number}
              <span onClick={handleCopyOrderNumber}>
                <Icon
                  icon="lucide:copy"
                  width={14}
                  height={14}
                  className="text-user-primary cursor-pointer hover:scale-110 transition"
                />
              </span>
            </span>
          </p>
        </div>
      );

    case "completed":
      return (
        <StatusBlock
          icon={successIcon}
          title={t("p2p.orderCompleted")}
          description={`${t("p2p.orderNumber")}: ${orderDetails?.order_number}`}
        />
      );

    case "cancelled":
      return (
        <StatusBlock
          icon={cancelIcon}
          title={t("p2p.orderCancelled")}
          description={`${t("p2p.orderNumber")}: ${orderDetails?.order_number}`}
          titleClass="text-user-error"
        />
      );

    case "paid":
      return (
        <StatusBlock
          icon={paidIcon}
          title={t("p2p.pendingRelease")}
          description={`${t("p2p.orderNumber")}: ${orderDetails?.order_number}`}
        />
      );

    case "disputed":
      return (
        <StatusBlock
          icon={disputeIcon}
          title={t("p2p.orderDisputed")}
          description="The seller’s funds are locked in escrow. Our support team will review the evidence and respond shortly."
        />
      );

    case "expired":
      return (
        <StatusBlock
          icon={expiredIcon}
          title={t("p2p.orderExpired")}
          description="You did not complete the payment within the allowed time."
        />
      );

    default:
      return null;
  }
};

const StatusBlock = ({ icon, title, description, titleClass }) => (
  <div className="flex items-center gap-4 mb-7.5">
    <div>
      <Image
        src={icon}
        alt={title}
        width={42}
        height={42}
        className="w-[52px] h-[52px]"
      />
    </div>
    <div>
      <h5
        className={`text-[20px] font-semibold mb-2 ${titleClass || "text-user-text"}`}
      >
        {title}
      </h5>
      <p className="text-user-paragraph text-[14px] font-medium">
        {description}
      </p>
    </div>
  </div>
);

export default BuyerOrderStatusTitle;
