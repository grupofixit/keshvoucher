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
import { dynamicDecimals, getSettingValue } from "@/utils/utils";
import { Icon } from "@iconify/react";
import Image from "next/image";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";

const CashIn = () => {
  const network = new NetworkService();
  const [wallets, setWallets] = useState([]);
  const [walletsLoading, setWalletsLoading] = useState(false);
  const [selectWallet, setSelectWallet] = useState("");
  const [minLimit, setMinLimit] = useState(null);
  const [maxLimit, setMaxLimit] = useState(null);
  const [calculatedCharge, setCalculatedCharge] = useState(0);
  const [totalAmount, setTotalAmount] = useState(0);
  const [recipientUID, setRecipientUID] = useState("");
  const [selectAmount, setSelectAmount] = useState("");
  const [configData, setConfigData] = useState([]);
  const [cashInResponse, setCashInResponse] = useState(null);
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(1);
  const { settings } = useSettings();
  const siteCurrencyCode = getSettingValue(settings, "site_currency");
  const siteCurrencyDecimals = getSettingValue(
    settings,
    "site_currency_decimals"
  );
  const currencySymbol = getSettingValue(settings, "currency_symbol");
  const t = useT();

  // Fetch wallets
  const walletsData = async () => {
    try {
      setWalletsLoading(true);
      const res = await network.get(ApiPath.wallets, {
        cashout: 1,
      });
      if (res.status === "completed") {
        setWallets(res.data.data.wallets);
      }
    } finally {
      setWalletsLoading(false);
    }
  };

  // selected wallets data
  const selectedWallet = selectWallet
    ? wallets.find((w) => String(w.id) === String(selectWallet))
    : null;

  // console.log("selected wallets", selectedWallet);

  // wallet change handler
  const handleWalletChange = (walletId) => {
    setSelectWallet(walletId);
    const wallet = wallets.find((w) => String(w.id) === String(walletId));
    if (wallet) {
      setMinLimit(wallet.cashout_limit.min);
      setMaxLimit(wallet.cashout_limit.max);
    } else {
      setMinLimit(null);
      setMaxLimit(null);
    }
  };

  // Fetch transfer config data
  const fetchConfigData = async () => {
    try {
      const res = await network.get(ApiPath.cashInConfig);
      setConfigData(res.data.data);
    } finally {
    }
  };

  // Calculate charge and total
  const updateChargeAndTotal = () => {
    if (selectAmount && configData?.settings) {
      const baseAmount = parseFloat(selectAmount);
      let chargeValue = 0;

      const chargeType = configData.settings.charge_type;
      const chargeAmount = parseFloat(configData.settings.charge);

      if (chargeType?.toLowerCase() === "percentage") {
        chargeValue = (baseAmount * chargeAmount) / 100;
      } else if (chargeType?.toLowerCase() === "fixed") {
        chargeValue = chargeAmount;
      }

      const total = baseAmount + chargeValue;

      setCalculatedCharge(chargeValue);
      setTotalAmount(total);
    }
  };

  const submitCashIn = async () => {
    try {
      setLoading(true);
      const requestBody = {
        wallet_id: selectedWallet?.is_default ? "default" : selectWallet,
        amount: selectAmount,
        account_number: recipientUID,
      };
      const res = await network.post(ApiPath.cashIn, requestBody);
      if (res.status === "completed") {
        toast.success(res.data.message);
        setCashInResponse(res.data.data);
        setStep(3);
      }
    } finally {
      setLoading(false);
    }
  };

  // Validation function
  const validateStep1 = () => {
    if (!selectWallet) {
      toast.error("Please select a wallet");
      return false;
    }
    if (!recipientUID) {
      toast.error("Please enter recipient UID");
      return false;
    }
    if (!selectAmount || parseFloat(selectAmount) <= 0) {
      toast.error("Please enter a valid amount");
      return false;
    }
    // Validate amount range
    if (minLimit !== null && maxLimit !== null) {
      const numAmount = parseFloat(selectAmount);
      const numMin = parseFloat(minLimit);
      const numMax = parseFloat(maxLimit);

      if (numAmount < numMin) {
        toast.error(
          `Amount must be at least ${minLimit} ${selectedWallet?.code}`
        );
        return false;
      }

      if (numAmount > numMax) {
        toast.error(`Amount cannot exceed ${maxLimit} ${selectedWallet?.code}`);
        return false;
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
    setRecipientUID("");
    setSelectWallet("");
    setSelectAmount("");
    setMinLimit(null);
    setMaxLimit(null);
    setCalculatedCharge(0);
    setTotalAmount(0);
    setCashInResponse(null);
  };

  // Effects
  useEffect(() => {
    walletsData();
    fetchConfigData();
  }, []);

  useEffect(() => {
    updateChargeAndTotal();
  }, [selectAmount, configData]);

  return (
    <div>
      <div className="flex justify-between items-center mb-[35px]">
        <h4 className="text-[24px] font-semibold text-agent-text">Cash In</h4>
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
                        value={selectWallet}
                        onValueChange={handleWalletChange}
                        disabled={walletsLoading}
                      >
                        <div className="absolute rtl:right-[16px] ltr:left-[16px] top-1/2 -translate-y-1/2 z-10">
                          {selectedWallet ? (
                            selectedWallet.is_default ? (
                              <div className="symbol h-[20px] w-[20px] border border-[#9E9A9F] rounded-full flex items-center justify-center bg-user-primary">
                                <p className="text-[#9E9A9F] text-[12px] font-bold">
                                  {currencySymbol}
                                </p>
                              </div>
                            ) : (
                              <Image
                                src={selectedWallet.icon}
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
                        <div className="absolute rtl:right-[43px] ltr:left-[43px] top-1/2 -translate-y-1/2 z-10">
                          <span className="block w-[2px] h-[14px] bg-[rgba(12,3,16,0.20)]"></span>
                        </div>
                        <SelectTrigger className="w-full !h-[52px] ps-[55px] rounded-[30px]">
                          <SelectValue
                            placeholder={
                              walletsLoading
                                ? t("placeholder.loadingWallets")
                                : t("placeholder.selectWallet")
                            }
                            aria-label={
                              selectedWallet
                                ? `${selectedWallet.name} (${selectedWallet.formatted_balance} ${selectedWallet.code})`
                                : ""
                            }
                          >
                            {selectedWallet && (
                              <span>
                                {selectedWallet.name} (
                                {selectedWallet.formatted_balance}{" "}
                                {selectedWallet.code})
                              </span>
                            )}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectLabel>
                              {t("placeholder.availableWallets")}
                            </SelectLabel>

                            {wallets.map((wallet) => (
                              <SelectItem
                                key={wallet.id}
                                value={String(wallet.id)}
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
                      <input
                        type="text"
                        className="user-input user-input-left"
                        placeholder={t("label.recipientUID")}
                        value={recipientUID}
                        onChange={(e) => setRecipientUID(e.target.value)}
                      />
                      <div className="icon absolute top-[50%] -translate-y-1/2 rtl:right-4 ltr:left-4">
                        <Icon
                          icon="hugeicons:identity-card"
                          width="24"
                          height="24"
                          className="w-[18px] h-[18px] text-[#9E9A9F]"
                        />
                      </div>
                      <div className="absolute top-[50%] -translate-y-1/2 rtl:right-[42px] ltr:left-[42px]">
                        <span className="block w-[2px] h-[14px] bg-[rgba(12,3,16,0.20)]"></span>
                      </div>
                    </div>
                  </div>
                  <div className="col-span-12">
                    <div className="relative">
                      <input
                        type="text"
                        className="user-input user-input-left"
                        placeholder={t("title.amount")}
                        value={selectAmount}
                        onChange={(e) => setSelectAmount(e.target.value)}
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
                    {selectWallet && (
                      <p className="text-agent-error text-[13px] font-semibold mt-1">
                        {t("label.minimum")} {minLimit} {selectedWallet?.code} |{" "}
                        {t("label.maximum")} {maxLimit} {selectedWallet?.code}
                      </p>
                    )}
                  </div>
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
                    {t("title.detailsCashIn")}
                  </h5>
                  <div className="border border-[rgba(12,3,16,0.16)] rounded-[8px] p-[16px]">
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.amount")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-primary">
                        {Number(selectAmount).toFixed(
                          dynamicDecimals({
                            currencyCode: selectedWallet?.code,
                            siteCurrencyCode: siteCurrencyCode,
                            siteCurrencyDecimals: siteCurrencyDecimals,
                            isCrypto: selectedWallet?.is_crypto,
                          })
                        )}{" "}
                        {selectedWallet?.code}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.walletName")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-text">
                        {selectedWallet?.name}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("label.recipientUID")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-text">
                        {recipientUID}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.charge")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-error">
                        {Number(calculatedCharge).toFixed(
                          dynamicDecimals({
                            currencyCode: selectedWallet?.code,
                            siteCurrencyCode: siteCurrencyCode,
                            siteCurrencyDecimals: siteCurrencyDecimals,
                            isCrypto: selectedWallet?.is_crypto,
                          })
                        )}{" "}
                        {selectedWallet?.code}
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
                        {Number(totalAmount).toFixed(
                          dynamicDecimals({
                            currencyCode: selectedWallet?.code,
                            siteCurrencyCode: siteCurrencyCode,
                            siteCurrencyDecimals: siteCurrencyDecimals,
                            isCrypto: selectedWallet?.is_crypto,
                          })
                        )}{" "}
                        {selectedWallet?.code}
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
                    onClick={submitCashIn}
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
                      {t("title.cashInSuccessTitle")}
                    </h3>
                    <p className="text-[16px] font-medium text-agent-paragraph text-center">
                      {t("title.cashInSuccessDescription")}
                    </p>
                  </div>
                  <div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.transactionId")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-text">
                        {cashInResponse?.tnx}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.recipientName")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-text">
                        {cashInResponse?.user?.name}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.amount")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-primary">
                        {Number(cashInResponse?.amount).toFixed(
                          dynamicDecimals({
                            currencyCode: selectedWallet?.code,
                            siteCurrencyCode: siteCurrencyCode,
                            siteCurrencyDecimals: siteCurrencyDecimals,
                            isCrypto: selectedWallet?.is_crypto,
                          })
                        )}{" "}
                        {cashInResponse?.currency}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.charge")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-error">
                        {Number(cashInResponse?.charge).toFixed(
                          dynamicDecimals({
                            currencyCode: selectedWallet?.code,
                            siteCurrencyCode: siteCurrencyCode,
                            siteCurrencyDecimals: siteCurrencyDecimals,
                            isCrypto: selectedWallet?.is_crypto,
                          })
                        )}{" "}
                        {cashInResponse?.currency}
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
                        {Number(cashInResponse?.final_amount).toFixed(
                          dynamicDecimals({
                            currencyCode: selectedWallet?.code,
                            siteCurrencyCode: siteCurrencyCode,
                            siteCurrencyDecimals: siteCurrencyDecimals,
                            isCrypto: selectedWallet?.is_crypto,
                          })
                        )}{" "}
                        {cashInResponse?.currency}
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
                      {t("buttonText.cashInAgain")}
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

export default CashIn;
