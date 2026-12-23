"use client";
import DeleteConfirmationModal from "@/components/common/DeleteConfirmationModal";
import { Spinner } from "@/components/ui/spinner";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import BuyerOrderStatusSection from "./BuyerOrderStatusSection";
import BuyerOrderStatusTitle from "./BuyerOrderStatusTitle";
import OrderChat from "./OrderChat";
import SellerOrderStatusSection from "./SellerOrderStatusSection";
import SellerOrderStatusTitle from "./SellerOrderStatusTitle";

const OrderDetails = () => {
  const networkService = new NetworkService();
  const searchParams = useSearchParams();
  const id = searchParams.get("id");
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [orderDetails, setOrderDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState([]);
  const [userMessage, setUserMessage] = useState("");
  const [sendMessageLoading, setSendMessageLoading] = useState(false);
  const [attachments, setAttachments] = useState([]);
  const [myPaymentMethods, setMyPaymentMethods] = useState([]);
  const [deleteId, setDeleteId] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [markPaidLoading, setMarkPaidLoading] = useState(false);
  const [disputeLoading, setDisputeLoading] = useState(false);
  const [showDisputeModal, setShowDisputeModal] = useState(false);
  const [disputeReason, setDisputeReason] = useState("");
  const fileInputRef = useRef(null);
  const [selectedPaymentMethodId, setSelectedPaymentMethodId] = useState(null);
  const [markReleasedLoading, setMarkReleasedLoading] = useState(false);
  const t = useT();

  useEffect(() => {
    if (orderDetails?.payment_method?.id) {
      setSelectedPaymentMethodId(String(orderDetails.payment_method.id));
    }
  }, [orderDetails]);
  const selectedPaymentAccount = myPaymentMethods?.payment_accounts?.find(
    (acc) => String(acc.id) === selectedPaymentMethodId,
  );

  //fetch order details
  const fetchOrderDetails = async () => {
    setLoading(true);
    try {
      const res = await networkService.get(ApiPath.p2pOrderDetails(id));
      if (res.status === "completed") {
        setOrderDetails(res.data.data);
      }
    } finally {
      setLoading(false);
    }
  };

  //fetch message
  const fetchMessage = async () => {
    try {
      const res = await networkService.get(ApiPath.p2pOrderChat(id));
      if (res.status === "completed") {
        setMessage(res.data.data);
      }
    } finally {
    }
  };

  //fetch my payment methods
  const fetchMyPaymentMethods = async () => {
    try {
      const res = await networkService.get(
        ApiPath.myPaymentMethodList(orderDetails?.ad_id),
      );
      if (res.status === "completed") {
        setMyPaymentMethods(res.data.data);
      }
    } finally {
    }
  };

  useEffect(() => {
    if (id) {
      fetchOrderDetails();
    }
  }, [id]);

  useEffect(() => {
    if (orderDetails) {
      fetchMessage();
    }
  }, [orderDetails]);

  useEffect(() => {
    if (orderDetails) {
      fetchMyPaymentMethods();
    }
  }, [orderDetails]);

  // handle copy order number
  const handleCopyOrderNumber = async () => {
    if (!orderDetails?.order_number) return;

    try {
      await navigator.clipboard.writeText(orderDetails.order_number);
      toast.success("Order number copied");
    } catch {
      toast.error("Failed to copy");
    }
  };

  //handle send message
  const handleSendMessage = async () => {
    if (!userMessage) {
      toast.error("Please enter a message");
      return;
    }
    const formData = new FormData();
    formData.append("message", userMessage);

    attachments.forEach((item) => {
      formData.append("attachment", item.file);
    });

    setSendMessageLoading(true);
    try {
      const res = await networkService.postFormData(
        ApiPath.p2pOrderChat(id),
        formData,
      );

      if (res.status === "completed") {
        toast.success("Message sent successfully");
        setUserMessage("");
        setAttachments([]);
        fetchMessage();
      }
    } finally {
      setSendMessageLoading(false);
    }
  };

  //handle cancel order
  const handleCancelOrder = async () => {
    setDeleteLoading(true);
    try {
      const res = await networkService.post(ApiPath.p2pOrderCancel(id), {});
      if (res.status === "completed") {
        toast.success("Order canceled successfully");
        fetchOrderDetails();
      }
    } finally {
      setDeleteLoading(false);
      setShowDeleteModal(false);
      setDeleteId(null);
    }
  };

  //handle mark paid
  const handleMarkPaid = async () => {
    setMarkPaidLoading(true);
    try {
      const res = await networkService.post(ApiPath.p2pOrderMarkPaid(id), {});
      if (res.status === "completed") {
        toast.success("Order marked as paid successfully");
        fetchOrderDetails();
      }
    } finally {
      setMarkPaidLoading(false);
    }
  };

  //handle dispute order
  const handleDisputeOrder = async () => {
    if (!disputeReason) {
      toast.error("Please enter a reason");
      return;
    }
    setDisputeLoading(true);
    try {
      const res = await networkService.post(ApiPath.p2pOrderDispute(id), {
        reason: disputeReason,
      });
      if (res.status === "completed") {
        toast.success("Order disputed successfully");
        fetchOrderDetails();
      }
    } finally {
      setDisputeLoading(false);
      setShowDisputeModal(false);
      setDisputeReason("");
    }
  };

  //handle change payment method
  const handleChangePaymentMethod = async (paymentMethodId) => {
    setSelectedPaymentMethodId(paymentMethodId);
    try {
      const res = await networkService.post(
        ApiPath.p2pOrderPaymentMethodChange(id),
        {
          payment_method_id: paymentMethodId,
          _method: "PATCH",
        },
      );
      if (res.status === "completed") {
        toast.success("Payment method updated successfully");
        fetchOrderDetails();
      }
    } catch {
      toast.error("Failed to update payment method");
    }
  };

  //handle mark released
  const handleMarkReleased = async () => {
    setMarkReleasedLoading(true);
    try {
      const res = await networkService.post(
        ApiPath.p2pOrderMarkReleased(id),
        {},
      );
      if (res.status === "completed") {
        toast.success("Order marked as released successfully");
        fetchOrderDetails();
      }
    } finally {
      setMarkReleasedLoading(false);
    }
  };

  // Reusable helper
  const handleOpenLink = (url) => {
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.click();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="max-w-[1088px] mx-auto relative">
      {/* order complete section title */}
      {orderDetails?.role?.is_buyer === true ? (
        <BuyerOrderStatusTitle
          orderDetails={orderDetails}
          handleCopyOrderNumber={handleCopyOrderNumber}
        />
      ) : (
        <SellerOrderStatusTitle
          orderDetails={orderDetails}
          handleCopyOrderNumber={handleCopyOrderNumber}
        />
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-7 2xl:gap-15">
        {/* order created section */}
        {orderDetails?.role?.is_buyer === true ? (
          <BuyerOrderStatusSection
            orderDetails={orderDetails}
            myPaymentMethods={myPaymentMethods}
            selectedPaymentMethodId={selectedPaymentMethodId}
            setSelectedPaymentMethodId={setSelectedPaymentMethodId}
            handleOpenLink={handleOpenLink}
            showDeleteModal={showDeleteModal}
            setShowDeleteModal={setShowDeleteModal}
            deleteId={deleteId}
            setDeleteId={setDeleteId}
            handleMarkPaid={handleMarkPaid}
            markPaidLoading={markPaidLoading}
            showDisputeModal={showDisputeModal}
            setShowDisputeModal={setShowDisputeModal}
            handleDisputeOrder={handleDisputeOrder}
            disputeLoading={disputeLoading}
            disputeReason={disputeReason}
            setDisputeReason={setDisputeReason}
            handleChangePaymentMethod={handleChangePaymentMethod}
          />
        ) : (
          <SellerOrderStatusSection
            orderDetails={orderDetails}
            myPaymentMethods={myPaymentMethods}
            selectedPaymentMethodId={selectedPaymentMethodId}
            setSelectedPaymentMethodId={setSelectedPaymentMethodId}
            handleOpenLink={handleOpenLink}
            showDeleteModal={showDeleteModal}
            setShowDeleteModal={setShowDeleteModal}
            deleteId={deleteId}
            setDeleteId={setDeleteId}
            handleMarkPaid={handleMarkPaid}
            markPaidLoading={markPaidLoading}
            showDisputeModal={showDisputeModal}
            setShowDisputeModal={setShowDisputeModal}
            handleDisputeOrder={handleDisputeOrder}
            disputeLoading={disputeLoading}
            disputeReason={disputeReason}
            setDisputeReason={setDisputeReason}
            handleChangePaymentMethod={handleChangePaymentMethod}
            handleMarkReleased={handleMarkReleased}
            markReleasedLoading={markReleasedLoading}
          />
        )}

        {/* chat section */}
        <OrderChat
          orderDetails={orderDetails}
          message={message}
          userMessage={userMessage}
          setUserMessage={setUserMessage}
          attachments={attachments}
          setAttachments={setAttachments}
          sendMessageLoading={sendMessageLoading}
          handleSendMessage={handleSendMessage}
          handleOpenLink={handleOpenLink}
        />
      </div>
      <DeleteConfirmationModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        title={t("p2p.areYouSure")}
        footer={
          <>
            <button
              onClick={() => setShowDeleteModal(false)}
              className="group primary-button primary-button-xl primary-border w-full"
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">{t("p2p.close")}</span>
            </button>
            <button
              className="group primary-button primary-button-xl primary-error-btn w-full"
              onClick={handleCancelOrder}
              disabled={deleteLoading}
            >
              <span className="primary-button-hover-effect primary-button-hover-effect-error"></span>
              <span className="primary-button-text">
                {deleteLoading ? (
                  <div className="flex items-center gap-2">
                    <Spinner />
                    {t("p2p.canceling")}
                  </div>
                ) : (
                  t("p2p.cancelOrder")
                )}
              </span>
            </button>
          </>
        }
      >
        <p className="text-center">{t("p2p.cancelOrderDetails")}</p>
      </DeleteConfirmationModal>
    </div>
  );
};

export default OrderDetails;
