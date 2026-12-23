"use client";
import successBg from "@/assets/dashboard/bg/success-top-bg.png";
import pendingIcon from "@/assets/dashboard/icon/pending-icon.svg";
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
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";

const WithdrawMoney = () => {
  const network = new NetworkService();
  const [withdrawAccount, setWithdrawAccount] = useState([]);
  const [withdrawAccountLoading, setWithdrawAccountLoading] = useState(false);
  const [selectWithdrawAccount, setSelectWithdrawAccount] = useState("");
  const [selectAmount, setSelectAmount] = useState("");
  const [calculatedCharge, setCalculatedCharge] = useState(0);
  const [totalAmount, setTotalAmount] = useState(0);
  const [withdrawResponse, setWithdrawResponse] = useState(null);
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(1);
  const [withdrawModal, setWithdrawModal] = useState(false);
  const [passcode, setPasscode] = useState("");
  const [passcodeVerifyLoading, setPasscodeVerifyLoading] = useState(false);
  const { settings } = useSettings();
  const { user } = useUser();
  const siteCurrency = getSettingValue(settings, "site_currency");
  const siteCurrencyDecimals = getSettingValue(
    settings,
    "site_currency_decimals",
  );
  const siteWithdrawPasscodeStatus = getSettingValue(
    settings,
    "withdraw_passcode_status",
  );
  const searchParams = useSearchParams();
  const walletId = searchParams.get("walletId");
  const t = useT();

  // Fetch withdraw account
  const withdrawAccountData = async () => {
    setWithdrawAccountLoading(true);
    try {
      const res = await network.get(ApiPath.withdrawAccount, {
        wallet_id: walletId == 0 ? "default" : walletId,
      });
      if (res.status === "completed") {
        setWithdrawAccount(res.data.data);
      }
    } finally {
      setWithdrawAccountLoading(false);
    }
  };

  // find selected account data
  const selectedAccount = withdrawAccount?.accounts?.find(
    (a) => a.id === Number(selectWithdrawAccount),
  );

  const reviewCalculate = async () => {
    const baseAmount = parseFloat(selectAmount);
    let chargeValue = 0;
    if (selectedAccount?.method?.charge_type?.toLowerCase() === "percentage") {
      chargeValue =
        (baseAmount * parseFloat(selectedAccount.method.charge)) / 100;
      const total = baseAmount + chargeValue;
      setCalculatedCharge(chargeValue);
      setTotalAmount(total);
    } else if (
      selectedAccount?.method?.charge_type?.toLowerCase() === "fixed"
    ) {
      await convertFixedAmount(selectedAccount.method.charge, baseAmount);
    } else {
      toast.error("Something went wrong, please try again.");
    }
  };

  // if fixed amount
  const convertFixedAmount = async (charge, amount) => {
    try {
      const res = await network.globalGet(
        ApiPath.currencyConvert(charge, selectedAccount?.code),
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

  //handle withdraw
  const handleWithdrawSubmit = async () => {
    setLoading(true);
    try {
      const requestBody = {
        amount: selectAmount,
        withdraw_account_id: selectWithdrawAccount,
      };

      const res = await network.post(ApiPath.withdraw, requestBody);
      if (res.status === "completed") {
        toast.success("Withdraw request sent successfully!");
        setWithdrawResponse(res.data.data);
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
        handleWithdrawSubmit();
        setWithdrawModal(false);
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
    setSelectWithdrawAccount("");
    setSelectAmount("");
    setCalculatedCharge(0);
    setTotalAmount(0);
    setWithdrawResponse(null);
  };

  // Effects
  useEffect(() => {
    withdrawAccountData();
  }, []);

  useEffect(() => {
    if (selectWithdrawAccount && selectAmount) {
      reviewCalculate();
    }
  }, [selectWithdrawAccount, selectAmount]);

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
            {/* Wallet */}
            <div className="col-span-12">
              <label className="user-label">
                {t("label.withdrawAccount")}{" "}
                <span className="text-red-500">*</span>
              </label>
              <Select
                value={selectWithdrawAccount}
                onValueChange={(value) => setSelectWithdrawAccount(value)}
                disabled={withdrawAccountLoading}
              >
                <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px] text-user-text">
                  <SelectValue
                    placeholder={
                      withdrawAccountLoading
                        ? t("placeholder.loadingWithdrawAccount")
                        : t("placeholder.selectWithdrawAccount")
                    }
                  />
                </SelectTrigger>
                <SelectContent className="rounded-[16px]">
                  <SelectGroup>
                    <SelectLabel>
                      {t("placeholder.availableWithdrawAccount")}
                    </SelectLabel>
                    {withdrawAccount?.accounts?.map((account) => (
                      <SelectItem key={account.id} value={account.id}>
                        {account.method_name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              {withdrawAccount?.accounts?.length === 0 && (
                <p className="text-red-500 text-[13px] font-medium mt-1">
                  {t("placeholder.noWithdrawAccountFound")}
                </p>
              )}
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
              {selectWithdrawAccount && (
                <p className="text-red-500 text-[13px] font-medium mt-1">
                  {t("label.minimum")}: {selectedAccount.method.min_withdraw}{" "}
                  {selectedAccount.currency} | {t("label.maximum")}:{" "}
                  {selectedAccount.method.max_withdraw}{" "}
                  {selectedAccount.currency}
                </p>
              )}
            </div>
            {selectWithdrawAccount && selectAmount && (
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
                            currencyCode: selectedAccount?.currency,
                            siteCurrencyCode: siteCurrency,
                            siteCurrencyDecimals: siteCurrencyDecimals,
                            isCrypto: selectedAccount?.method?.is_crypto,
                          }),
                        )}{" "}
                        {selectedAccount?.currency}
                      </p>
                    </div>
                    <div className="flex justify-between items-center">
                      <h6 className="text-user-paragraph text-[14px] font-medium">
                        {t("title.methodName")}
                      </h6>
                      <p className="text-user-text text-[14px] font-bold">
                        {selectedAccount?.method_name}
                      </p>
                    </div>
                    <div className="flex justify-between items-center">
                      <h6 className="text-user-paragraph text-[14px] font-medium">
                        {t("title.charge")}
                      </h6>
                      <p className="text-user-text text-[14px] font-bold">
                        {Number(calculatedCharge).toFixed(
                          dynamicDecimals({
                            currencyCode: selectedAccount?.currency,
                            siteCurrencyCode: siteCurrency,
                            siteCurrencyDecimals: siteCurrencyDecimals,
                            isCrypto: selectedAccount?.method?.is_crypto,
                          }),
                        )}{" "}
                        {selectedAccount?.currency}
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
                          currencyCode: selectedAccount?.currency,
                          siteCurrencyCode: siteCurrency,
                          siteCurrencyDecimals: siteCurrencyDecimals,
                          isCrypto: selectedAccount?.method?.is_crypto,
                        }),
                      )}{" "}
                      {selectedAccount?.currency}
                    </p>
                  </div>
                </div>
              </div>
            )}
            <div className="col-span-12">
              <button
                onClick={() => {
                  if (
                    siteWithdrawPasscodeStatus === "1" &&
                    user?.passcode !== "0"
                  ) {
                    setWithdrawModal(true);
                    return;
                  }
                  handleWithdrawSubmit();
                }}
                className="group primary-button w-full"
                disabled={loading}
              >
                <span className="primary-button-hover-effect"></span>
                <span className="primary-button-text">
                  {loading ? (
                    <div className="flex items-center gap-2">
                      <Spinner />
                      {t("buttonText.processing")}
                    </div>
                  ) : (
                    t("buttonText.withdrawNow")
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
                  {t("title.withdrawSuccess")}
                </h5>
              </div>
              <div className="relative z-10 mt-[30px]">
                <div className="flex items-center justify-between gap-2 py-[16px] border-b border-[rgba(45,45,45,0.10)]">
                  <h6 className="text-user-paragraph text-[14px] font-semibold">
                    {t("title.transactionId")}
                  </h6>
                  <p className="text-user-text text-[14px] font-bold">
                    {withdrawResponse?.transaction?.tnx}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 py-[16px] border-b border-[rgba(45,45,45,0.10)]">
                  <h6 className="text-user-paragraph text-[14px] font-semibold">
                    {t("title.amount")}
                  </h6>
                  <p className="text-user-text text-[14px] font-bold">
                    {Number(withdrawResponse?.transaction?.amount).toFixed(
                      dynamicDecimals({
                        currencyCode: selectedAccount?.currency,
                        siteCurrencyCode: siteCurrency,
                        siteCurrencyDecimals: siteCurrencyDecimals,
                        isCrypto: selectedAccount?.method?.is_crypto || false,
                      }),
                    )}{" "}
                    {selectedAccount?.currency}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 py-[16px] border-b border-[rgba(45,45,45,0.10)]">
                  <h6 className="text-user-paragraph text-[14px] font-semibold">
                    {t("title.transactionType")}
                  </h6>
                  <p className="text-user-text text-[14px] font-bold">
                    {withdrawResponse?.transaction?.type}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 py-[16px] border-b border-[rgba(45,45,45,0.10)]">
                  <h6 className="text-user-paragraph text-[14px] font-semibold">
                    {t("title.charge")}
                  </h6>
                  <p className="text-user-error text-[14px] font-bold">
                    {Number(withdrawResponse?.transaction?.charge).toFixed(
                      dynamicDecimals({
                        currencyCode: selectedAccount?.currency,
                        siteCurrencyCode: siteCurrency,
                        siteCurrencyDecimals: siteCurrencyDecimals,
                        isCrypto: selectedAccount?.method?.is_crypto || false,
                      }),
                    )}{" "}
                    {selectedAccount?.currency}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 pt-[16px]">
                  <h6 className="text-user-paragraph text-[14px] font-semibold">
                    {t("title.totalAmount")}
                  </h6>
                  <p className="text-user-text text-[14px] font-bold">
                    {Number(
                      withdrawResponse?.transaction?.final_amount,
                    ).toFixed(
                      dynamicDecimals({
                        currencyCode: selectedAccount?.currency,
                        siteCurrencyCode: siteCurrency,
                        siteCurrencyDecimals: siteCurrencyDecimals,
                        isCrypto: selectedAccount?.method?.is_crypto || false,
                      }),
                    )}{" "}
                    {selectedAccount?.currency}
                  </p>
                </div>
              </div>
            </div>

            <button
              onClick={resetSteps}
              className="primary-button w-full mt-[40px]"
            >
              {t("buttonText.withdrawAgain")}
            </button>
            <div className="mt-4">
              <HomeButton isFullWidth={true} />
            </div>
          </div>
        )}
      </div>

      <VerifyPasscodeModal
        isOpen={withdrawModal}
        onClose={() => setWithdrawModal(false)}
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

export default WithdrawMoney;
