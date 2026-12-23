"use client";
import AddMethodModal from "@/components/common/AddMethodModal";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { Icon } from "@iconify/react";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import AddPaymentMethod from "./AddPaymentMethod";

const StepTwo = ({
  setStep,
  tradeType,
  selectedAssetData,
  selectedFiatData,
  timeLimit,
  setTimeLimit,
  selectedPaymentMethodsId,
  setSelectedPaymentMethodsId,
  totalAmount,
  setTotalAmount,
  minAmount,
  setMinAmount,
  maxAmount,
  setMaxAmount,
}) => {
  const network = new NetworkService();
  const [showAddModal, setShowAddModal] = useState(false);
  const [paymentMethods, setPaymentMethods] = useState([]);
  const [selectedMethods, setSelectedMethods] = useState([]);
  const [tempMethods, setTempMethods] = useState([]);
  const [showAddPaymentMethodModal, setShowAddPaymentMethodModal] =
    useState(false);
  const t = useT();

  //fetch payment methods
  const fetchPaymentMethods = async () => {
    try {
      const res = await network.get(ApiPath.paymentMethodList, {
        currency_id: selectedFiatData?.id,
      });
      setPaymentMethods(res.data.data.payment_accounts);
    } finally {
    }
  };

  const handleOpenModal = () => {
    setTempMethods(selectedPaymentMethodsId);
    setShowAddModal(true);
  };

  const handleTempToggle = (id) => {
    setTempMethods((prev) =>
      prev.includes(id)
        ? prev.filter((item) => item !== id)
        : prev.length < 5
          ? [...prev, id]
          : prev,
    );
  };

  const handleConfirm = () => {
    const selected = paymentMethods.filter((method) =>
      tempMethods.includes(method.id),
    );

    setSelectedMethods(selected);
    setSelectedPaymentMethodsId(tempMethods);

    setShowAddModal(false);
  };

  //calculated compared currency amount
  const parseValue = (value) => {
    const num = parseFloat(value);
    return isNaN(num) ? 0 : num;
  };

  // Total Amount
  const convertTotalAmount = (amount) => {
    const fiatRate =
      parseFloat(selectedFiatData?.conversion_rate * amount) /
      selectedAssetData?.conversion_rate;
    return parseValue(fiatRate);
  };

  // Min Amount
  const convertMinAmount = (amount) => {
    const assetRate =
      parseFloat(selectedAssetData?.conversion_rate * amount) /
      selectedFiatData?.conversion_rate;
    return parseValue(assetRate);
  };

  // Max Amount
  const convertMaxAmount = (amount) => {
    const assetRate =
      parseFloat(selectedAssetData?.conversion_rate * amount) /
      selectedFiatData?.conversion_rate;
    return parseValue(assetRate);
  };

  // formatter
  const formatCurrency = (value, decimals = 8) => {
    return value.toFixed(decimals);
  };

  const totalConverted = formatCurrency(convertTotalAmount(totalAmount), 2);
  const minConverted = formatCurrency(convertMinAmount(minAmount), 8);
  const maxConverted = formatCurrency(convertMaxAmount(maxAmount), 8);

  // validate step two
  const validateStepTwo = () => {
    if (!totalAmount || parseFloat(totalAmount) <= 0) {
      toast.error("Total amount is required");
      return false;
    }

    if (!minAmount || parseFloat(minAmount) <= 0) {
      toast.error("Minimum amount is required");
      return false;
    }

    if (!maxAmount || parseFloat(maxAmount) <= 0) {
      toast.error("Maximum amount is required");
      return false;
    }

    if (
      minAmount &&
      maxAmount &&
      parseFloat(minAmount) >= parseFloat(maxAmount)
    ) {
      toast.error("Minimum amount must be less than maximum amount");
      return false;
    }

    if (selectedMethods.length === 0) {
      toast.error("Please select at least one payment method");
      return false;
    }

    if (!timeLimit || parseInt(timeLimit) <= 0) {
      toast.error("Payment time limit is required");
      return false;
    }

    return true;
  };

  //effects
  useEffect(() => {
    fetchPaymentMethods();
  }, []);

  useEffect(() => {
    if (!paymentMethods.length) return;

    const selected = paymentMethods.filter((method) =>
      selectedPaymentMethodsId.includes(method.id),
    );

    setSelectedMethods(selected);
  }, [paymentMethods, selectedPaymentMethodsId]);

  return (
    <div>
      <div className="mt-6">
        <div className="buy-content max-w-[621px] border border-user-border rounded-[22px] p-5 sm:p-7.5">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-8.5">
            <div className="col-span-1 sm:col-span-12">
              <label className="user-label">
                {t("p2p.totalAmount")}{" "}
                <span className="text-user-error">*</span>
              </label>
              <div className="relative">
                <input
                  type="number"
                  className="user-input user-input-right2"
                  value={totalAmount}
                  onChange={(e) => setTotalAmount(e.target.value)}
                />
                <div className="absolute -bottom-5 rtl:right-0 ltr:left-0">
                  <p className="text-user-paragraph text-[12px] font-medium">
                    ≈ {totalConverted} {selectedFiatData?.code}
                  </p>
                </div>
                <div className="absolute top-1/2 rtl:left-4 ltr:right-4 transform -translate-y-1/2">
                  <p className="text-user-text text-[14px] font-semibold">
                    {selectedAssetData?.code}
                  </p>
                </div>
              </div>
            </div>
            <div className="col-span-1 sm:col-span-12">
              <label className="user-label">
                {t("p2p.orderLimit")} <span className="text-user-error">*</span>
              </label>
              <div className="flex flex-col sm:flex-row gap-7.5">
                <div className="relative w-full">
                  <input
                    type="number"
                    className="user-input user-input-right2"
                    value={minAmount}
                    onChange={(e) => setMinAmount(e.target.value)}
                  />
                  <div className="absolute -bottom-5 rtl:right-0 ltr:left-0">
                    <p className="text-user-paragraph text-[12px] font-medium">
                      ≈ {minConverted} {selectedAssetData?.code}
                    </p>
                  </div>
                  <div className="absolute top-1/2 rtl:left-4 ltr:right-4 transform -translate-y-1/2">
                    <p className="text-user-text text-[14px] font-semibold">
                      {selectedFiatData?.code}
                    </p>
                  </div>
                </div>
                <div className="relative w-full">
                  <input
                    type="number"
                    className="user-input user-input-right2"
                    value={maxAmount}
                    onChange={(e) => setMaxAmount(e.target.value)}
                  />
                  <div className="absolute -bottom-5 rtl:right-0 ltr:left-0">
                    <p className="text-user-paragraph text-[12px] font-medium">
                      ≈ {maxConverted} {selectedAssetData?.code}
                    </p>
                  </div>
                  <div className="absolute top-1/2 rtl:left-4 ltr:right-4 transform -translate-y-1/2">
                    <p className="text-user-text text-[14px] font-semibold">
                      {selectedFiatData?.code}
                    </p>
                  </div>
                </div>
              </div>
            </div>
            <div className="col-span-1 sm:col-span-12">
              <h5 className="text-user-text text-[14px] font-bold mb-1">
                {t("p2p.paymentMethod")}{" "}
                <span className="text-user-error">*</span>
              </h5>
              {selectedMethods.length > 0 && (
                <p className="text-user-paragraph text-[14px] font-medium">
                  {t("p2p.selectedMethods")}:{" "}
                  <span className="text-user-text font-semibold">
                    {selectedMethods
                      .map((method) => method.payment_method.name)
                      .join(", ")}
                  </span>
                </p>
              )}

              <button
                className="primary-button group primary-button-md mt-3.5"
                onClick={handleOpenModal}
              >
                <span className="primary-button-hover-effect"></span>
                <span className="primary-button-text flex gap-1">
                  <Icon icon="lucide:plus" width="22" height="22" />
                  {t("p2p.add")}
                </span>
              </button>
            </div>
            <div className="col-span-1 sm:col-span-12">
              <label className="user-label">
                {t("p2p.paymentTimeLimit")} (min){" "}
                <span className="text-user-error">*</span>
              </label>
              <input
                type="number"
                className="user-input"
                value={timeLimit}
                onChange={(e) => setTimeLimit(e.target.value)}
              />
            </div>
          </div>
          <div className="flex justify-between gap-3.5 mt-10">
            <button
              onClick={() => setStep(1)}
              className="primary-button primary-border group w-full"
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">{t("p2p.back")}</span>
            </button>
            <button
              onClick={() => {
                if (validateStepTwo()) {
                  setStep(3);
                }
              }}
              className="primary-button group w-full"
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">{t("p2p.next")}</span>
            </button>
          </div>
        </div>
      </div>

      <AddMethodModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        title={t("p2p.methodSelect")}
        footer={
          paymentMethods.length > 0 && (
            <button
              className="group primary-button primary-button-xl w-full"
              onClick={handleConfirm}
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">{t("p2p.confirm")}</span>
            </button>
          )
        }
      >
        <div>
          {paymentMethods.length === 0 ? (
            <div className="text-center py-6">
              <p className="text-user-paragraph mb-4">
                {t("p2p.noPaymentMethodsFound")}
              </p>

              <button
                className="primary-button primary-button-md"
                onClick={() => {
                  setShowAddModal(false);
                  setShowAddPaymentMethodModal(true);
                }}
              >
                {t("p2p.addPaymentMethod")}
              </button>
            </div>
          ) : (
            paymentMethods.map((method) => (
              <label
                key={method.id}
                className="group flex items-center gap-3 px-4 py-2 cursor-pointer hover:bg-[rgba(116,69,255,0.04)] transition-colors"
              >
                <input
                  type="checkbox"
                  className="checkbox-colored w-4 h-4 cursor-pointer"
                  checked={tempMethods.includes(method.id)}
                  onChange={() => handleTempToggle(method.id)}
                />

                <div className="flex flex-col">
                  <span className="text-[14px] font-semibold">
                    {method.payment_method.name}
                  </span>

                  <span className="text-[12px] text-user-paragraph">
                    {method.payment_method.currency.code}
                  </span>
                </div>
              </label>
            ))
          )}
        </div>
      </AddMethodModal>
      <AddPaymentMethod
        isOpen={showAddPaymentMethodModal}
        onClose={() => setShowAddPaymentMethodModal(false)}
        refreshList={async () => {
          await fetchPaymentMethods();
          setShowAddPaymentMethodModal(false);
        }}
      />
    </div>
  );
};

export default StepTwo;
