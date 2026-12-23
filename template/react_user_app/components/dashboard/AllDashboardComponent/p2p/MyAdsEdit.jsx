"use client";

import AddMyAddModal from "@/components/common/AddMyAddModal";
import { Spinner } from "@/components/ui/spinner";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";

const MyAdsEdit = ({ isOpen, onClose, adData, onSuccess }) => {
  const network = new NetworkService();
  const [paymentMethods, setPaymentMethods] = useState([]);
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    amount: "",
    totalAmount: "",
    minAmount: "",
    maxAmount: "",
    paymentDuration: "",
    terms: "",
    autoResponse: "",
    paymentMethods: [],
  });
  const t = useT();

  //fetch payment methods
  const fetchPaymentMethods = async () => {
    try {
      const res = await network.get(ApiPath.paymentMethodList, {
        currency_id: adData?.fiat_currency?.id,
      });
      setPaymentMethods(res.data.data.payment_accounts);
    } finally {
    }
  };
  useEffect(() => {
    if (adData?.fiat_currency?.id) {
      fetchPaymentMethods();
    }
  }, [adData]);

  // Helper: extract numeric value
  const extractNumber = (value) => {
    if (!value) return "";
    // Remove commas and get the numeric part before the currency
    return value.split(" ")[0].replace(/,/g, "");
  };

  // Helper: extract order limits
  const extractLimits = (value) => {
    if (!value) return { min: "", max: "" };
    const parts = value.split(" - ");
    return {
      min: extractNumber(parts[0]),
      max: extractNumber(parts[1]),
    };
  };

  // Initialize data
  useEffect(() => {
    if (!adData || paymentMethods.length === 0) return;
    const limits = extractLimits(adData.order_limit);
    const selectedPaymentMethodIds = adData.payment_methods
      .map((pm) => pm?.payment_method?.id)
      .filter(Boolean);
    const selectedAccountIds = paymentMethods
      .filter((account) =>
        selectedPaymentMethodIds.includes(account?.payment_method?.id),
      )
      .map((account) => account.id);

    setFormData({
      amount: extractNumber(adData.price),
      totalAmount: extractNumber(adData.total_amount),
      minAmount: limits.min,
      maxAmount: limits.max,
      paymentDuration: adData.payment_duration || "",
      status: adData.status || "",
      terms: adData.description || "",
      autoResponse: adData.auto_response_message || "",
      paymentMethods: selectedAccountIds,
    });
  }, [adData, paymentMethods]);

  // Handle input change
  const handleChange = (field, value) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  // Handle checkbox change
  const handlePaymentMethodChange = (id) => {
    setFormData((prev) => {
      const exists = prev.paymentMethods.includes(id);

      return {
        ...prev,
        paymentMethods: exists
          ? prev.paymentMethods.filter((item) => item !== id)
          : [...prev.paymentMethods, id],
      };
    });
  };

  // asset and fiat currency
  const assetCurrency = adData?.asset_fiat_pair?.split(" / ")[0] || "";
  const fiatCurrency = adData?.asset_fiat_pair?.split(" / ")[1] || "";

  // Submit update
  const handleUpdate = async () => {
    if (!formData.amount) {
      toast.error(`Amount is required`);
      return;
    }

    if (!formData.totalAmount) {
      toast.error(`Total Amount is required`);
      return;
    }

    if (!formData.minAmount) {
      toast.error(`Min Amount is required`);
      return;
    }

    if (!formData.maxAmount) {
      toast.error(`Max Amount is required`);
      return;
    }

    if (!formData.paymentDuration) {
      toast.error("Payment duration is required");
      return;
    }

    if (!formData.paymentMethods || formData.paymentMethods.length === 0) {
      toast.error("At least one payment method is required");
      return;
    }

    if (!formData.terms) {
      toast.error("Terms is required");
      return;
    }

    const payload = {
      price: formData.amount,
      total_amount: formData.totalAmount,
      min_amount: formData.minAmount,
      max_amount: formData.maxAmount,
      payment_duration: formData.paymentDuration,
      payment_method_ids: formData.paymentMethods,
      description: formData.terms,
      auto_response_message: formData.autoResponse,
      _method: "put",
    };

    setLoading(true);
    try {
      const res = await network.post(ApiPath.p2pAdsID(adData.id), payload);
      if (res.status === "completed") {
        toast.success("Ad updated successfully!");
        onClose();
        if (onSuccess) {
          onSuccess();
        }
      }
    } finally {
      setLoading(false);
    }
  };

  if (!adData) return null;

  return (
    <AddMyAddModal
      isOpen={isOpen}
      onClose={onClose}
      title={t("p2p.editMyAd")}
      footer={
        <button
          onClick={handleUpdate}
          className="group primary-button primary-button-xl w-full"
          disabled={loading}
        >
          <span className="primary-button-hover-effect"></span>
          <span className="primary-button-text">
            {loading ? (
              <div className="flex items-center gap-2">
                <Spinner />
                {t("buttonText.updating")}
              </div>
            ) : (
              t("buttonText.update")
            )}
          </span>
        </button>
      }
    >
      <div className="grid grid-cols-3 sm:grid-cols-12 gap-5">
        {/* Amount */}
        <div className="col-span-3 sm:col-span-6">
          <label className="user-label"> Amount ({fiatCurrency})</label>
          <input
            type="number"
            className="user-input"
            value={formData.amount}
            onChange={(e) => handleChange("amount", e.target.value)}
          />
        </div>
        <div className="col-span-3 sm:col-span-6">
          <label className="user-label"> Total Amount ({assetCurrency})</label>
          <input
            type="number"
            className="user-input"
            value={formData.totalAmount}
            onChange={(e) => handleChange("totalAmount", e.target.value)}
          />
        </div>

        {/* Min Amount */}
        <div className="col-span-3 sm:col-span-6">
          <label className="user-label">Min Amount ({fiatCurrency})</label>
          <input
            type="number"
            className="user-input"
            value={formData.minAmount}
            onChange={(e) => handleChange("minAmount", e.target.value)}
          />
        </div>

        {/* Max Amount */}
        <div className="col-span-3 sm:col-span-6">
          <label className="user-label">Max Amount ({fiatCurrency})</label>
          <input
            type="number"
            className="user-input"
            value={formData.maxAmount}
            onChange={(e) => handleChange("maxAmount", e.target.value)}
          />
        </div>

        {/* Payment duration */}
        <div className="col-span-3 sm:col-span-12">
          <label className="user-label">Payment duration</label>
          <input
            type="number"
            className="user-input"
            value={formData.paymentDuration}
            onChange={(e) => handleChange("paymentDuration", e.target.value)}
          />
        </div>

        {/* Payment Methods */}
        <div className="col-span-3 sm:col-span-12">
          <label className="user-label">Payment Method</label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {paymentMethods.map((account) => (
              <label
                key={account.id}
                className="flex items-center gap-3 cursor-pointer"
              >
                <input
                  type="checkbox"
                  className="checkbox-colored w-4 h-4"
                  checked={formData.paymentMethods.includes(account.id)}
                  onChange={() => handlePaymentMethodChange(account.id)}
                />

                <div>
                  <div className="text-sm font-semibold">
                    {account.payment_method.name}
                  </div>
                </div>
              </label>
            ))}
          </div>
        </div>

        {/* Terms */}
        <div className="col-span-3 sm:col-span-12">
          <label className="user-label">Terms</label>

          <textarea
            className="user-textarea"
            rows={4}
            value={formData.terms}
            onChange={(e) => handleChange("terms", e.target.value)}
          />
        </div>

        {/* Auto response */}
        <div className="col-span-3 sm:col-span-12">
          <label className="user-label">Auto Response Message</label>

          <textarea
            className="user-textarea"
            rows={4}
            value={formData.autoResponse}
            onChange={(e) => handleChange("autoResponse", e.target.value)}
          />
        </div>
      </div>
    </AddMyAddModal>
  );
};

export default MyAdsEdit;
