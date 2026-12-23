"use client";
import successBg from "@/assets/dashboard/bg/success-top-bg.png";
import successIcon from "@/assets/dashboard/icon/check-icon.svg";
import defaultWalletIcon from "@/assets/dashboard/icon/wallet-default.jpg";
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
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";

const CreateGift = () => {
  const network = new NetworkService();
  const [wallets, setWallets] = useState([]);
  const [walletsLoading, setWalletsLoading] = useState(false);
  const [selectWallet, setSelectWallet] = useState("");
  const [selectAmount, setSelectAmount] = useState("");
  const [giftConfig, setGiftConfig] = useState([]);
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [calculatedCharge, setCalculatedCharge] = useState(0);
  const [totalAmount, setTotalAmount] = useState(0);
  const [giftResponse, setGiftResponse] = useState(null);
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
        gift: 1,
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
    ? wallets.find((w) =>
        w.is_default
          ? selectWallet === "default"
          : String(w.id) === String(selectWallet)
      )
    : null;

  // Fetch gift config data
  const giftConfigData = async () => {
    try {
      const res = await network.get(ApiPath.giftConfig);
      setGiftConfig(res.data.data);
    } finally {
    }
  };

  // charge amount calculate
  const reviewCalculate = async () => {
    if (!selectAmount || !giftConfig?.settings) return;

    const amount = parseFloat(selectAmount);
    if (isNaN(amount) || amount <= 0) return;

    const chargeType = giftConfig.settings.charge_type?.toLowerCase();
    const chargeValue = parseFloat(giftConfig.settings.charge);

    let finalCharge = 0;
    if (chargeType === "percentage") {
      finalCharge = (amount * chargeValue) / 100;
      setCalculatedCharge(finalCharge);
      const total = amount + finalCharge;
      setTotalAmount(total);
    } else if (chargeType === "fixed") {
      await convertFixedAmount(chargeValue, amount);
    }
  };

  const convertFixedAmount = async (charge, amount) => {
    try {
      const res = await network.globalGet(
        ApiPath.currencyConvert(charge, selectedWallet?.code)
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

  const handleCreateGift = async () => {
    try {
      setLoading(true);
      const requestBody = {
        wallet_id: selectWallet === "0" ? "default" : selectWallet,
        amount: selectAmount,
      };
      const res = await network.post(ApiPath.createGift, requestBody);
      if (res.status === "completed") {
        toast.success("Gift created successfully!");
        setGiftResponse(res.data.data);
        setStep(2);
      }
    } finally {
      setLoading(false);
    }
  };

  // Step navigation
  const nextStep = () => setStep((prev) => Math.min(prev + 1, 2));
  const resetSteps = () => {
    setStep(1);
    setSelectWallet("");
    setSelectAmount("");
    setCalculatedCharge(0);
    setTotalAmount(0);
    setGiftResponse(null);
  };

  // Effects
  useEffect(() => {
    walletsData();
    giftConfigData();
  }, []);

  useEffect(() => {
    if (selectAmount && giftConfig?.settings) {
      reviewCalculate();
    }
  }, [selectAmount, giftConfig]);

  return (
    <div>
      <div>
        <Link
          href="/dashboard/gift-codes/my-gifts"
          className="text-user-text text-[14px] font-bold flex items-center gap-2 hover:underline hover:text-user-primary transition-all duration-300 ease-in-out mb-3"
        >
          <Icon icon="lucide:arrow-left" width="20" height="20" />
          {t("buttonText.backButton")}
        </Link>
      </div>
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
                {t("label.wallet")} <span className="text-red-500">*</span>
              </label>
              <Select
                value={selectWallet}
                onValueChange={(value) => setSelectWallet(value)}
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
            {/* Amount */}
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
              {selectWallet && (
                <p className="text-red-500 text-[13px] font-medium mt-1">
                  {t("label.minimum")} {selectedWallet?.gift_limit?.min}{" "}
                  {selectedWallet?.code} | {t("label.maximum")}{" "}
                  {selectedWallet?.gift_limit?.max} {selectedWallet?.code}
                </p>
              )}
            </div>
            {selectAmount && selectWallet && (
              <div className="col-span-12">
                <div className="review p-[16px] border border-[rgba(45,45,45,0.16)] rounded-[16px]">
                  <div className="space-y-[10px] border-b border-[rgba(45,45,45,0.16)] pb-3">
                    <div className="flex justify-between items-center">
                      <h6 className="text-user-text text-[14px] font-medium underline">
                        {t("title.amount")}
                      </h6>
                      <p className="text-user-text text-[14px] font-bold">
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
                    <div className="flex justify-between items-center">
                      <h6 className="text-user-paragraph text-[14px] font-medium">
                        {t("title.walletName")}
                      </h6>
                      <p className="text-user-text text-[14px] font-bold">
                        {selectedWallet?.name}
                      </p>
                    </div>
                    <div className="flex justify-between items-center">
                      <h6 className="text-user-paragraph text-[14px] font-medium">
                        {t("title.charge")}
                      </h6>
                      <p className="text-user-text text-[14px] font-bold">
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
                  </div>
                  <div className="flex justify-between items-center mt-3">
                    <h6 className="text-user-text text-[16px] sm:text-[18px] font-medium underline">
                      {t("title.totalAmount")}
                    </h6>
                    <p className="text-user-text text-[16px] sm:text-[18px] font-bold">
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
            )}
            <div className="col-span-12">
              <button
                onClick={handleCreateGift}
                className="group primary-button w-full"
                disabled={loading}
              >
                <span className="primary-button-hover-effect"></span>
                <span className="primary-button-text">
                  {loading ? (
                    <div className="flex items-center gap-2">
                      <Spinner />
                      {t("buttonText.creatingGift")}
                    </div>
                  ) : (
                    t("buttonText.createGift")
                  )}
                </span>
              </button>
            </div>
          </div>
        )}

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
                  {t("title.giftCreateSuccess")}
                </h5>
              </div>
              <div className="relative z-10 mt-[30px]">
                <div className="flex items-center justify-between gap-2 py-[16px] border-b border-[rgba(45,45,45,0.10)]">
                  <h6 className="text-user-paragraph text-[14px] font-semibold">
                    {t("title.creatorName")}
                  </h6>
                  <p className="text-user-text text-[14px] font-bold">
                    {giftResponse?.gift?.creator?.name}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 py-[16px] border-b border-[rgba(45,45,45,0.10)]">
                  <h6 className="text-user-paragraph text-[14px] font-semibold">
                    {t("title.amount")}
                  </h6>
                  <p className="text-user-text text-[14px] font-bold">
                    {Number(giftResponse?.gift?.amount).toFixed(
                      dynamicDecimals({
                        currencyCode: giftResponse?.gift?.currency,
                        siteCurrencyCode: siteCurrencyCode,
                        siteCurrencyDecimals: siteCurrencyDecimals,
                        isCrypto: giftResponse?.gift?.is_crypto,
                      })
                    )}{" "}
                    {giftResponse?.gift?.currency}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 py-[16px] border-b border-[rgba(45,45,45,0.10)]">
                  <h6 className="text-user-paragraph text-[14px] font-semibold">
                    {t("title.charge")}
                  </h6>
                  <p className="text-user-error text-[14px] font-bold">
                    {Number(giftResponse?.gift?.charge).toFixed(
                      dynamicDecimals({
                        currencyCode: giftResponse?.gift?.currency,
                        siteCurrencyCode: siteCurrencyCode,
                        siteCurrencyDecimals: siteCurrencyDecimals,
                        isCrypto: giftResponse?.gift?.is_crypto,
                      })
                    )}{" "}
                    {giftResponse?.gift?.currency}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 pt-[16px]">
                  <h6 className="text-user-paragraph text-[14px] font-semibold">
                    {t("title.totalAmount")}
                  </h6>
                  <p className="text-user-text text-[14px] font-bold">
                    {Number(giftResponse?.gift?.final_amount).toFixed(
                      dynamicDecimals({
                        currencyCode: giftResponse?.gift?.currency,
                        siteCurrencyCode: siteCurrencyCode,
                        siteCurrencyDecimals: siteCurrencyDecimals,
                        isCrypto: giftResponse?.gift?.is_crypto,
                      })
                    )}{" "}
                    {giftResponse?.gift?.currency}
                  </p>
                </div>
              </div>
            </div>

            <button
              onClick={resetSteps}
              className="primary-button w-full mt-[40px]"
            >
              {t("buttonText.createGiftAgain")}
            </button>
            <div className="mt-4">
              <HomeButton isFullWidth={true} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default CreateGift;
