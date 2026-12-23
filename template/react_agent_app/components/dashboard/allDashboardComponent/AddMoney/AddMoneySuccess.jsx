"use client";
import failedImage from "@/assets/dashboard/status/failed-image.svg";
import pendingImage from "@/assets/dashboard/status/pending-image.svg";
import successImage from "@/assets/dashboard/status/success-image.svg";
import line from "@/assets/dashboard/user/user-line.png";
import HomeButton from "@/components/common/HomeButton";
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { dynamicDecimals, getSettingValue } from "@/utils/utils";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

const AddMoneySuccess = () => {
  const network = new NetworkService();
  const searchParams = useSearchParams();
  const transactionId = searchParams.get("tnx");
  const [transaction, setTransaction] = useState(null);
  const { settings } = useSettings();
  const siteCurrency = getSettingValue(settings, "site_currency");
  const siteCurrencyDecimals = getSettingValue(
    settings,
    "site_currency_decimals"
  );
  const statusIconMap = {
    Success: successImage,
    Pending: pendingImage,
    Failed: failedImage,
  };

  const status = transaction?.transactions?.[0]?.status;
  const t = useT();
  // console.log("trasaction", transaction);

  const fetchTransactionData = async () => {
    try {
      const res = await network.get(ApiPath.transactions, {
        txn: transactionId,
      });

      if (res.status === "completed") {
        setTransaction(res.data.data);
      }
    } catch (error) {
      console.error(error);
    }
  };

  useEffect(() => {
    if (transactionId) {
      fetchTransactionData();
    }
  }, [transactionId]);

  return (
    <div>
      <div className="flex justify-between items-center mb-[35px]">
        <h4 className="text-[24px] font-semibold text-agent-text">
          {t("title.addMoneyStatus")}
        </h4>
      </div>
      <div className="bg-white rounded-[8px] p-[20px] sm:p-[30px]">
        <div>
          {/* Step Content */}
          <div className="max-w-[514px] mx-auto mt-[50px]">
            <div className="step-3-content text-center">
              <div className="border border-[rgba(12,3,16,0.16)] rounded-[8px] p-[16px]">
                <div className="top flex flex-col items-center mb-[40px]">
                  <div className="w-[100px] h-auto mb-[20px]">
                    <Image
                      src={statusIconMap[status] || pendingImage}
                      alt={status || "status"}
                      className="w-full h-auto object-cover"
                    />
                  </div>
                  <h3 className="text-[20px] font-bold text-agent-text mb-[10px] text-center">
                    {
                      {
                        Success: t("title.addMoneyRequestSent"),
                        Pending: t("title.addMoneyPending"),
                        Failed: t("title.addMoneyFailed"),
                      }[status]
                    }
                  </h3>
                </div>
                <div>
                  <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                    <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                      {t("title.transactionId")}
                    </h6>
                    <p className="text-[14px] sm:text-[16px] font-semibold text-agent-text">
                      {transaction?.transactions[0]?.tnx}
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                    <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                      {t("title.walletName")}
                    </h6>
                    <p className="text-[14px] sm:text-[16px] font-semibold text-agent-text">
                      {transaction?.transactions[0]?.wallet_type}
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                    <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                      {t("title.amount")}
                    </h6>
                    <p className="text-[14px] sm:text-[16px] font-semibold text-agent-primary">
                      {parseFloat(transaction?.transactions[0]?.amount).toFixed(
                        dynamicDecimals({
                          currencyCode:
                            transaction?.transactions[0]?.trx_currency_code,
                          siteCurrencyCode: siteCurrency,
                          siteCurrencyDecimals: siteCurrencyDecimals,
                          isCrypto: transaction?.transactions[0]?.is_crypto,
                        })
                      )}{" "}
                      {transaction?.transactions[0]?.trx_currency_code}
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-1.5 justify-between items-start sm:items-center mb-[20px]">
                    <h6 className="text-[14px] sm:text-[16px] font-semibold text-agent-paragraph">
                      {t("title.charge")}
                    </h6>
                    <p className="text-[14px] sm:text-[16px] font-semibold text-agent-error">
                      {parseFloat(transaction?.transactions[0]?.charge).toFixed(
                        dynamicDecimals({
                          currencyCode:
                            transaction?.transactions[0]?.trx_currency_code,
                          siteCurrencyCode: siteCurrency,
                          siteCurrencyDecimals: siteCurrencyDecimals,
                          isCrypto: transaction?.transactions[0]?.is_crypto,
                        })
                      )}{" "}
                      {transaction?.transactions[0]?.trx_currency_code}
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
                      {parseFloat(
                        transaction?.transactions[0]?.final_amount
                      ).toFixed(
                        dynamicDecimals({
                          currencyCode:
                            transaction?.transactions[0]?.trx_currency_code,
                          siteCurrencyCode: siteCurrency,
                          siteCurrencyDecimals: siteCurrencyDecimals,
                          isCrypto: transaction?.transactions[0]?.is_crypto,
                        })
                      )}{" "}
                      {transaction?.transactions[0]?.trx_currency_code}
                    </p>
                  </div>
                </div>
              </div>
              <div className="mt-[40px]">
                <Link
                  href="/dashboard/add-money"
                  className="group primary-button w-full"
                >
                  <span className="primary-button-hover-effect"></span>
                  <span className="primary-button-text">
                    {t("buttonText.addMoneyAgain")}
                  </span>
                </Link>
                <div className="mt-4">
                  <HomeButton isFullWidth={true} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AddMoneySuccess;
