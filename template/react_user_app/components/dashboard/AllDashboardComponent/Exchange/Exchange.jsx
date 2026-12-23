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
import { dynamicDecimals, getSettingValue } from "@/utils/utils";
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
  const [exchangeModal, setExchangeModal] = useState(false);
  const [passcode, setPasscode] = useState("");
  const [passcodeVerifyLoading, setPasscodeVerifyLoading] = useState(false);
  const { settings } = useSettings();
  const { user } = useUser();
  const siteCurrencyCode = getSettingValue(settings, "site_currency");
  const siteCurrencyDecimals = getSettingValue(
    settings,
    "site_currency_decimals"
  );
  const siteExchangePasscodeStatus = getSettingValue(
    settings,
    "exchange_passcode_status"
  );
  const currencySymbol = getSettingValue(settings, "currency_symbol");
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
        setStep(2);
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
        handleExchangeSubmit();
        setExchangeModal(false);
        setPasscode("");
      }
    } finally {
      setPasscodeVerifyLoading(false);
    }
  };

  // Step navigation
  const nextStep = () => setStep((prev) => Math.min(prev + 1, 2));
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
      <div className="max-w-[514px] mx-auto">
        <div className="relative flex items-center justify-between">
          <div
            className="absolute rtl:right-0 ltr:left-0 rtl:left-0 ltr:right-0 top-2 h-0.5 bg-gray-300"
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
              className="flex flex-col items-center relative z-10 bg-white px-0 sm:px-[10px]"
            >
              <div
                className={`w-[18px] h-[18px] flex justify-center items-center rounded-full transition-all duration-300 relative
                  ${
                    step >= singleStep.num
                      ? "bg-user-primary"
                      : "bg-[rgba(45,45,45,0.16)]"
                  }`}
              >
                <div className="w-[10px] h-[10px] rounded-full bg-white absolute top-1/2 left-1/2 translate-x-[-50%] translate-y-[-50%]"></div>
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
            <div className="col-span-12">
              <label className="user-label">
                {t("label.fromWallet")} <span className="text-red-500">*</span>
              </label>
              <Select
                value={fromWallet}
                onValueChange={(value) => setFromWallet(value)}
                disabled={walletsLoading}
              >
                <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px] text-user-text">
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
                        value={wallet.is_default ? "default" : wallet.id}
                      >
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
            <div className="col-span-12">
              <label className="user-label">
                {t("label.toWallet")} <span className="text-red-500">*</span>
              </label>
              <Select
                value={toWallet}
                onValueChange={(value) => setToWallet(value)}
                disabled={walletsLoading}
              >
                <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px] text-user-text">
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
                        value={wallet.is_default ? "default" : wallet.id}
                      >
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
            <div className="col-span-12">
              <label className="user-label">
                {t("title.amount")} <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                className="user-input"
                value={selectAmount}
                onChange={(e) => setSelectAmount(e.target.value)}
              />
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
            {selectedFromWalletData && selectedToWalletData && selectAmount && (
              <div className="col-span-12">
                <div className="review p-[16px] border border-[rgba(45,45,45,0.16)] rounded-[16px]">
                  <div className="space-y-[10px]">
                    <div className="flex justify-between items-center">
                      <h6 className="text-user-text text-[14px] font-medium underline">
                        {t("title.amount")}
                      </h6>
                      <p className="text-user-text text-[14px] font-bold">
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
                    <div className="flex justify-between items-center">
                      <h6 className="text-user-paragraph text-[14px] font-medium">
                        {t("title.fromWallet")}
                      </h6>
                      <p className="text-user-text text-[14px] font-bold">
                        {selectedFromWalletData?.name}
                      </p>
                    </div>
                    <div className="flex justify-between items-center">
                      <h6 className="text-user-paragraph text-[14px] font-medium">
                        {t("title.charge")}
                      </h6>
                      <p className="text-user-text text-[14px] font-bold">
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
                    <div className="flex justify-between items-center">
                      <h6 className="text-user-primary text-[18px] font-medium">
                        {t("title.totalAmount")}
                      </h6>
                      <p className="text-user-primary text-[18px] font-bold">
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
                    <div className="flex justify-between items-center">
                      <h6 className="text-user-paragraph text-[14px] font-medium">
                        {t("title.toWallet")}
                      </h6>
                      <p className="text-user-text text-[14px] font-bold">
                        {selectedToWalletData?.name}
                      </p>
                    </div>
                    <div className="flex justify-between items-center">
                      <h6 className="text-user-paragraph text-[14px] font-medium">
                        {t("title.exchangeRate")}
                      </h6>
                      <p className="text-user-text text-[14px] font-bold">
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
                    <div className="flex justify-between items-center">
                      <h6 className="text-user-paragraph text-[14px] font-medium">
                        {t("title.receivableAmount")}
                      </h6>
                      <p className="text-user-text text-[14px] font-bold">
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
                  </div>
                </div>
              </div>
            )}

            {/* Button */}
            <div className="col-span-12">
              <button
                onClick={() => {
                  if (
                    siteExchangePasscodeStatus === "1" &&
                    user?.passcode !== "0"
                  ) {
                    setExchangeModal(true);
                    return;
                  }
                  handleExchangeSubmit();
                }}
                className="group primary-button w-full"
                disabled={loading}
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

        {/* Step 2 - Success */}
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
                  {t("title.exchangeSuccess")}
                </h5>
              </div>
              <div className="relative z-10 mt-[30px]">
                <div className="flex items-center justify-between gap-2 py-[16px] border-b border-[rgba(45,45,45,0.10)]">
                  <h6 className="text-user-paragraph text-[14px] font-semibold">
                    {t("title.transactionId")}
                  </h6>
                  <p className="text-user-text text-[14px] font-bold">
                    {exchangeResponse?.transaction?.tnx}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 py-[16px] border-b border-[rgba(45,45,45,0.10)]">
                  <h6 className="text-user-paragraph text-[14px] font-semibold">
                    {t("title.amount")}
                  </h6>
                  <p className="text-user-text text-[14px] font-bold">
                    {exchangeResponse?.transaction?.final_amount}{" "}
                    {selectedToWalletData?.code}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 py-[16px] border-b border-[rgba(45,45,45,0.10)]">
                  <h6 className="text-user-paragraph text-[14px] font-semibold">
                    {t("title.fromWallet")}
                  </h6>
                  <p className="text-user-text text-[14px] font-bold">
                    {exchangeResponse?.transaction?.pay_currency}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 pt-[16px]">
                  <h6 className="text-user-paragraph text-[14px] font-semibold">
                    {t("title.toWallet")}
                  </h6>
                  <p className="text-user-text text-[14px] font-bold">
                    {exchangeResponse?.transaction?.receive_currency}
                  </p>
                </div>
              </div>
            </div>

            <button
              onClick={resetSteps}
              className="primary-button w-full mt-[40px]"
            >
              {t("buttonText.exchangeAgain")}
            </button>
            <div className="mt-4">
              <HomeButton isFullWidth={true} />
            </div>
          </div>
        )}
      </div>

      <VerifyPasscodeModal
        isOpen={exchangeModal}
        onClose={() => setExchangeModal(false)}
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

export default Exchange;
