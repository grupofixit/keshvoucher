"use client";
import pendingImage from "@/assets/dashboard/status/pending-image.svg";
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
  const { settings } = useSettings();
  const siteCurrency = getSettingValue(settings, "site_currency");
  const siteCurrencyDecimals = getSettingValue(
    settings,
    "site_currency_decimals"
  );
  const t = useT();

  // Fetch withdraw account
  const withdrawAccountData = async () => {
    setWithdrawAccountLoading(true);
    try {
      const res = await network.get(ApiPath.withdrawAccount);
      if (res.status === "completed") {
        setWithdrawAccount(res.data.data);
      }
    } finally {
      setWithdrawAccountLoading(false);
    }
  };

  // find selected account data
  const selectedAccount = withdrawAccount?.accounts?.find(
    (a) => a.id === Number(selectWithdrawAccount)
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
        ApiPath.currencyConvert(charge, selectedAccount?.code)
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
    try {
      setLoading(true);
      const requestBody = {
        amount: selectAmount,
        withdraw_account_id: selectWithdrawAccount,
      };

      const res = await network.post(ApiPath.withdraw, requestBody);
      if (res.status === "completed") {
        toast.success("Withdraw request sent successfully!");
        setWithdrawResponse(res.data.data);
        setStep(3);
      }
    } finally {
      setLoading(false);
    }
  };

  // Validation function
  const validateStep1 = () => {
    if (!selectWithdrawAccount) {
      toast.error("Please select a account");
      return false;
    }
    if (!selectAmount || parseFloat(selectAmount) <= 0) {
      toast.error("Please enter a valid amount");
      return false;
    }
    // Validate amount range
    const minLimit = selectedAccount?.method?.min_withdraw;
    const maxLimit = selectedAccount?.method?.max_withdraw;

    if (minLimit && maxLimit) {
      const numAmount = parseFloat(selectAmount);
      const numMin = parseFloat(minLimit);
      const numMax = parseFloat(maxLimit);

      if (numAmount < numMin) {
        toast.error(
          `Amount must be at least ${minLimit} ${selectedAccount?.currency}`
        );
        return false;
      }

      if (numAmount > numMax) {
        toast.error(
          `Amount cannot exceed ${maxLimit} ${selectedAccount?.currency}`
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
                        value={selectWithdrawAccount}
                        onValueChange={(value) =>
                          setSelectWithdrawAccount(value)
                        }
                        disabled={withdrawAccountLoading}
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
                    {selectWithdrawAccount && (
                      <p className="text-agent-error text-[13px] font-semibold mt-1">
                        {t("label.minimum")}:{" "}
                        {selectedAccount.method.min_withdraw}{" "}
                        {selectedAccount.currency} | {t("label.maximum")}:{" "}
                        {selectedAccount.method.max_withdraw}{" "}
                        {selectedAccount.currency}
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
                            currencyCode: selectedAccount?.currency,
                            siteCurrencyCode: siteCurrency,
                            siteCurrencyDecimals: siteCurrencyDecimals,
                            isCrypto: selectedAccount?.method?.is_crypto,
                          })
                        )}{" "}
                        {selectedAccount?.currency}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("label.withdrawMethod")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-text">
                        {selectedAccount?.method_name}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.charge")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-error">
                        {Number(calculatedCharge).toFixed(
                          dynamicDecimals({
                            currencyCode: selectedAccount?.currency,
                            siteCurrencyCode: siteCurrency,
                            siteCurrencyDecimals: siteCurrencyDecimals,
                            isCrypto: selectedAccount?.method?.is_crypto,
                          })
                        )}{" "}
                        {selectedAccount?.currency}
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
                            currencyCode: selectedAccount?.currency,
                            siteCurrencyCode: siteCurrency,
                            siteCurrencyDecimals: siteCurrencyDecimals,
                            isCrypto: selectedAccount?.method?.is_crypto,
                          })
                        )}{" "}
                        {selectedAccount?.currency}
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
                    onClick={handleWithdrawSubmit}
                    className="group primary-button w-full"
                    disabled={loading}
                  >
                    <span className="primary-button-hover-effect"></span>
                    <span className="primary-button-text">
                      {loading ? (
                        <div className="flex items-center gap-2">
                          <Spinner />
                          {t("buttonText.withdrawing")}
                        </div>
                      ) : (
                        t("buttonText.withdraw")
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
                        src={pendingImage}
                        alt="success image"
                        width={100}
                        height={100}
                        className="w-full h-auto"
                      />
                    </div>
                    <h3 className="text-[20px] font-bold text-agent-text mb-[10px] text-center">
                      {t("title.withdrawPendingTitle")}
                    </h3>
                    <p className="text-[16px] font-medium text-agent-paragraph text-center">
                      {t("title.withdrawPendingDescription")}
                    </p>
                  </div>
                  <div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.transactionId")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-text">
                        {withdrawResponse?.transaction?.tnx}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.transactionType")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-text">
                        {withdrawResponse?.transaction?.type}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.amount")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-text">
                        {Number(withdrawResponse?.transaction?.amount).toFixed(
                          dynamicDecimals({
                            currencyCode: selectedAccount?.currency,
                            siteCurrencyCode: siteCurrency,
                            siteCurrencyDecimals: siteCurrencyDecimals,
                            isCrypto:
                              selectedAccount?.method?.is_crypto || false,
                          })
                        )}{" "}
                        {selectedAccount?.currency}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                      <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                        {t("title.charge")}
                      </h6>
                      <p className="text-[14px] sm:text-[16px] font-semibold text-agent-error">
                        {Number(withdrawResponse?.transaction?.charge).toFixed(
                          dynamicDecimals({
                            currencyCode: selectedAccount?.currency,
                            siteCurrencyCode: siteCurrency,
                            siteCurrencyDecimals: siteCurrencyDecimals,
                            isCrypto:
                              selectedAccount?.method?.is_crypto || false,
                          })
                        )}{" "}
                        {selectedAccount?.currency}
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
                        {Number(
                          withdrawResponse?.transaction?.final_amount
                        ).toFixed(
                          dynamicDecimals({
                            currencyCode: selectedAccount?.currency,
                            siteCurrencyCode: siteCurrency,
                            siteCurrencyDecimals: siteCurrencyDecimals,
                            isCrypto:
                              selectedAccount?.method?.is_crypto || false,
                          })
                        )}{" "}
                        {selectedAccount?.currency}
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
                      {t("buttonText.withdrawAgain")}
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

export default WithdrawMoney;
