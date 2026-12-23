"use client";

import DisputeModal from "@/components/common/DisputeModal";
import { Spinner } from "@/components/ui/spinner";
import { useT } from "@/context/TranslationContext";
import { CreatedAtFormatDate } from "@/utils/utils";
import { Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const SellerOrderStatusSection = ({
  orderDetails,
  markReleasedLoading,
  handleMarkReleased,
  showDisputeModal,
  setShowDisputeModal,
  disputeReason,
  setDisputeReason,
  handleDisputeOrder,
  handleOpenLink,
}) => {
  const t = useT();
  const [copiedFieldKey, setCopiedFieldKey] = useState("");
  const copyTimeoutRef = useRef(null);

  const handleCopyField = async (value, fieldKey) => {
    if (value === null || value === undefined || value === "") return;

    try {
      await navigator.clipboard.writeText(String(value));
      setCopiedFieldKey(fieldKey);

      if (copyTimeoutRef.current) {
        clearTimeout(copyTimeoutRef.current);
      }

      copyTimeoutRef.current = setTimeout(() => {
        setCopiedFieldKey("");
      }, 3000);
    } catch {
      // Ignore clipboard errors silently.
    }
  };

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current) {
        clearTimeout(copyTimeoutRef.current);
      }
    };
  }, []);

  const renderPaymentFields = () =>
    orderDetails?.recipient_payment_method?.fields?.map((field, idx) => {
      const fieldKey = `${field?.name || "field"}-${idx}`;
      const isLink =
        typeof field.value === "string" &&
        (field.value.startsWith("http://") ||
          field.value.startsWith("https://"));
      return (
        <div
          key={idx}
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
              {t("p2p.clickToView")}
            </button>
          ) : (
            <div className="relative flex items-center gap-2">
              {copiedFieldKey === fieldKey ? (
                <span className="absolute -top-5 right-0 text-[11px] font-semibold text-user-success">
                  Copied
                </span>
              ) : null}
              <p className="text-user-success text-[14px] font-bold">
                {field.value}
              </p>
              <button
                type="button"
                onClick={() => handleCopyField(field.value, fieldKey)}
                className="text-user-primary text-[12px] font-bold underline hover:opacity-80 cursor-pointer"
              >
                <Copy className="w-4 h-4 text-user-primary" />
              </button>
            </div>
          )}
        </div>
      );
    });

  const renderOrderInfo = () => (
    <div className="bg-[#F9F9F9] p-4 rounded-[12px] mb-7.5">
      <div className="flex justify-between items-center mb-3 py-4 border-b border-user-border">
        <p className="text-user-paragraph text-[14px] font-medium">
          {t("p2p.fiatAmount")}
        </p>
        <p className="text-user-success text-[14px] font-bold">
          {orderDetails?.fiat_amount}
        </p>
      </div>

      <div className="flex justify-between items-center mb-3 pb-4 border-b border-user-border">
        <p className="text-user-paragraph text-[14px] font-medium">
          {t("p2p.assetQuantity")}
        </p>
        <p className="text-user-text text-[14px] font-bold">
          {orderDetails?.asset_amount}
        </p>
      </div>

      <div className="flex justify-between items-center mb-3 pb-4 border-b border-user-border">
        <p className="text-user-paragraph text-[14px] font-medium">
          {t("p2p.timeCreated")}
        </p>
        <p className="text-user-text text-[14px] font-bold">
          <CreatedAtFormatDate createdAt={orderDetails?.created_at} />
        </p>
      </div>

      <div className="flex justify-between items-center mb-3 pb-4">
        <p className="text-user-paragraph text-[14px] font-medium">
          {t("p2p.paymentMethodUsedByBuyer")}
        </p>
        <p className="text-user-text text-[14px] font-bold">
          {orderDetails?.recipient_payment_method?.name}
        </p>
      </div>

      {renderPaymentFields()}
    </div>
  );

  return (
    <div>
      {[
        "pending_payment",
        "paid",
        "completed",
        "cancelled",
        "disputed",
        "expired",
      ].includes(orderDetails?.status) && (
        <div className="border border-user-border rounded-[22px] p-5 sm:p-[30px]">
          <p className="text-user-text text-[16px] font-bold mb-3 border-b border-user-border pb-3">
            {t("p2p.orderInfo")}
          </p>

          {renderOrderInfo()}

          {/* Seller Action Buttons */}
          <div className="flex flex-col sm:flex-row items-center gap-3 mt-7.5">
            {orderDetails?.status === "paid" && (
              <div className="w-full">
                <button
                  onClick={handleMarkReleased}
                  disabled={markReleasedLoading}
                  className="group primary-button w-full"
                >
                  <span className="primary-button-hover-effect"></span>
                  <span className="primary-button-text">
                    {markReleasedLoading ? (
                      <div className="flex items-center gap-2">
                        <Spinner />
                        {t("p2p.releasing")}
                      </div>
                    ) : (
                      t("p2p.releaseCrypto")
                    )}
                  </span>
                </button>
              </div>
            )}

            {["paid"].includes(orderDetails?.status) && (
              <div className="w-full">
                <button
                  onClick={() => setShowDisputeModal(true)}
                  className="group primary-button w-full primary-border"
                >
                  <span className="primary-button-hover-effect"></span>
                  <span className="primary-button-text">
                    {t("p2p.disputeOrder")}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Dispute Modal */}
      <DisputeModal
        isOpen={showDisputeModal}
        onClose={() => setShowDisputeModal(false)}
        title={t("p2p.disputeOrder")}
        footer={
          <button
            className="group primary-button primary-button-xl w-full"
            onClick={handleDisputeOrder}
            disabled={!disputeReason}
          >
            <span className="primary-button-hover-effect"></span>
            <span className="primary-button-text">
              {disputeReason ? t("p2p.submit") : t("p2p.enterReason")}
            </span>
          </button>
        }
      >
        <div>
          <label className="user-label">
            {t("p2p.reason")} <span className="text-user-error">*</span>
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

export default SellerOrderStatusSection;
