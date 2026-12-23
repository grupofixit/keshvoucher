import DisputeModal from "@/components/common/DisputeModal";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { CreatedAtFormatDate } from "@/utils/utils";
import Link from "next/link";

const OrderStatusSection = ({
  orderDetails,
  myPaymentMethods,
  selectedPaymentMethodId,
  setSelectedPaymentMethodId,
  handleOpenLink,
  showDeleteModal,
  setShowDeleteModal,
  deleteId,
  setDeleteId,
  handleMarkPaid,
  markPaidLoading,
  showDisputeModal,
  setShowDisputeModal,
  handleDisputeOrder,
  setDisputeReason,
  disputeReason,
  disputeLoading,
  handleChangePaymentMethod,
}) => {
  return (
    <div>
      {orderDetails?.status === "pending_payment" && (
        <div className="border border-user-border rounded-[22px] p-5 sm:p-[30px]">
          <p className="text-user-text text-[16px] font-bold mb-3 border-b border-user-border relative after:absolute after:top-1/2 after:-translate-y-1/2 rtl:after:right-0 ltr:after:left-0 after:w-[2px] after:h-[16px] after:rounded-full after:bg-user-primary rtl:pr-3 ltr:pl-3">
            Order Created
          </p>
          <div className="bg-[#F9F9F9] p-4 rounded-[12px] mb-7.5">
            <div className="flex justify-between items-center mb-3 py-4 border-b border-user-border">
              <p className="text-user-paragraph text-[14px] font-medium">
                Fiat Amount
              </p>
              <p className="text-user-success text-[14px] font-bold">
                {orderDetails?.fiat_amount}
              </p>
            </div>
            <div className="flex justify-between items-center mb-3 pb-4 border-b border-user-border">
              <p className="text-user-paragraph text-[14px] font-medium">
                Price
              </p>
              <p className="text-user-text text-[14px] font-bold">
                {orderDetails?.price}
              </p>
            </div>
            <div className="flex justify-between items-center mb-3 pb-4 border-b border-user-border">
              <p className="text-user-paragraph text-[14px] font-medium">Fee</p>
              <p className="text-user-error text-[14px] font-bold">
                {orderDetails?.fee_asset_amount}
              </p>
            </div>
            <div className="flex justify-between items-center mb-3 pb-4">
              <p className="text-user-paragraph text-[14px] font-medium">
                Receive Quantity
              </p>
              <p className="text-user-text text-[14px] font-bold">
                {orderDetails?.asset_amount}
              </p>
            </div>
          </div>
          <div className="mb-3 pb-3 border-b border-user-border">
            <p className="text-user-text text-[16px] font-bold relative after:absolute after:top-1/2 after:-translate-y-1/2 rtl:after:right-0 ltr:after:left-0 after:w-[2px] after:h-[16px] after:rounded-full after:bg-user-primary rtl:pr-3 ltr:pl-3">
              Open ({orderDetails?.recipient_payment_method?.name}) to transfer{" "}
              {orderDetails?.total_fiat_amount}
            </p>
            <p className="text-user-paragraph text-[13px] font-medium">
              Transfer the funds to the seller's account provided below.{" "}
            </p>
          </div>
          <div className="bg-[#F9F9F9] p-4 rounded-[12px] mb-7.5">
            <div>
              <Select
                value={selectedPaymentMethodId}
                onValueChange={(val) => handleChangePaymentMethod(val)}
              >
                <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border text-user-text rounded-[16px]">
                  <SelectValue placeholder="Change Method" />
                </SelectTrigger>
                <SelectContent className="rounded-[16px]">
                  <SelectGroup>
                    <SelectLabel>Available Payment Method</SelectLabel>
                    {myPaymentMethods?.payment_methods?.map((account) => (
                      <SelectItem
                        key={account?.payment_method?.id}
                        value={String(account?.payment_method?.id)}
                      >
                        {account.payment_method?.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div>
              {orderDetails?.recipient_payment_method?.fields?.map(
                (field, index) => {
                  const isLink =
                    typeof field.value === "string" &&
                    (field.value.startsWith("http://") ||
                      field.value.startsWith("https://"));

                  return (
                    <div
                      key={index}
                      className="flex justify-between items-center py-4 border-b border-user-border last:border-0"
                    >
                      <p className="text-user-paragraph text-[14px] font-medium">
                        {field.name}
                      </p>

                      {isLink ? (
                        <button
                          type="button"
                          onClick={() => handleOpenLink(field.value)}
                          className="text-user-primary text-[14px] font-bold underline hover:opacity-80 cursor-pointer"
                        >
                          Click to view
                        </button>
                      ) : (
                        <p className="text-user-success text-[14px] font-bold">
                          {field.value}
                        </p>
                      )}
                    </div>
                  );
                },
              )}
            </div>
          </div>
          <div>
            <p className="text-user-text text-[16px] font-bold mb-3 relative after:absolute after:top-1/2 after:-translate-y-1/2 rtl:after:right-0 ltr:after:left-0 after:w-[2px] after:h-[16px] after:rounded-full after:bg-user-primary rtl:pr-3 ltr:pl-3">
              Notify Seller
            </p>
            <p className="text-user-paragraph text-[14px] font-normal">
              After payment, remember to click the ‘Transferred, Notify Seller’
              button to facilitate the crypto release by the seller.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center gap-3 mt-7.5">
            <div className="w-full">
              <button
                onClick={() => {
                  setShowDeleteModal(true);
                  setDeleteId(orderDetails?.id);
                }}
                className="group primary-button w-full primary-border"
              >
                <span className="primary-button-hover-effect"></span>
                <span className="primary-button-text">Cancel Order</span>
              </button>
            </div>
            <div className="w-full">
              <button
                onClick={handleMarkPaid}
                className="group primary-button w-full"
                disabled={markPaidLoading}
              >
                <span className="primary-button-hover-effect"></span>
                <span className="primary-button-text">
                  {markPaidLoading ? (
                    <div className="flex items-center gap-2">
                      <Spinner />
                      Loading
                    </div>
                  ) : (
                    "Transferred, Notify Seller"
                  )}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
      {orderDetails?.status === "cancelled" && (
        <div className="border border-user-border rounded-[22px] p-5 sm:p-[30px] h-fit">
          <p className="text-user-text text-[16px] font-bold mb-3 pb-3 border-b border-user-border">
            Order info
          </p>
          <div className="bg-[#F9F9F9] p-4 rounded-[12px]">
            <div className="flex justify-between items-center mb-3 py-4 border-b border-user-border">
              <p className="text-user-paragraph text-[14px] font-medium">
                Fiat Amount
              </p>
              <p className="text-user-success text-[14px] font-bold">
                {orderDetails?.fiat_amount}
              </p>
            </div>
            <div className="flex justify-between items-center mb-3 pb-4 border-b border-user-border">
              <p className="text-user-paragraph text-[14px] font-medium">
                Price
              </p>
              <p className="text-user-text text-[14px] font-bold">
                {orderDetails?.price}
              </p>
            </div>
            <div className="flex justify-between items-center mb-3 pb-4 border-b border-user-border">
              <p className="text-user-paragraph text-[14px] font-medium">
                Total Quantity
              </p>
              <p className="text-user-text text-[14px] font-bold">
                {orderDetails?.asset_amount}
              </p>
            </div>
            <div className="flex justify-between items-center mb-3 pb-4 border-b border-user-border">
              <p className="text-user-paragraph text-[14px] font-medium">
                Time Create
              </p>
              <p className="text-user-text text-[14px] font-bold">
                <CreatedAtFormatDate createdAt={orderDetails?.created_at} />
              </p>
            </div>
            <div className="flex justify-between items-center mb-3 pb-4">
              <p className="text-user-paragraph text-[14px] font-medium">
                Payment Method
              </p>
              <p className="text-user-text text-[14px] font-bold">
                {orderDetails?.recipient_payment_method?.name}
              </p>
            </div>
          </div>
          <div className="mt-5">
            <Link
              href="/dashboard/p2p/my-orders"
              className="group primary-button w-full"
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">My Orders</span>
            </Link>
          </div>
        </div>
      )}
      {orderDetails?.status === "paid" && (
        <div className="border border-user-border rounded-[22px] p-5 sm:p-[30px] h-fit">
          <p className="text-user-text text-[16px] font-bold mb-3 pb-3 border-b border-user-border">
            Order info
          </p>
          <div className="bg-[#F9F9F9] p-4 rounded-[12px]">
            <div className="flex justify-between items-center mb-3 py-4 border-b border-user-border">
              <p className="text-user-paragraph text-[14px] font-medium">
                Fiat Amount
              </p>
              <p className="text-user-success text-[14px] font-bold">
                {orderDetails?.fiat_amount}
              </p>
            </div>
            <div className="flex justify-between items-center mb-3 pb-4 border-b border-user-border">
              <p className="text-user-paragraph text-[14px] font-medium">
                Price
              </p>
              <p className="text-user-text text-[14px] font-bold">
                {orderDetails?.price}
              </p>
            </div>
            <div className="flex justify-between items-center mb-3 pb-4 border-b border-user-border">
              <p className="text-user-paragraph text-[14px] font-medium">
                Total Quantity
              </p>
              <p className="text-user-text text-[14px] font-bold">
                {orderDetails?.asset_amount}
              </p>
            </div>
            <div className="flex justify-between items-center mb-3 pb-4 border-b border-user-border">
              <p className="text-user-paragraph text-[14px] font-medium">
                Time Create
              </p>
              <p className="text-user-text text-[14px] font-bold">
                <CreatedAtFormatDate createdAt={orderDetails?.created_at} />
              </p>
            </div>
            <div className="flex justify-between items-center mb-3 pb-4">
              <p className="text-user-paragraph text-[14px] font-medium">
                Payment Method
              </p>
              <p className="text-user-text text-[14px] font-bold">
                {orderDetails?.recipient_payment_method?.name}
              </p>
            </div>
          </div>
          <div className="mt-5 flex items-center gap-3">
            <Link
              href="/dashboard/p2p/my-orders"
              className="group primary-button w-full primary-border"
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">My Orders</span>
            </Link>
            <button
              className="group primary-button w-full"
              onClick={() => setShowDisputeModal(true)}
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">Dispute Order</span>
            </button>
          </div>
        </div>
      )}
      {orderDetails?.status === "disputed" && (
        <div className="border border-user-border rounded-[22px] p-5 sm:p-[30px] h-fit">
          <p className="text-user-text text-[16px] font-bold mb-3 pb-3 border-b border-user-border">
            Order info
          </p>
          <div className="bg-[#F9F9F9] p-4 rounded-[12px]">
            <div className="flex justify-between items-center mb-3 py-4 border-b border-user-border">
              <p className="text-user-paragraph text-[14px] font-medium">
                Fiat Amount
              </p>
              <p className="text-user-success text-[14px] font-bold">
                {orderDetails?.fiat_amount}
              </p>
            </div>
            <div className="flex justify-between items-center mb-3 pb-4 border-b border-user-border">
              <p className="text-user-paragraph text-[14px] font-medium">
                Price
              </p>
              <p className="text-user-text text-[14px] font-bold">
                {orderDetails?.price}
              </p>
            </div>
            <div className="flex justify-between items-center mb-3 pb-4 border-b border-user-border">
              <p className="text-user-paragraph text-[14px] font-medium">
                Total Quantity
              </p>
              <p className="text-user-text text-[14px] font-bold">
                {orderDetails?.asset_amount}
              </p>
            </div>
            <div className="flex justify-between items-center mb-3 pb-4 border-b border-user-border">
              <p className="text-user-paragraph text-[14px] font-medium">
                Time Create
              </p>
              <p className="text-user-text text-[14px] font-bold">
                <CreatedAtFormatDate createdAt={orderDetails?.created_at} />
              </p>
            </div>
            <div className="flex justify-between items-center mb-3 pb-4">
              <p className="text-user-paragraph text-[14px] font-medium">
                Payment Method
              </p>
              <p className="text-user-text text-[14px] font-bold">
                {orderDetails?.recipient_payment_method?.name}
              </p>
            </div>
          </div>
          <div className="mt-5">
            <Link
              href="/dashboard/p2p/my-orders"
              className="group primary-button w-full"
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">My Orders</span>
            </Link>
          </div>
        </div>
      )}
      {orderDetails?.status === "completed" && (
        <div className="border border-user-border rounded-[22px] p-5 sm:p-[30px] h-fit">
          <p className="text-user-text text-[16px] font-bold mb-3 pb-3 border-b border-user-border">
            Order info
          </p>
          <div className="bg-[#F9F9F9] p-4 rounded-[12px]">
            <div className="flex justify-between items-center mb-3 py-4 border-b border-user-border">
              <p className="text-user-paragraph text-[14px] font-medium">
                Fiat Amount
              </p>
              <p className="text-user-success text-[14px] font-bold">
                {orderDetails?.fiat_amount}
              </p>
            </div>
            <div className="flex justify-between items-center mb-3 pb-4 border-b border-user-border">
              <p className="text-user-paragraph text-[14px] font-medium">
                Price
              </p>
              <p className="text-user-text text-[14px] font-bold">
                {orderDetails?.price}
              </p>
            </div>
            <div className="flex justify-between items-center mb-3 pb-4 border-b border-user-border">
              <p className="text-user-paragraph text-[14px] font-medium">
                Total Quantity
              </p>
              <p className="text-user-text text-[14px] font-bold">
                {orderDetails?.asset_amount}
              </p>
            </div>
            <div className="flex justify-between items-center mb-3 pb-4 border-b border-user-border">
              <p className="text-user-paragraph text-[14px] font-medium">
                Time Create
              </p>
              <p className="text-user-text text-[14px] font-bold">
                <CreatedAtFormatDate createdAt={orderDetails?.created_at} />
              </p>
            </div>
            <div className="flex justify-between items-center mb-3 pb-4">
              <p className="text-user-paragraph text-[14px] font-medium">
                Payment Method
              </p>
              <p className="text-user-text text-[14px] font-bold">
                {orderDetails?.recipient_payment_method?.name}
              </p>
            </div>
          </div>
          <div className="mt-5">
            <Link
              href="/dashboard/p2p/my-orders"
              className="group primary-button w-full"
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">My Orders</span>
            </Link>
          </div>
        </div>
      )}
      {orderDetails?.status === "expired" && (
        <div className="border border-user-border rounded-[22px] p-5 sm:p-[30px] h-fit">
          <p className="text-user-text text-[16px] font-bold mb-3 pb-3 border-b border-user-border">
            Order info
          </p>
          <div className="bg-[#F9F9F9] p-4 rounded-[12px]">
            <div className="flex justify-between items-center mb-3 py-4 border-b border-user-border">
              <p className="text-user-paragraph text-[14px] font-medium">
                Fiat Amount
              </p>
              <p className="text-user-success text-[14px] font-bold">
                {orderDetails?.fiat_amount}
              </p>
            </div>
            <div className="flex justify-between items-center mb-3 pb-4 border-b border-user-border">
              <p className="text-user-paragraph text-[14px] font-medium">
                Price
              </p>
              <p className="text-user-text text-[14px] font-bold">
                {orderDetails?.price}
              </p>
            </div>
            <div className="flex justify-between items-center mb-3 pb-4 border-b border-user-border">
              <p className="text-user-paragraph text-[14px] font-medium">
                Total Quantity
              </p>
              <p className="text-user-text text-[14px] font-bold">
                {orderDetails?.asset_amount}
              </p>
            </div>
            <div className="flex justify-between items-center mb-3 pb-4 border-b border-user-border">
              <p className="text-user-paragraph text-[14px] font-medium">
                Time Create
              </p>
              <p className="text-user-text text-[14px] font-bold">
                <CreatedAtFormatDate createdAt={orderDetails?.created_at} />
              </p>
            </div>
            <div className="flex justify-between items-center mb-3 pb-4">
              <p className="text-user-paragraph text-[14px] font-medium">
                Payment Method
              </p>
              <p className="text-user-text text-[14px] font-bold">
                {orderDetails?.recipient_payment_method?.name}
              </p>
            </div>
          </div>
          <div className="mt-5">
            <Link
              href="/dashboard/p2p/my-orders"
              className="group primary-button w-full"
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">My Orders</span>
            </Link>
          </div>
        </div>
      )}

      <DisputeModal
        isOpen={showDisputeModal}
        onClose={() => setShowDisputeModal(false)}
        title="Dispute Order"
        footer={
          <>
            <button
              className="group primary-button primary-button-xl w-full"
              onClick={handleDisputeOrder}
              disabled={disputeLoading}
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">
                {disputeLoading ? (
                  <div className="flex items-center gap-2">
                    <Spinner />
                    Submitting
                  </div>
                ) : (
                  "Submit"
                )}
              </span>
            </button>
          </>
        }
      >
        <div>
          <label className="user-label">
            Reason <span className="text-user-error">*</span>
          </label>
          <textarea
            className="user-textarea"
            rows={4}
            value={disputeReason}
            onChange={(e) => setDisputeReason(e.target.value)}
          />
        </div>
      </DisputeModal>
    </div>
  );
};

export default OrderStatusSection;
