import cancelIcon from "@/assets/dashboard/p2p/cancelled.svg";
import disputeIcon from "@/assets/dashboard/p2p/disputed.svg";
import expiredIcon from "@/assets/dashboard/p2p/expired.svg";
import paidIcon from "@/assets/dashboard/p2p/paid.svg";
import successIcon from "@/assets/dashboard/p2p/success.svg";
import { useCountdown } from "@/hooks/useCountdown";
import { Icon } from "@iconify/react";
import Image from "next/image";

const OrderStatusTitleSection = ({ orderDetails, handleCopyOrderNumber }) => {
  const remainingTime = useCountdown(orderDetails?.payment_deadline_at);

  if (orderDetails?.status === "pending_payment") {
    return (
      <div>
        <div>
          <h5 className="text-user-text text-[20px] font-semibold mb-3">
            Order Created, Pay the Seller within{" "}
            <span className="text-user-primary">
              {remainingTime || "--:--"}
            </span>
          </h5>
          <p className="text-user-paragraph text-[14px] font-medium mb-7.5">
            Order number:{" "}
            <span className="text-user-text font-semibold inline-flex items-center gap-2">
              {orderDetails?.order_number}
              <span onClick={handleCopyOrderNumber}>
                <Icon
                  icon="lucide:copy"
                  width="14"
                  height="14"
                  className="text-user-primary cursor-pointer hover:scale-110 transition"
                />
              </span>
            </span>
          </p>
        </div>
      </div>
    );
  }
  if (orderDetails?.status === "completed") {
    return (
      <div>
        <div className="flex items-center gap-4 mb-7.5">
          <div>
            <Image
              src={successIcon}
              alt="cancel"
              width={42}
              height={42}
              className="w-[52px] h-[52px]"
            />
          </div>
          <div>
            <h5 className="text-user-text text-[20px] font-semibold mb-2">
              Order Completed
            </h5>
            <p className="text-user-paragraph text-[14px] font-medium">
              Order number:{" "}
              <span className="text-user-text font-semibold">
                {orderDetails?.order_number}
              </span>
            </p>
          </div>
        </div>
      </div>
    );
  }
  if (orderDetails?.status === "cancelled") {
    return (
      <div>
        <div className="flex items-center gap-4 mb-7.5">
          <div>
            <Image
              src={cancelIcon}
              alt="cancel"
              width={42}
              height={42}
              className="w-[52px] h-[52px]"
            />
          </div>
          <div>
            <h5 className="text-user-error text-[20px] font-semibold mb-2">
              Order Cancelled
            </h5>
            <p className="text-user-paragraph text-[14px] font-medium">
              Order number:{" "}
              <span className="text-user-text font-semibold">
                {orderDetails?.order_number}
              </span>
            </p>
          </div>
        </div>
      </div>
    );
  }
  if (orderDetails?.status === "paid") {
    return (
      <div>
        <div className="flex items-center gap-4 mb-7.5">
          <div>
            <Image
              src={paidIcon}
              alt="paid"
              width={42}
              height={42}
              className="w-[52px] h-[52px]"
            />
          </div>
          <div>
            <h5 className="text-user-text text-[20px] font-semibold mb-2">
              Pending Release
            </h5>
            <p className="text-user-paragraph text-[14px] font-medium">
              Order number:{" "}
              <span className="text-user-text font-semibold">
                {orderDetails?.order_number}
              </span>
            </p>
          </div>
        </div>
      </div>
    );
  }
  if (orderDetails?.status === "disputed") {
    return (
      <div>
        <div className="flex items-center gap-4 mb-7.5">
          <div>
            <Image
              src={disputeIcon}
              alt="paid"
              width={42}
              height={42}
              className="w-[52px] h-[52px]"
            />
          </div>
          <div>
            <h5 className="text-user-text text-[20px] font-semibold mb-2">
              Order Disputed
            </h5>
            <p className="text-user-paragraph text-[14px] font-medium">
              The seller’s funds are locked in escrow. Our support team will
              review the evidence and respond shortly.
            </p>
          </div>
        </div>
      </div>
    );
  }
  if (orderDetails?.status === "expired") {
    return (
      <div>
        <div className="flex items-center gap-4 mb-7.5">
          <div>
            <Image
              src={expiredIcon}
              alt="paid"
              width={42}
              height={42}
              className="w-[52px] h-[52px]"
            />
          </div>
          <div>
            <h5 className="text-user-text text-[20px] font-semibold mb-2">
              Order Expired
            </h5>
            <p className="text-user-paragraph text-[14px] font-medium">
              You did not complete the payment within the allowed time.
            </p>
          </div>
        </div>
      </div>
    );
  }
  return null;
};

export default OrderStatusTitleSection;
