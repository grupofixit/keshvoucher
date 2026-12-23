"use client";
import successBg from "@/assets/dashboard/bg/success-top-bg.png";
import pendingIcon from "@/assets/dashboard/icon/pending-icon.svg";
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

const RequestMoney = () => {
  const networkService = new NetworkService();
  const [wallets, setWallets] = useState([]);
  const [walletsLoading, setWalletsLoading] = useState(false);
  const [selectWallet, setSelectWallet] = useState("");
  const [requestConfig, setRequestConfig] = useState(null);
  const [minLimit, setMinLimit] = useState(null);
  const [maxLimit, setMaxLimit] = useState(null);
  const [recipientUID, setRecipientUID] = useState("");
  const [requestAmount, setRequestAmount] = useState("");
  const [selectNote, setSelectNote] = useState("");
  const [requestMoney, setRequestMoney] = useState(null);
  const [loading, setLoading] = useState(false);
  const [calculatedCharge, setCalculatedCharge] = useState(0);
  const [totalAmount, setTotalAmount] = useState(0);
  const [step, setStep] = useState(1);
  const [requestMoneyModal, setRequestMoneyModal] = useState(false);
  const [passcode, setPasscode] = useState("");
  const [passcodeVerifyLoading, setPasscodeVerifyLoading] = useState(false);
  const { settings } = useSettings();
  const siteCurrencyCode = getSettingValue(settings, "site_currency");
  const siteCurrencyDecimals = getSettingValue(
    settings,
    "site_currency_decimals"
  );
  const siteRequestMoneyPasscodeStatus = getSettingValue(
    settings,
    "request_money_accept_passcode_status"
  );
  const currencySymbol = getSettingValue(settings, "currency_symbol");
  const { user } = useUser();
  const t = useT();

  // Fetch wallets
  const walletsData = async () => {
    try {
      setWalletsLoading(true);
      const res = await networkService.get(ApiPath.wallets, {
        request_money: "1",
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

  // wallet change handler
  const handleWalletChange = (walletId) => {
    setSelectWallet(walletId);
    const wallet = wallets.find((w) => String(w.id) === String(walletId));
    if (wallet) {
      setMinLimit(wallet.request_money_limit.min);
      setMaxLimit(wallet.request_money_limit.max);
    } else {
      setMinLimit(null);
      setMaxLimit(null);
    }
  };

  // Fetch request money settings
  const fetchRequestMoneyConfig = async () => {
    try {
      const response = await networkService.get(ApiPath.requestMoneyConfig);
      setRequestConfig(response.data.data.settings);
    } finally {
    }
  };

  // Calculate charge and total
  const updateChargeAndTotal = () => {
    if (requestAmount && requestConfig?.charge_type) {
      const baseAmount = parseFloat(requestAmount);
      let chargeValue = 0;

      const chargeType = requestConfig.charge_type;
      const chargeAmount = requestConfig.charge;

      if (chargeType?.toLowerCase() === "percentage") {
        chargeValue = (baseAmount * parseFloat(chargeAmount)) / 100;
      } else if (chargeType?.toLowerCase() === "fixed") {
        chargeValue = parseFloat(chargeAmount);
      }

      const total = baseAmount + chargeValue;
      setCalculatedCharge(chargeValue);
      setTotalAmount(total);
    }
  };

  // Send request money API
  const sendRequestMoney = async () => {
    if (!recipientUID) {
      toast.error("Please enter recipient UID.");
      return;
    } else if (!selectWallet) {
      toast.error("Please select a wallet.");
      return;
    } else if (!requestAmount) {
      toast.error("Please enter request amount.");
      return;
    } else if (!selectNote) {
      toast.error("Please Write a note.");
      return;
    }

    try {
      setLoading(true);
      const requestBody = {
        wallet_id: Number(selectWallet),
        request_to: recipientUID,
        amount: requestAmount,
        note: selectNote,
      };
      const response = await networkService.post(
        ApiPath.requestMoney,
        requestBody
      );

      setRequestMoney(response.data.data);
      toast.success("Request money sent successfully!");
      setStep(2);
    } finally {
      setLoading(false);
    }
  };

  // handle passcode verify
  const handlePasscodeVerify = async () => {
    try {
      setPasscodeVerifyLoading(true);
      const res = await networkService.post(ApiPath.verifyPasscode, {
        passcode: passcode,
      });

      if (res.status === "completed") {
        sendRequestMoney();
        setRequestMoneyModal(false);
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
    setSelectWallet("");
    setRecipientUID("");
    setRequestAmount("");
    setSelectNote("");
    setRequestMoney(null);
    setCalculatedCharge(0);
    setTotalAmount(0);
    setMinLimit(null);
    setMaxLimit(null);
  };

  // Effects
  useEffect(() => {
    walletsData();
    fetchRequestMoneyConfig();
  }, []);

  useEffect(() => {
    updateChargeAndTotal();
  }, [requestAmount, requestConfig]);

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
              className="flex flex-col items-center relative z-[1] bg-white px-0 sm:px-[10px]"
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
            {/* recipient MID */}
            <div className="col-span-12">
              <label className="user-label">
                {t("label.recipientUID")}{" "}
                <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  className="user-input"
                  value={recipientUID}
                  onChange={(e) => setRecipientUID(e.target.value)}
                />
              </div>
            </div>
            {/* Wallet */}
            <div className="col-span-12">
              <label className="user-label">
                {t("label.wallet")} <span className="text-red-500">*</span>
              </label>
              <Select
                value={selectWallet}
                onValueChange={handleWalletChange}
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
                      <SelectItem key={wallet.id} value={String(wallet.id)}>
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
                {t("label.requestAmount")}{" "}
                <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                className="user-input"
                value={requestAmount}
                onChange={(e) => setRequestAmount(e.target.value)}
              />
              {selectWallet && (
                <p className="text-red-500 text-[13px] font-medium mt-1">
                  {t("label.minimum")} {minLimit} {selectedWallet?.code} |{" "}
                  {t("label.maximum")} {maxLimit} {selectedWallet?.code}
                </p>
              )}
            </div>
            <div className="col-span-12">
              <label className="user-label">
                {t("label.note")} <span className="text-red-500">*</span>
              </label>
              <textarea
                className="user-textarea"
                value={selectNote}
                onChange={(e) => setSelectNote(e.target.value)}
              />
            </div>
            {requestAmount && selectNote && selectWallet && recipientUID && (
              <div className="col-span-12">
                <div className="review p-[16px] border border-[rgba(45,45,45,0.16)] rounded-[16px]">
                  <div className="space-y-[10px] border-b border-[rgba(45,45,45,0.16)] pb-3">
                    <div className="flex justify-between items-center">
                      <h6 className="text-user-text text-[14px] font-medium underline">
                        {t("title.amount")}
                      </h6>
                      <p className="text-user-text text-[14px] font-bold">
                        {Number(requestAmount).toFixed(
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
                        {t("title.merchantAccount")}
                      </h6>
                      <p className="text-user-text text-[14px] font-bold">
                        {recipientUID}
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
                onClick={() => {
                  if (
                    siteRequestMoneyPasscodeStatus === "1" &&
                    user?.passcode !== "0"
                  ) {
                    setRequestMoneyModal(true);
                    return;
                  }
                  sendRequestMoney();
                }}
                className="group primary-button w-full"
                disabled={loading}
              >
                <span className="primary-button-hover-effect"></span>
                <span className="primary-button-text">
                  {loading ? (
                    <div className="flex items-center gap-2">
                      <Spinner />
                      {t("buttonText.requesting")}
                    </div>
                  ) : (
                    t("buttonText.sendRequest")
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
                    src={pendingIcon}
                    alt="success"
                    className="w-full h-full object-cover"
                  />
                </div>
                <h5 className="text-user-text text-[24px] font-bold mt-[16px] text-center">
                  {t("title.moneyRequestIsSent")}
                </h5>
              </div>
              <div className="relative z-10 mt-[30px]">
                <div className="flex items-center justify-between gap-2 py-[16px] border-b border-[rgba(45,45,45,0.10)]">
                  <h6 className="text-user-paragraph text-[14px] font-semibold">
                    {t("title.requestUserId")}
                  </h6>
                  <p className="text-user-text text-[14px] font-bold">
                    {requestMoney?.request?.recipient?.account_number}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 py-[16px] border-b border-[rgba(45,45,45,0.10)]">
                  <h6 className="text-user-paragraph text-[14px] font-semibold">
                    {t("title.amount")}
                  </h6>
                  <p className="text-user-text text-[14px] font-bold">
                    {Number(requestMoney?.request?.amount).toFixed(
                      dynamicDecimals({
                        currencyCode: requestMoney?.request?.currency,
                        siteCurrencyCode: siteCurrencyCode,
                        siteCurrencyDecimals: siteCurrencyDecimals,
                        isCrypto: requestMoney?.request?.is_crypto,
                      })
                    )}{" "}
                    {requestMoney?.request?.currency}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 py-[16px] border-b border-[rgba(45,45,45,0.10)]">
                  <h6 className="text-user-paragraph text-[14px] font-semibold">
                    {t("title.charge")}
                  </h6>
                  <p className="text-user-error text-[14px] font-bold">
                    {Number(requestMoney?.request?.charge).toFixed(
                      dynamicDecimals({
                        currencyCode: requestMoney?.request?.currency,
                        siteCurrencyCode: siteCurrencyCode,
                        siteCurrencyDecimals: siteCurrencyDecimals,
                        isCrypto: requestMoney?.request?.is_crypto,
                      })
                    )}{" "}
                    {requestMoney?.request?.currency}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 pt-[16px]">
                  <h6 className="text-user-paragraph text-[14px] font-semibold">
                    {t("title.totalAmount")}
                  </h6>
                  <p className="text-user-text text-[14px] font-bold">
                    {Number(requestMoney?.request?.final_amount).toFixed(
                      dynamicDecimals({
                        currencyCode: requestMoney?.request?.currency,
                        siteCurrencyCode: siteCurrencyCode,
                        siteCurrencyDecimals: siteCurrencyDecimals,
                        isCrypto: requestMoney?.request?.is_crypto,
                      })
                    )}{" "}
                    {requestMoney?.request?.currency}
                  </p>
                </div>
              </div>
            </div>

            <button
              onClick={resetSteps}
              className="primary-button w-full mt-[40px]"
            >
              {t("buttonText.requestMoneyAgain")}
            </button>
            <div className="mt-4">
              <HomeButton isFullWidth={true} />
            </div>
          </div>
        )}
      </div>

      <VerifyPasscodeModal
        isOpen={requestMoneyModal}
        onClose={() => setRequestMoneyModal(false)}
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

export default RequestMoney;
