"use client";

import successImage from "@/assets/dashboard/status/success-image.svg";
import line from "@/assets/dashboard/user/user-line.png";
import HomeButton from "@/components/common/HomeButton";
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
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import {
  calculateCharge,
  calculateMinMaxAmount,
  dynamicDecimals,
  getSettingValue,
} from "@/utils/utils";
import { Icon } from "@iconify/react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";

const AddMoney = () => {
  const network = new NetworkService();
  const { settings } = useSettings();
  const siteCurrency = getSettingValue(settings, "site_currency");
  const siteCurrencyDecimals = getSettingValue(
    settings,
    "site_currency_decimals"
  );
  const currencySymbol = getSettingValue(settings, "currency_symbol");

  // Wallet & Gateway state
  const [wallets, setWallets] = useState([]);
  const [walletsLoading, setWalletsLoading] = useState(false);
  const [selectedWalletCode, setSelectedWalletCode] = useState("");
  const [gateway, setGateway] = useState([]);
  const [gatewaysLoading, setGatewaysLoading] = useState(false);
  const [selectedGateway, setSelectedGateway] = useState("");
  const [gatewayMethod, setGatewayMethod] = useState({});

  // Charge info
  const [mainCharge, setMainCharge] = useState("");
  const [displayChargeType, setDisplayChargeType] = useState("");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");

  // Amount input
  const [amount, setAmount] = useState("");

  // charge calculation states
  const [calculatedCharge, setCalculatedCharge] = useState(0);
  const [totalAmount, setTotalAmount] = useState(0);

  // Manual fields state
  const [manualFields, setManualFields] = useState({});
  const [manualFiles, setManualFiles] = useState({});
  const fileInputRefs = useRef({});

  // submit payment data
  const [submitPaymentData, setSubmitPaymentData] = useState([]);
  const [loading, setLoading] = useState(false);

  //search query
  const searchParams = useSearchParams();
  const walletFromQuery = searchParams.get("wallet");

  // Step state
  const [step, setStep] = useState(1);
  const t = useT();

  // Selected data
  const selectedWalletData = wallets.find(
    (item) => item.code === String(selectedWalletCode)
  );
  const selectedGatewayData = gateway.find(
    (item) => item.id === Number(selectedGateway)
  );

  // Fetch wallets
  const walletsData = async () => {
    try {
      setWalletsLoading(true);
      const res = await network.get(ApiPath.wallets);
      if (res.status === "completed") {
        setWallets(res.data.data.wallets);
      }
    } finally {
      setWalletsLoading(false);
    }
  };

  // Fetch gateways
  const gatewayData = async () => {
    try {
      setGatewaysLoading(true);
      const res = await network.get(ApiPath.getMethods, {
        currency: selectedWalletCode,
      });
      if (res.status === "completed") {
        setGateway(res.data.data);
      }
    } finally {
      setGatewaysLoading(false);
    }
  };

  // Update charges
  const updateCharge = () => {
    if (selectedGateway) {
      const chargeResult = calculateCharge(gatewayMethod, siteCurrency);
      setMainCharge(chargeResult.mainCharge);
      setDisplayChargeType(chargeResult.displayChargeType);
      const minMaxResult = calculateMinMaxAmount(gatewayMethod, siteCurrency);
      setMinAmount(minMaxResult.minAmount);
      setMaxAmount(minMaxResult.maxAmount);
      // Reset manual fields
      if (gatewayMethod?.type === "manual") {
        const initialValues = {};
        gatewayMethod.field_options?.forEach((field) => {
          initialValues[field.name] = "";
        });
        setManualFields(initialValues);
        setManualFiles({});
      }
    }
  };

  // charge amount calculate
  const reviewCalculate = () => {
    const baseAmount = parseFloat(amount);
    let chargeValue = 0;
    if (gatewayMethod?.charge_type?.toLowerCase() === "percentage") {
      chargeValue = (baseAmount * parseFloat(gatewayMethod.charge)) / 100;
    } else if (gatewayMethod?.charge_type?.toLowerCase() === "fixed") {
      chargeValue = parseFloat(gatewayMethod.charge);
    }
    const total = baseAmount + chargeValue;
    setCalculatedCharge(chargeValue);
    setTotalAmount(total);
  };

  // Manual field handlers
  const handleManualFieldChange = (fieldName, value) => {
    setManualFields((prev) => ({ ...prev, [fieldName]: value }));
  };

  // handle file change
  const handleManualFileChange = (fieldName, file) => {
    setManualFiles((prev) => ({ ...prev, [fieldName]: file }));
  };
  const handleFileClick = (fieldName) => {
    fileInputRefs.current[fieldName]?.click();
  };
  const handleFileRemove = (fieldName) => {
    setManualFiles((prev) => ({ ...prev, [fieldName]: null }));
    setManualFields((prev) => ({ ...prev, [fieldName]: "" }));
    if (fileInputRefs.current[fieldName]) {
      fileInputRefs.current[fieldName].value = "";
    }
  };

  // handle manual payment
  const handleManualPayment = async () => {
    try {
      setLoading(true);
      if (gatewayMethod?.field_options) {
        for (let field of gatewayMethod.field_options) {
          if (field.validation === "required") {
            const value = manualFields[field.name];
            const file = manualFiles[field.name];
            if (!value && !file) {
              toast.error(`Please fill or upload ${field.name}`);
              return;
            }
          }
        }
      }
      const formData = new FormData();
      formData.append("payment_gateway", selectedGateway);
      formData.append(
        "user_wallet",
        selectedWalletData?.is_default ? "default" : selectedWalletData?.id
      );
      formData.append("amount", amount);
      Object.entries(manualFields).forEach(([key, value]) => {
        if (manualFiles[key]) {
          formData.append(`manual_data[${key}]`, manualFiles[key]);
        } else {
          formData.append(`manual_data[${key}]`, value);
        }
      });
      const res = await network.postFormData(ApiPath.getMethods, formData);
      if (res.status === "completed") {
        toast.success("Deposit request sent successfully!");
        setSubmitPaymentData(res.data.data);
        setStep(3);
      }
    } finally {
      setLoading(false);
    }
  };

  // handle auto payment
  const handleAutoPayment = async () => {
    try {
      setLoading(true);
      const requestBody = {
        payment_gateway: selectedGateway,
        user_wallet: selectedWalletData?.is_default
          ? "default"
          : selectedWalletData?.id,
        amount: amount,
        callback_url: window.location.origin + "/dashboard/add-money-status",
      };
      const res = await network.post(ApiPath.getMethods, requestBody);
      if (res.status === "completed") {
        if (res.data?.data?.redirect_url) {
          window.location.href = res.data.data.redirect_url;
        } else {
          setStep(3);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  // Validation function
  const validateStep1 = () => {
    if (!selectedWalletCode) {
      toast.error("Please select a wallet");
      return false;
    }
    if (!selectedGateway) {
      toast.error("Please select a payment gateway");
      return false;
    }
    if (!amount || parseFloat(amount) <= 0) {
      toast.error("Please enter a valid amount");
      return false;
    }
    if (minAmount && maxAmount) {
      const numAmount = parseFloat(amount);
      const numMin = parseFloat(minAmount);
      const numMax = parseFloat(maxAmount);
      if (numAmount < numMin) {
        toast.error(
          `Amount must be at least ${minAmount} ${gatewayMethod.currency}`
        );
        return false;
      }
      if (numAmount > numMax) {
        toast.error(
          `Amount cannot exceed ${maxAmount} ${gatewayMethod.currency}`
        );
        return false;
      }
    }
    if (gatewayMethod?.type === "manual" && gatewayMethod?.field_options) {
      for (let field of gatewayMethod.field_options) {
        if (field.validation === "required") {
          const value = manualFields[field.name];
          const file = manualFiles[field.name];

          if (!value && !file) {
            toast.error(`${field.name} is required`);
            return false;
          }
        }
      }
    }
    return true;
  };

  // Step navigation
  const nextStep = () => {
    if (step === 1) {
      if (!validateStep1()) {
        return;
      }
    }
    setStep((prev) => Math.min(prev + 1, 2));
  };
  const prevStep = () => setStep((prev) => Math.max(prev - 1, 1));
  const resetSteps = () => {
    setStep(1);
    setSelectedWalletCode("");
    setGateway([]);
    setSelectedGateway("");
    setGatewayMethod({});
    setMainCharge("");
    setDisplayChargeType("");
    setMinAmount("");
    setMaxAmount("");
    setAmount("");
    setCalculatedCharge(0);
    setTotalAmount(0);
    setManualFields({});
    setManualFiles({});
    setSubmitPaymentData([]);
  };

  // Effects
  useEffect(() => {
    walletsData();
  }, []);

  useEffect(() => {
    if (selectedWalletCode) {
      gatewayData();
      setSelectedGateway("");
      setGatewayMethod({});
      setMainCharge("");
      setDisplayChargeType("");
      setMinAmount("");
      setMaxAmount("");
    } else {
      setGateway([]);
      setMainCharge("");
      setDisplayChargeType("");
      setMinAmount("");
      setMaxAmount("");
    }
  }, [selectedWalletCode]);

  useEffect(() => {
    updateCharge();
  }, [selectedGateway, gatewayMethod]);

  useEffect(() => {
    if (amount && gatewayMethod?.charge) {
      reviewCalculate();
    } else {
      setCalculatedCharge(0);
      setTotalAmount(0);
    }
  }, [amount, gatewayMethod]);

  useEffect(() => {
    if (!walletsLoading && walletFromQuery && wallets.length > 0) {
      setSelectedWalletCode(walletFromQuery);
    }
  }, [walletsLoading, walletFromQuery, wallets]);

  return (
    <div>
      <div className="flex justify-between items-center mb-[35px]">
        <h4 className="text-[24px] font-semibold text-agent-text">
          {t("sidebarNav.addMoney")}
        </h4>
      </div>
      <div className="bg-white rounded-[8px] p-[20px] sm:p-[30px]">
        <div>
          {/* Step Indicators */}
          <div className="max-w-[514px] mx-auto">
            <div className="relative flex items-center justify-between px-0 sm:px-[20px]">
              <div
                className="absolute rtl:right-0 ltr:left-0 rtl:left-0 ltr:right-0 top-2 border-t border-[rgba(12,3,16,0.60)] border-dashed mt-[8px]"
                style={{ left: "15%", right: "15%" }}
              ></div>
              <div
                className="absolute top-2 border-t border-agent-primary border-dashed mt-[8px]"
                style={{
                  left: "15%",
                  width: step === 1 ? "0%" : step === 2 ? "35%" : "70%",
                }}
              ></div>
              {[
                { num: 1, label: t("title.amount") },
                { num: 2, label: t("title.review") },
                { num: 3, label: t("title.success") },
              ].map((singleStep) => (
                <div
                  key={singleStep.num}
                  className="flex flex-col sm:flex-row items-center gap-1 sm:gap-[10px] relative z-10 bg-white px-0 sm:px-[10px]"
                >
                  <div
                    className={`w-[30px] h-[30px] flex justify-center items-center rounded-full transition-all duration-300 relative
                  ${
                    step >= singleStep.num
                      ? "bg-agent-primary"
                      : "bg-[rgba(45,45,45,0.16)]"
                  }`}
                  >
                    <div className="w-[29px] h-[29px] rounded-full bg-white absolute top-1/2 left-1/2 translate-x-[-50%] translate-y-[-50%] flex justify-center items-center">
                      <p className="text-[14px] font-bold text-agent-text">
                        {singleStep.num}
                      </p>
                    </div>
                  </div>
                  <div
                    className={`text-sm font-semibold ${
                      step >= singleStep.num
                        ? "text-agent-text"
                        : "text-agent-paragraph"
                    }`}
                  >
                    {singleStep.label}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Step Content */}
          <div className="max-w-[514px] mx-auto mt-[50px]">
            {step === 1 && (
              <div className="step-1-content">
                <div className="grid grid-cols-12 gap-5">
                  <div className="col-span-12">
                    <div className="relative">
                      <Select
                        value={selectedWalletCode}
                        onValueChange={(value) => setSelectedWalletCode(value)}
                        disabled={walletsLoading}
                      >
                        <div className="absolute rtl:right-[16px] ltr:left-[16px] top-[50%] -translate-y-1/2">
                          {selectedWalletData ? (
                            selectedWalletData.is_default ? (
                              <div className="symbol h-[20px] w-[20px] border border-[#9E9A9F] rounded-full flex items-center justify-center bg-user-primary">
                                <p className="text-[#9E9A9F] text-[12px] font-bold">
                                  {currencySymbol}
                                </p>
                              </div>
                            ) : (
                              <Image
                                src={selectedWalletData.icon}
                                alt="wallet"
                                width={24}
                                height={24}
                                unoptimized
                                className="w-[18px] h-[18px] rounded-full"
                              />
                            )
                          ) : (
                            <Icon
                              icon="hugeicons:wallet-01"
                              width="24"
                              height="24"
                              className="w-[18px] h-[18px] text-[#9E9A9F]"
                            />
                          )}
                        </div>

                        <div className="absolute rtl:right-[42px] ltr:left-[42px] top-[50%] -translate-y-1/2">
                          <span className="block w-[2px] h-[14px] bg-[rgba(12,3,16,0.20)]"></span>
                        </div>

                        <SelectTrigger className="w-full !h-[52px] border border-[rgba(12,3,16,0.2)] rounded-[30px] text-agent-text ps-[52px]">
                          <SelectValue
                            placeholder={
                              walletsLoading
                                ? t("placeholder.loadingWallets")
                                : t("placeholder.selectWallet")
                            }
                            aria-label={
                              selectedWalletData
                                ? `${selectedWalletData.name} (${selectedWalletData.formatted_balance} ${selectedWalletData.code})`
                                : ""
                            }
                          >
                            {selectedWalletData && (
                              <span>
                                {selectedWalletData.name} (
                                {selectedWalletData.formatted_balance}{" "}
                                {selectedWalletData.code})
                              </span>
                            )}
                          </SelectValue>
                        </SelectTrigger>

                        <SelectContent className="rounded-[16px]">
                          <SelectGroup>
                            <SelectLabel>
                              {t("placeholder.availableWallets")}
                            </SelectLabel>
                            {wallets.map((wallet) => (
                              <SelectItem
                                key={wallet.id}
                                value={String(wallet.code)}
                                textValue={`${wallet.name} (${wallet.formatted_balance} ${wallet.code})`}
                              >
                                <div className="flex items-center gap-2 w-full select-image-icon">
                                  <div className="image-or-icon">
                                    {wallet.is_default ? (
                                      <div className="symbol h-[20px] w-[20px] border border-[#9E9A9F] rounded-full flex items-center justify-center bg-user-primary">
                                        <p className="text-[#9E9A9F] text-[12px] font-bold">
                                          {currencySymbol}
                                        </p>
                                      </div>
                                    ) : (
                                      <Image
                                        src={wallet.icon}
                                        alt="wallet"
                                        width={24}
                                        height={24}
                                        unoptimized
                                        className="w-[18px] h-[18px] rounded-full"
                                      />
                                    )}
                                  </div>
                                  <div>
                                    {wallet.name} ({wallet.formatted_balance}{" "}
                                    {wallet.code})
                                  </div>
                                </div>
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="col-span-12">
                    <div className="relative">
                      <Select
                        value={selectedGateway}
                        onValueChange={(value) => {
                          setSelectedGateway(value);
                          const selected = gateway.find(
                            (g) => g.id === parseInt(value)
                          );
                          setGatewayMethod(selected || {});
                        }}
                        disabled={gatewaysLoading || gateway.length === 0}
                      >
                        <div className="absolute rtl:right-[16px] ltr:left-[16px] top-[50%] -translate-y-1/2">
                          <Icon
                            icon="hugeicons:align-box-middle-center"
                            width="24"
                            height="24"
                            className="w-[18px] h-[18px] text-[#9E9A9F]"
                          />
                        </div>

                        <div className="absolute rtl:right-[42px] ltr:left-[42px] top-[50%] -translate-y-1/2">
                          <span className="block w-[2px] h-[14px] bg-[rgba(12,3,16,0.20)]"></span>
                        </div>

                        <SelectTrigger className="w-full !h-[52px] border border-[rgba(12,3,16,0.2)] rounded-[30px] text-agent-text ps-[52px]">
                          <SelectValue
                            placeholder={
                              gatewaysLoading
                                ? t("placeholder.loadingGateways")
                                : t("placeholder.selectGateway")
                            }
                          />
                        </SelectTrigger>
                        <SelectContent className="rounded-[16px]">
                          <SelectGroup>
                            <SelectLabel>
                              {t("placeholder.availableGateway")}
                            </SelectLabel>
                            {gateway.map((g) => (
                              <SelectItem key={g.id} value={g.id.toString()}>
                                {g.formatted_name}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      {mainCharge && (
                        <p className="text-agent-error text-[13px] font-semibold mt-1">
                          {t("title.charge")}: {mainCharge} {displayChargeType}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="col-span-12">
                    <div className="relative">
                      <input
                        type="number"
                        className="user-input user-input-left"
                        placeholder={t("title.amount")}
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                      />
                      <div className="icon absolute top-[50%] -translate-y-1/2 rtl:right-4 ltr:left-4">
                        <Icon
                          icon="hugeicons:money-04"
                          width="24"
                          height="24"
                          className="w-[18px] h-[18px] text-[#9E9A9F]"
                        />
                      </div>
                      <div className="absolute top-[50%] -translate-y-1/2 rtl:right-[42px] ltr:left-[42px]">
                        <span className="block w-[2px] h-[14px] bg-[rgba(12,3,16,0.20)]"></span>
                      </div>
                    </div>
                    <div>
                      {minAmount && maxAmount && (
                        <p className="text-agent-error font-semibold text-[13px] mt-1">
                          {t("label.minimum")}: {minAmount}{" "}
                          {gatewayMethod.currency} | {t("label.maximum")}:{" "}
                          {maxAmount} {gatewayMethod.currency}
                        </p>
                      )}
                    </div>
                  </div>
                  {selectedGateway && gatewayMethod.type === "manual" && (
                    <div className="col-span-12 space-y-[20px]">
                      {gatewayMethod.field_options?.map((field) => (
                        <div className="relative" key={field.name}>
                          {field.type === "textarea" && (
                            <textarea
                              className="user-textarea"
                              placeholder={`${field.name} ${
                                field.validation === "required" && "*"
                              }`}
                              value={manualFields[field.name] || ""}
                              onChange={(e) =>
                                handleManualFieldChange(
                                  field.name,
                                  e.target.value
                                )
                              }
                            />
                          )}
                          {field.type === "file" && (
                            <div
                              onClick={() => handleFileClick(field.name)}
                              className="h-[140px] relative border border-dashed border-[rgba(12,3,16,0.16)] rounded-[20px] cursor-pointer flex items-center justify-center"
                            >
                              <input
                                ref={(el) =>
                                  (fileInputRefs.current[field.name] = el)
                                }
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) =>
                                  handleManualFileChange(
                                    field.name,
                                    e.target.files[0]
                                  )
                                }
                              />
                              {manualFiles[field.name] ? (
                                <div className="relative h-full w-full p-2">
                                  <img
                                    src={URL.createObjectURL(
                                      manualFiles[field.name]
                                    )}
                                    alt="preview"
                                    className="w-full h-full object-contain"
                                  />
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleFileRemove(field.name);
                                    }}
                                    className="absolute top-2 rtl:left-2 ltr:right-2 bg-red-500 text-white rounded-full w-6 h-6 flex items-center justify-center"
                                  >
                                    <Icon
                                      icon="lucide:x"
                                      width="16"
                                      height="16"
                                    />
                                  </button>
                                </div>
                              ) : (
                                <div className="flex flex-col items-center justify-center">
                                  <Icon
                                    icon="lucide:upload"
                                    width="24"
                                    height="24"
                                    className="text-agent-paragraph"
                                  />
                                  <p className="text-sm text-center font-semibold text-agent-paragraph mt-[7px]">
                                    {field.name}{" "}
                                    {field.validation === "required" && (
                                      <span>*</span>
                                    )}
                                  </p>
                                </div>
                              )}
                            </div>
                          )}

                          {field.type !== "file" &&
                            field.type !== "textarea" && (
                              <input
                                type={field.type}
                                placeholder={`${field.name} ${
                                  field.validation === "required" && "*"
                                }`}
                                className="user-input"
                                value={manualFields[field.name] || ""}
                                onChange={(e) =>
                                  handleManualFieldChange(
                                    field.name,
                                    e.target.value
                                  )
                                }
                              />
                            )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="mt-[40px]">
                  <button
                    onClick={nextStep}
                    className="group primary-button w-full"
                  >
                    <span className="primary-button-hover-effect"></span>
                    <span className="primary-button-text">
                      {t("buttonText.next")}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="step-2-content">
                <div className="details">
                  <h5 className="text-[18px] font-bold text-agent-text mb-[16px]">
                    {t("title.detailsAddMoney")}
                  </h5>
                  <div className="border border-[rgba(12,3,16,0.16)] rounded-[8px] p-[16px]">
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.amount")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-primary">
                        {parseFloat(amount).toFixed(
                          dynamicDecimals({
                            currencyCode: gatewayMethod?.currency,
                            siteCurrencyCode: siteCurrency,
                            siteCurrencyDecimals: siteCurrencyDecimals,
                            isCrypto: gatewayMethod?.currency_type,
                          })
                        )}{" "}
                        {gatewayMethod?.currency}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.walletName")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-text">
                        {selectedWalletData?.name}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.paymentMethod")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-text">
                        {selectedGatewayData?.name}
                      </p>
                    </div>
                    {gatewayMethod.type === "manual" &&
                      gatewayMethod.field_options?.map((field) => {
                        const value = manualFields[field.name];
                        const file = manualFiles[field.name];

                        return (
                          <div
                            className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]"
                            key={field.name}
                          >
                            <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                              {field.name}
                            </h6>
                            <p className="text-[14px] sm:text-[16px] font-semibold text-agent-text">
                              {file ? file.name : value || "-"}
                            </p>
                          </div>
                        );
                      })}
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.charge")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-error">
                        {calculatedCharge.toFixed(
                          dynamicDecimals({
                            currencyCode: selectedGatewayData?.currency,
                            siteCurrencyCode: siteCurrency,
                            siteCurrencyDecimals: siteCurrencyDecimals,
                            isCrypto: selectedGatewayData?.currency_type,
                          })
                        )}{" "}
                        {gatewayMethod.currency}
                      </p>
                    </div>
                    <div className="line mb-[20px]">
                      <Image
                        src={line}
                        alt="line"
                        width={100}
                        height={100}
                        className="w-full h-[2px]"
                      />
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.totalAmount")}
                      </h6>
                      <p className="text-[16px] sm:text-[18px] font-semibold text-agent-text">
                        {totalAmount.toFixed(
                          dynamicDecimals({
                            currencyCode: selectedGatewayData?.currency,
                            siteCurrencyCode: siteCurrency,
                            siteCurrencyDecimals: siteCurrencyDecimals,
                            isCrypto: selectedGatewayData?.currency_type,
                          })
                        )}{" "}
                        {gatewayMethod.currency}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="flex justify-between gap-3 mt-[40px]">
                  <button
                    onClick={prevStep}
                    className="group primary-button primary-button-2 w-full"
                  >
                    <span className="primary-button-hover-effect"></span>
                    <span className="primary-button-text">
                      {t("buttonText.backButton")}
                    </span>
                  </button>
                  <button
                    onClick={
                      selectedGatewayData?.type === "auto"
                        ? handleAutoPayment
                        : selectedGatewayData?.type === "manual"
                        ? handleManualPayment
                        : undefined
                    }
                    className="group primary-button w-full"
                    disabled={loading}
                  >
                    <span className="primary-button-hover-effect"></span>
                    <span className="primary-button-text">
                      {loading ? (
                        <div className="flex items-center gap-2">
                          <Spinner />
                          {t("buttonText.paying")}
                        </div>
                      ) : (
                        t("buttonText.payNow")
                      )}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="step-3-content text-center">
                <div className="border border-[rgba(12,3,16,0.16)] rounded-[8px] p-[16px]">
                  <div className="top flex flex-col items-center mb-[40px]">
                    <div className="w-[100px] h-auto mb-[20px]">
                      <Image
                        src={successImage}
                        alt="success image"
                        width={100}
                        height={100}
                        className="w-full h-auto"
                      />
                    </div>
                    <h3 className="text-[20px] font-bold text-agent-text mb-[10px] text-center">
                      {t("title.addMoneyRequestSent")}
                    </h3>
                    <p className="text-[16px] font-medium text-agent-paragraph text-center">
                      {t("title.waitForApprove")}
                    </p>
                  </div>
                  <div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.transactionId")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-text">
                        {submitPaymentData?.transaction?.tnx}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.walletName")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-text">
                        {selectedWalletData?.name}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.amount")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-primary">
                        {parseFloat(amount).toFixed(
                          dynamicDecimals({
                            currencyCode: gatewayMethod?.currency,
                            siteCurrencyCode: siteCurrency,
                            siteCurrencyDecimals: siteCurrencyDecimals,
                            isCrypto: gatewayMethod?.currency_type,
                          })
                        )}{" "}
                        {gatewayMethod?.currency}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.charge")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-error">
                        {calculatedCharge.toFixed(
                          dynamicDecimals({
                            currencyCode: selectedGatewayData?.currency,
                            siteCurrencyCode: siteCurrency,
                            siteCurrencyDecimals: siteCurrencyDecimals,
                            isCrypto: selectedGatewayData?.currency_type,
                          })
                        )}{" "}
                        {gatewayMethod.currency}
                      </p>
                    </div>
                    <div className="line mb-[20px]">
                      <Image
                        src={line}
                        alt="line"
                        width={100}
                        height={100}
                        className="w-full h-[2px]"
                      />
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.totalAmount")}
                      </h6>
                      <p className="text-[15px] sm:text-[18px] font-semibold text-agent-text">
                        {totalAmount.toFixed(
                          dynamicDecimals({
                            currencyCode: selectedGatewayData?.currency,
                            siteCurrencyCode: siteCurrency,
                            siteCurrencyDecimals: siteCurrencyDecimals,
                            isCrypto: selectedGatewayData?.currency_type,
                          })
                        )}{" "}
                        {gatewayMethod.currency}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="mt-[40px]">
                  <button
                    onClick={resetSteps}
                    className="group primary-button w-full"
                  >
                    <span className="primary-button-hover-effect"></span>
                    <span className="primary-button-text">
                      {t("buttonText.addMoneyAgain")}
                    </span>
                  </button>
                  <div className="mt-4">
                    <HomeButton isFullWidth={true} />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AddMoney;
