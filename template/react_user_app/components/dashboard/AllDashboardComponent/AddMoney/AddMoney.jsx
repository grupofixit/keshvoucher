"use client";
import successBg from "@/assets/dashboard/bg/success-top-bg.png";
import successIcon from "@/assets/dashboard/icon/check-icon.svg";
import defaultWalletIcon from "@/assets/dashboard/icon/wallet-default.jpg";
import HomeButton from "@/components/common/HomeButton";
import VerifyPasscodeModal from "@/components/common/VerifyPasscodeModal";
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
import { useUser } from "@/context/UserContext";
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
    "site_currency_decimals",
  );
  const siteDepositPasscodeStatus = getSettingValue(
    settings,
    "deposit_passcode_status",
  );
  const currencySymbol = getSettingValue(settings, "currency_symbol");
  const [loading, setLoading] = useState(false);
  const [depositModal, setDepositModal] = useState(false);
  const [passcode, setPasscode] = useState("");
  const [passcodeVerifyLoading, setPasscodeVerifyLoading] = useState(false);
  const { user } = useUser();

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

  //search query
  const searchParams = useSearchParams();
  const walletFromQuery = searchParams.get("wallet");

  // Step state
  const [step, setStep] = useState(1);
  const t = useT();

  // Selected data
  const selectedWalletData = wallets.find(
    (item) => item.code === String(selectedWalletCode),
  );
  const selectedGatewayData = gateway.find(
    (item) => item.id === Number(selectedGateway),
  );

  console.log("selectedGatewayData", selectedGatewayData);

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
        selectedWalletData?.is_default ? "default" : selectedWalletData?.id,
      );
      formData.append("amount", amount);
      Object.entries(manualFields).forEach(([key, value]) => {
        if (manualFiles[key]) {
          formData.append(`manual_data[${key}]`, manualFiles[key]);
        } else {
          formData.append(`manual_data[${key}]`, value);
        }
      });
      setLoading(true);
      const res = await network.postFormData(ApiPath.getMethods, formData);
      if (res.status === "completed") {
        toast.success("Deposit request sent successfully!");
        setSubmitPaymentData(res.data.data);
        setStep(2);
      }
    } finally {
      setLoading(false);
    }
  };

  // handle auto payment
  const handleAutoPayment = async () => {
    try {
      const requestBody = {
        payment_gateway: selectedGateway,
        user_wallet: selectedWalletData?.is_default
          ? "default"
          : selectedWalletData?.id,
        amount: amount,
        callback_url: window.location.origin + "/dashboard/deposit-status",
      };
      setLoading(true);
      const res = await network.post(ApiPath.getMethods, requestBody);
      if (res.status === "completed") {
        if (res.data?.data?.redirect_url) {
          window.location.href = res.data.data.redirect_url;
        } else {
          setStep(2);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  // handle passcode verify
  const handlePasscodeVerify = async () => {
    try {
      setPasscodeVerifyLoading(true);
      const res = await network.post(ApiPath.verifyPasscode, {
        passcode: passcode,
      });

      if (res.status === "completed") {
        if (selectedGatewayData?.type === "auto") {
          handleAutoPayment();
          setDepositModal(false);
          setPasscode("");
        } else if (selectedGatewayData?.type === "manual") {
          handleManualPayment();
          setDepositModal(false);
          setPasscode("");
        }
      }
    } finally {
      setPasscodeVerifyLoading(false);
    }
  };

  // Step navigation
  const nextStep = () => setStep((prev) => Math.min(prev + 1, 2));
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
      {/* Step indicators */}
      <div className="max-w-[514px] mx-auto">
        <div className="relative flex items-center justify-between">
          <div
            className="absolute left-0 rtl:left-0 ltr:right-0 top-2 h-0.5 bg-gray-300"
            style={{ left: "15%", right: "15%" }}
          ></div>
          <div
            className="absolute top-2 h-0.5 bg-user-primary transition-all duration-300"
            style={{
              left: "15%",
              width: step === 1 ? "0%" : "70%",
            }}
          ></div>
          {[
            { num: 1, label: t("title.amount") },
            { num: 2, label: t("title.success") },
          ].map((singleStep) => (
            <div
              key={singleStep.num}
              className="flex flex-col items-center relative z-[1]"
            >
              <div
                className={`w-[18px] h-[18px] flex justify-center items-center rounded-full transition-all duration-300 relative ${
                  step >= singleStep.num
                    ? "bg-user-primary"
                    : "bg-[rgba(45,45,45,0.16)]"
                }`}
              >
                <div className="w-[10px] h-[10px] rounded-full bg-white absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"></div>
              </div>
              <div
                className={`mt-[18px] text-sm font-semibold ${
                  step >= singleStep.num
                    ? "text-user-text"
                    : "text-user-paragraph"
                }`}
              >
                {singleStep.label}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Step Content */}
      <div className="max-w-[514px] mx-auto mt-[60px]">
        {step === 1 && (
          <div className="grid grid-cols-12 gap-7">
            {/* Wallet */}
            <div className="col-span-12">
              <label className="user-label">
                {t("label.wallet")} <span className="text-red-500">*</span>
              </label>
              <Select
                value={selectedWalletCode}
                onValueChange={(value) => setSelectedWalletCode(value)}
                disabled={walletsLoading}
              >
                <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px] text-user-text">
                  <SelectValue
                    placeholder={
                      walletsLoading
                        ? t("placeholder.loadingWallets")
                        : t("placeholder.selectWallet")
                    }
                  />
                </SelectTrigger>
                <SelectContent className="rounded-[16px]">
                  <SelectGroup>
                    <SelectLabel>
                      {t("placeholder.availableWallets")}
                    </SelectLabel>
                    {wallets.map((wallet) => (
                      <SelectItem key={wallet.id} value={wallet.code}>
                        <div className="flex items-center gap-2">
                          <div className="image-or-icon">
                            {wallet.is_default ? (
                              <div className="symbol h-[20px] w-[20px] border border-[#9E9A9F] rounded-full flex items-center justify-center bg-white">
                                <p className="text-[#9E9A9F] text-[12px] font-bold">
                                  {currencySymbol}
                                </p>
                              </div>
                            ) : (
                              <Image
                                src={wallet.icon || defaultWalletIcon}
                                alt="wallet"
                                width={24}
                                height={24}
                                unoptimized
                                className="w-[18px] h-[18px] rounded-full"
                              />
                            )}
                          </div>
                          {wallet.name} ({wallet.formatted_balance}{" "}
                          {wallet.code})
                        </div>
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            {/* Gateway */}
            <div className="col-span-12">
              <label className="user-label">
                {t("label.gateway")} <span className="text-red-500">*</span>
              </label>
              <Select
                value={selectedGateway}
                onValueChange={(value) => {
                  setSelectedGateway(value);
                  const selected = gateway.find(
                    (g) => g.id === parseInt(value),
                  );
                  setGatewayMethod(selected || {});
                }}
                disabled={gatewaysLoading || gateway.length === 0}
              >
                <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px] text-user-text">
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
              {selectedWalletCode &&
                !gatewaysLoading &&
                gateway.length === 0 && (
                  <p className="text-red-500 text-[13px] font-medium mt-1">
                    {t("placeholder.noGatewayFound")}
                  </p>
                )}
              {mainCharge && (
                <p className="text-red-500 text-[13px] font-medium mt-1">
                  {t("title.charge")}: {mainCharge} {displayChargeType}
                </p>
              )}
            </div>

            {/* Amount */}
            <div className="col-span-12">
              <label className="user-label">
                {t("title.amount")} <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                className="user-input"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
              {minAmount && maxAmount && (
                <p className="text-red-500 font-medium text-[13px] mt-1">
                  {t("label.minimum")}: {minAmount} {gatewayMethod.currency}|{" "}
                  {t("label.maximum")}: {maxAmount} {gatewayMethod.currency}
                </p>
              )}
            </div>

            <div className="col-span-12">
              {selectedGatewayData?.type === "manual" && (
                <div className="bg-user-primary/3 p-3 rounded-xl">
                  <div
                    className="inner-html-box"
                    dangerouslySetInnerHTML={{
                      __html: selectedGatewayData?.instructions,
                    }}
                  />
                </div>
              )}
            </div>

            {/* Manual Fields */}
            {selectedGateway && gatewayMethod.type === "manual" && (
              <div className="col-span-12">
                {gatewayMethod.field_options?.map((field) => (
                  <div key={field.name} className="mb-4">
                    <label className="user-label">
                      {field.name}{" "}
                      {field.validation === "required" && (
                        <span className="text-red-500">*</span>
                      )}
                    </label>

                    {field.type === "textarea" && (
                      <textarea
                        className="user-textarea"
                        value={manualFields[field.name] || ""}
                        onChange={(e) =>
                          handleManualFieldChange(field.name, e.target.value)
                        }
                      />
                    )}

                    {field.type === "file" && (
                      <div
                        onClick={() => handleFileClick(field.name)}
                        className="h-[140px] relative border-2 border-dashed rounded-2xl cursor-pointer flex items-center justify-center"
                      >
                        <input
                          ref={(el) => (fileInputRefs.current[field.name] = el)}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) =>
                            handleManualFileChange(
                              field.name,
                              e.target.files[0],
                            )
                          }
                        />
                        {manualFiles[field.name] ? (
                          <div className="relative h-full w-full p-2">
                            <img
                              src={URL.createObjectURL(manualFiles[field.name])}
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
                              <Icon icon="lucide:x" width="16" height="16" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-col items-center justify-center">
                            <Icon
                              icon="lucide:upload"
                              width="24"
                              height="24"
                              className="text-user-paragraph"
                            />
                            <p className="text-sm text-center font-semibold text-user-paragraph mt-[7px]">
                              Upload Your File
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {field.type !== "file" && field.type !== "textarea" && (
                      <input
                        type={field.type}
                        className="user-input"
                        value={manualFields[field.name] || ""}
                        onChange={(e) =>
                          handleManualFieldChange(field.name, e.target.value)
                        }
                      />
                    )}
                  </div>
                ))}
              </div>
            )}

            {amount && selectedGateway && selectedWalletCode && (
              <div className="col-span-12">
                <div className="review p-[16px] border border-[rgba(45,45,45,0.16)] rounded-[16px]">
                  <div className="space-y-[10px] border-b border-[rgba(45,45,45,0.16)] pb-3">
                    <div className="flex justify-between items-center">
                      <h6 className="text-user-text text-[14px] font-medium underline">
                        {t("title.amount")}
                      </h6>
                      <p className="text-user-text text-[14px] font-bold">
                        {parseFloat(amount).toFixed(
                          dynamicDecimals({
                            currencyCode: gatewayMethod?.currency,
                            siteCurrencyCode: siteCurrency,
                            siteCurrencyDecimals: siteCurrencyDecimals,
                            isCrypto: gatewayMethod?.currency_type,
                          }),
                        )}{" "}
                        {gatewayMethod?.currency}
                      </p>
                    </div>
                    <div className="flex justify-between items-center">
                      <h6 className="text-user-paragraph text-[14px] font-medium">
                        {t("title.walletName")}
                      </h6>
                      <p className="text-user-text text-[14px] font-bold">
                        {selectedWalletData?.name}
                      </p>
                    </div>
                    <div className="flex justify-between items-center">
                      <h6 className="text-user-paragraph text-[14px] font-medium">
                        {t("title.paymentMethod")}
                      </h6>
                      <p className="text-user-text text-[14px] font-bold">
                        {selectedGatewayData?.name}
                      </p>
                    </div>
                    <div className="flex justify-between items-center">
                      <h6 className="text-user-paragraph text-[14px] font-medium">
                        {t("title.charge")}
                      </h6>
                      <p className="text-user-text text-[14px] font-bold">
                        {calculatedCharge.toFixed(
                          dynamicDecimals({
                            currencyCode: selectedGatewayData?.currency,
                            siteCurrencyCode: siteCurrency,
                            siteCurrencyDecimals: siteCurrencyDecimals,
                            isCrypto: selectedGatewayData?.currency_type,
                          }),
                        )}{" "}
                        {gatewayMethod.currency}
                      </p>
                    </div>
                    {/* Manual Fields Review */}
                    {gatewayMethod.type === "manual" &&
                      gatewayMethod.field_options?.map((field) => {
                        const value = manualFields[field.name];
                        const file = manualFiles[field.name];

                        return (
                          <div
                            className="flex justify-between items-center"
                            key={field.name}
                          >
                            <h6 className="text-user-paragraph text-[14px] font-medium">
                              {field.name}
                            </h6>
                            <p className="text-user-text text-[14px] font-bold ltr:text-left rtl:text-right break-all">
                              {file ? file.name : value || "-"}
                            </p>
                          </div>
                        );
                      })}
                  </div>
                  <div className="flex justify-between items-center mt-3">
                    <h6 className="text-user-text text-[16px] sm:text-[18px] font-medium underline">
                      {t("title.totalAmount")}
                    </h6>
                    <p className="text-user-text text-[16px] sm:text-[18px] font-bold">
                      {totalAmount.toFixed(
                        dynamicDecimals({
                          currencyCode: selectedGatewayData?.currency,
                          siteCurrencyCode: siteCurrency,
                          siteCurrencyDecimals: siteCurrencyDecimals,
                          isCrypto: selectedGatewayData?.currency_type,
                        }),
                      )}{" "}
                      {gatewayMethod.currency}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Add Money Button */}
            <div className="col-span-12 mt-4">
              <button
                onClick={() => {
                  if (
                    siteDepositPasscodeStatus === "1" &&
                    user?.passcode !== "0"
                  ) {
                    setDepositModal(true);
                    return;
                  }

                  if (selectedGatewayData?.type === "auto") {
                    handleAutoPayment();
                  } else if (selectedGatewayData?.type === "manual") {
                    handleManualPayment();
                  }
                }}
                className="primary-button w-full"
                disabled={loading}
              >
                {loading ? (
                  <div className="flex items-center gap-2">
                    <Spinner />
                    {t("buttonText.addingMoney")}
                  </div>
                ) : (
                  t("buttonText.addMoney")
                )}
              </button>
            </div>
          </div>
        )}

        {/* Success Step */}
        {step === 2 && (
          <div>
            <div className="bg-white border border-user-input-border rounded-[12px] p-[30px] relative overflow-hidden">
              <div className="absolute top-0 rtl:right-0 ltr:left-0 w-full h-auto">
                <Image
                  src={successBg}
                  alt="success"
                  className="w-full h-auto mx-auto"
                />
              </div>
              <div className="relative z-10">
                <div className="icon-img w-[70px] h-[70px] mx-auto">
                  <Image
                    src={successIcon}
                    alt="success"
                    className="w-full h-full object-cover"
                  />
                </div>
                <h5 className="text-user-text text-[24px] font-bold mt-[16px] text-center">
                  {t("title.addMoneySuccessful")}
                </h5>
              </div>
              <div className="relative z-10 mt-[30px]">
                <div className="flex items-center justify-between gap-2 py-[16px] border-b border-[rgba(45,45,45,0.10)]">
                  <h6 className="text-user-paragraph text-[14px] font-semibold">
                    {t("title.transactionId")}
                  </h6>
                  <p className="text-user-text text-[14px] font-bold">
                    {submitPaymentData?.transaction?.tnx}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 py-[16px] border-b border-[rgba(45,45,45,0.10)]">
                  <h6 className="text-user-paragraph text-[14px] font-semibold">
                    {t("title.amount")}
                  </h6>
                  <p className="text-user-text text-[14px] font-bold">
                    {parseFloat(amount).toFixed(
                      dynamicDecimals({
                        currencyCode: gatewayMethod?.currency,
                        siteCurrencyCode: siteCurrency,
                        siteCurrencyDecimals: siteCurrencyDecimals,
                        isCrypto: gatewayMethod?.currency_type,
                      }),
                    )}{" "}
                    {gatewayMethod?.currency}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 py-[16px] border-b border-[rgba(45,45,45,0.10)]">
                  <h6 className="text-user-paragraph text-[14px] font-semibold">
                    {t("title.walletName")}
                  </h6>
                  <p className="text-user-text text-[14px] font-bold">
                    {selectedWalletData?.name}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 py-[16px] border-b border-[rgba(45,45,45,0.10)]">
                  <h6 className="text-user-paragraph text-[14px] font-semibold">
                    {t("title.charge")}
                  </h6>
                  <p className="text-user-error text-[14px] font-bold">
                    {calculatedCharge.toFixed(
                      dynamicDecimals({
                        currencyCode: selectedGatewayData?.currency,
                        siteCurrencyCode: siteCurrency,
                        siteCurrencyDecimals: siteCurrencyDecimals,
                        isCrypto: selectedGatewayData?.currency_type,
                      }),
                    )}{" "}
                    {gatewayMethod.currency}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 pt-[16px]">
                  <h6 className="text-user-paragraph text-[14px] font-semibold">
                    {t("title.totalAmount")}
                  </h6>
                  <p className="text-user-text text-[14px] font-bold">
                    {totalAmount.toFixed(
                      dynamicDecimals({
                        currencyCode: selectedGatewayData?.currency,
                        siteCurrencyCode: siteCurrency,
                        siteCurrencyDecimals: siteCurrencyDecimals,
                        isCrypto: selectedGatewayData?.currency_type,
                      }),
                    )}{" "}
                    {gatewayMethod.currency}
                  </p>
                </div>
              </div>
            </div>

            <button
              onClick={resetSteps}
              className="primary-button w-full mt-[40px]"
            >
              {t("buttonText.depositAgain")}
            </button>
            <div className="mt-4">
              <HomeButton isFullWidth={true} />
            </div>
          </div>
        )}
      </div>

      <VerifyPasscodeModal
        isOpen={depositModal}
        onClose={() => setDepositModal(false)}
        title={t("label.passcode")}
        footer={
          <>
            <button
              className="group primary-button w-full"
              type="button"
              onClick={handlePasscodeVerify}
              disabled={passcodeVerifyLoading}
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">
                {passcodeVerifyLoading ? (
                  <div className="flex items-center gap-2">
                    <Spinner />
                    {t("buttonText.verifyingPasscode")}
                  </div>
                ) : (
                  t("buttonText.verifyPasscode")
                )}
              </span>
            </button>
          </>
        }
      >
        <div className="mt-[30px]">
          <div className="grid grid-cols-12 gap-6">
            <div className="col-span-12">
              <label className="user-label">
                {t("label.passcode")} <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                className="user-input"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
              />
            </div>
          </div>
        </div>
      </VerifyPasscodeModal>
    </div>
  );
};

export default AddMoney;
