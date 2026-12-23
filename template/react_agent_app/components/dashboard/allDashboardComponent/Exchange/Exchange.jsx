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

const Exchange = () => {
  const network = new NetworkService();
  const [wallets, setWallets] = useState([]);
  const [walletsLoading, setWalletsLoading] = useState(false);
  const [fromWallet, setFromWallet] = useState("");
  const [toWallet, setToWallet] = useState("");
  const [selectAmount, setSelectAmount] = useState("");
  const [configData, setConfigData] = useState([]);
  const [calculatedCharge, setCalculatedCharge] = useState(0);
  const [totalAmount, setTotalAmount] = useState(0);
  const [exchangeConvertedAmount, setExchangeConvertedAmount] = useState(0);
  const [exchangeResponse, setExchangeResponse] = useState(null);
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(1);
  const { settings } = useSettings();
  const siteCurrencyCode = getSettingValue(settings, "site_currency");
  const siteCurrencyDecimals = getSettingValue(
    settings,
    "site_currency_decimals"
  );
  const t = useT();

  // Fetch wallets
  const walletsData = async () => {
    try {
      setWalletsLoading(true);
      const res = await network.get(ApiPath.wallets, {
        exchange: 1,
      });
      if (res.status === "completed") {
        setWallets(res.data.data.wallets);
      }
    } finally {
      setWalletsLoading(false);
    }
  };

  // selected wallets data
  const selectedFromWalletData = fromWallet
    ? wallets.find((w) =>
        fromWallet === "default"
          ? w.is_default
          : String(w.id) === String(fromWallet)
      )
    : null;
  const selectedToWalletData = toWallet
    ? wallets.find((w) =>
        toWallet === "default"
          ? w.is_default
          : String(w.id) === String(toWallet)
      )
    : null;

  // Filter wallets for select lists
  const availableFromWallets = wallets.filter(
    (wallet) =>
      wallet.id !== toWallet && !(wallet.is_default && toWallet === "default")
  );

  const availableToWallets = wallets.filter(
    (wallet) =>
      wallet.id !== fromWallet &&
      !(wallet.is_default && fromWallet === "default")
  );

  //fetch exchange config
  const fetchExchangeConfig = async () => {
    try {
      const res = await network.get(ApiPath.exchangeConfig);
      setConfigData(res.data.data);
    } finally {
    }
  };

  const reviewCalculate = async () => {
    const baseAmount = parseFloat(selectAmount);
    let chargeValue = 0;

    const chargeType = configData.settings.charge_type;
    const chargeAmount = parseFloat(configData.settings.charge);

    if (chargeType?.toLowerCase() === "percentage") {
      chargeValue = (baseAmount * chargeAmount) / 100;
      const total = baseAmount + chargeValue;
      setCalculatedCharge(chargeValue);
      setTotalAmount(total);
    } else if (chargeType?.toLowerCase() === "fixed") {
      await convertFixedAmount(chargeAmount, baseAmount);
    }
  };

  // if fixed amount
  const convertFixedAmount = async (charge, amount) => {
    try {
      const res = await network.globalGet(
        ApiPath.currencyConvert(charge, selectedFromWalletData?.code)
      );

      if (res.status === "completed") {
        const convertedCharge = Number(res.data.data.converted_amount);
        setCalculatedCharge(convertedCharge);
        const total = amount + convertedCharge;
        setTotalAmount(total);
      }
    } catch (e) {
      console.error(e.response?.data || e.message);
    }
  };

  const getExchangeRateConverter = async () => {
    try {
      const res = await network.globalGet(
        ApiPath.exchangeConvert(
          selectAmount,
          selectedToWalletData?.code,
          selectedFromWalletData?.code
        )
      );

      if (res.status === "completed") {
        setExchangeConvertedAmount(res.data.data);
      }
    } finally {
    }
  };

  const handleExchangeSubmit = async () => {
    setLoading(true);
    try {
      const requestBody = {
        from_wallet: selectedFromWalletData?.is_default
          ? "default"
          : selectedFromWalletData?.id,
        to_wallet: selectedToWalletData?.is_default
          ? "default"
          : selectedToWalletData?.id,
        amount: selectAmount,
      };
      const res = await network.post(ApiPath.exchange, requestBody);
      if (res.status === "completed") {
        toast.success(res.data.message);
        setExchangeResponse(res.data.data);
        setStep(3);
      }
    } finally {
      setLoading(false);
    }
  };

  const validateStep1 = () => {
    if (!fromWallet) {
      toast.error("Please select a from wallet");
      return false;
    }
    if (!toWallet) {
      toast.error("Please select a to wallet");
      return false;
    }
    if (!selectAmount || parseFloat(selectAmount) <= 0) {
      toast.error("Please enter a valid amount");
      return false;
    }
    if (
      selectedFromWalletData?.exchange_limit?.min &&
      selectedFromWalletData?.exchange_limit?.max
    ) {
      const numAmount = parseFloat(selectAmount);
      const numMin = parseFloat(selectedFromWalletData?.exchange_limit?.min);
      const numMax = parseFloat(selectedFromWalletData?.exchange_limit?.max);

      if (numAmount < numMin) {
        toast.error(
          `Amount must be at least ${numMin} ${selectedFromWalletData?.code}`
        );
        return false;
      }

      if (numAmount > numMax) {
        toast.error(
          `Amount cannot exceed ${numMax} ${selectedFromWalletData?.code}`
        );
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
    setFromWallet("");
    setToWallet("");
    setSelectAmount("");
    setCalculatedCharge(0);
    setTotalAmount(0);
    setExchangeConvertedAmount(0);
    setExchangeResponse(null);
  };

  // Effects
  useEffect(() => {
    walletsData();
    fetchExchangeConfig();
  }, []);

  useEffect(() => {
    if (selectAmount && configData?.settings && fromWallet) {
      reviewCalculate();
    }
  }, [selectAmount, configData, fromWallet]);

  useEffect(() => {
    if (selectAmount && selectedFromWalletData && selectedToWalletData) {
      getExchangeRateConverter();
    }
  }, [selectAmount, selectedFromWalletData, selectedToWalletData]);

  return (
    <div>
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
                        value={fromWallet}
                        onValueChange={(value) => setFromWallet(value)}
                        disabled={walletsLoading}
                      >
                        <div className="absolute rtl:right-[16px] ltr:left-[16px] top-[50%] -translate-y-1/2">
                          <Icon
                            icon="hugeicons:wallet-01"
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
                              walletsLoading
                                ? t("placeholder.loadingWallets")
                                : t("placeholder.selectFromWallet")
                            }
                          />
                        </SelectTrigger>

                        <SelectContent className="rounded-[16px]">
                          <SelectGroup>
                            <SelectLabel>
                              {t("placeholder.availableWallets")}
                            </SelectLabel>

                            {availableFromWallets.map((wallet) => (
                              <SelectItem
                                key={wallet.id}
                                value={
                                  wallet.is_default ? "default" : wallet.id
                                }
                              >
                                {wallet.name} ({wallet.formatted_balance}{" "}
                                {wallet.code})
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
                        value={toWallet}
                        onValueChange={(value) => setToWallet(value)}
                        disabled={walletsLoading}
                      >
                        <div className="absolute rtl:right-[16px] ltr:left-[16px] top-[50%] -translate-y-1/2">
                          <Icon
                            icon="hugeicons:wallet-01"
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
                              walletsLoading
                                ? t("placeholder.loadingWallets")
                                : t("placeholder.selectToWallet")
                            }
                          />
                        </SelectTrigger>

                        <SelectContent className="rounded-[16px]">
                          <SelectGroup>
                            <SelectLabel>
                              {t("placeholder.availableWallets")}
                            </SelectLabel>

                            {availableToWallets.map((wallet) => (
                              <SelectItem
                                key={wallet.id}
                                value={
                                  wallet.is_default ? "default" : wallet.id
                                }
                              >
                                {wallet.name} ({wallet.formatted_balance}{" "}
                                {wallet.code})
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
                        type="number"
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
                    {selectedFromWalletData && (
                      <p className="text-red-500 text-[13px] font-medium mt-1">
                        {t("label.minimum")}{" "}
                        {selectedFromWalletData?.exchange_limit?.min}{" "}
                        {selectedFromWalletData?.code} | {t("label.maximum")}{" "}
                        {selectedFromWalletData?.exchange_limit?.max}{" "}
                        {selectedFromWalletData?.code}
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
                    {t("title.reviewDetails")}
                  </h5>
                  <div className="border border-[rgba(12,3,16,0.16)] rounded-[8px] p-[16px]">
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.amount")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-primary">
                        {Number(selectAmount).toFixed(
                          dynamicDecimals({
                            currencyCode: selectedFromWalletData?.code,
                            siteCurrencyCode: siteCurrencyCode,
                            siteCurrencyDecimals: siteCurrencyDecimals,
                            isCrypto: selectedFromWalletData?.is_crypto,
                          })
                        )}{" "}
                        {selectedFromWalletData?.code}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.fromWallet")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-text">
                        {selectedFromWalletData?.name}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.toWallet")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-text">
                        {selectedToWalletData?.name}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.conversionRate")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-text">
                        1 {selectedFromWalletData?.code} ={" "}
                        {Number(exchangeConvertedAmount?.rate).toFixed(
                          dynamicDecimals({
                            currencyCode: selectedToWalletData?.code,
                            siteCurrencyCode: siteCurrencyCode,
                            siteCurrencyDecimals: siteCurrencyDecimals,
                            isCrypto: selectedToWalletData?.is_crypto,
                          })
                        )}{" "}
                        {selectedToWalletData?.code}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.receivableAmount")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-text">
                        {Number(
                          exchangeConvertedAmount?.converted_amount
                        ).toFixed(
                          dynamicDecimals({
                            currencyCode: selectedToWalletData?.code,
                            siteCurrencyCode: siteCurrencyCode,
                            siteCurrencyDecimals: siteCurrencyDecimals,
                            isCrypto: selectedToWalletData?.is_crypto,
                          })
                        )}{" "}
                        {selectedToWalletData?.code}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.charge")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-error">
                        {Number(calculatedCharge).toFixed(
                          dynamicDecimals({
                            currencyCode: selectedFromWalletData?.code,
                            siteCurrencyCode: siteCurrencyCode,
                            siteCurrencyDecimals: siteCurrencyDecimals,
                            isCrypto: selectedFromWalletData?.is_crypto,
                          })
                        )}{" "}
                        {selectedFromWalletData?.code}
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
                            currencyCode: selectedFromWalletData?.code,
                            siteCurrencyCode: siteCurrencyCode,
                            siteCurrencyDecimals: siteCurrencyDecimals,
                            isCrypto: selectedFromWalletData?.is_crypto,
                          })
                        )}{" "}
                        {selectedFromWalletData?.code}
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
                    className="group primary-button w-full"
                    disabled={loading}
                    onClick={handleExchangeSubmit}
                  >
                    <span className="primary-button-hover-effect"></span>
                    <span className="primary-button-text">
                      {loading ? (
                        <div className="flex items-center gap-2">
                          <Spinner />
                          {t("buttonText.exchanging")}
                        </div>
                      ) : (
                        t("buttonText.exchange")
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
                      {t("title.exchangeSuccess")}
                    </h3>
                    <p className="text-[16px] font-medium text-agent-paragraph text-center">
                      {t("title.exchangeCompleted")}
                    </p>
                  </div>
                  <div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.transactionId")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-text">
                        {exchangeResponse?.transaction?.tnx}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.amount")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-text">
                        {exchangeResponse?.transaction?.final_amount}{" "}
                        {selectedToWalletData?.code}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.fromWallet")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-text">
                        {exchangeResponse?.transaction?.pay_currency}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.toWallet")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-text">
                        {exchangeResponse?.transaction?.receive_currency}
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
                      {t("buttonText.exchangeAgain")}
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

export default Exchange;
