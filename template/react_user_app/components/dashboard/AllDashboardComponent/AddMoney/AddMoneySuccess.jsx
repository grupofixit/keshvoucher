"use client";
import successBg from "@/assets/dashboard/bg/success-top-bg.png";
import successIcon from "@/assets/dashboard/icon/check-icon.svg";
import failedIcon from "@/assets/dashboard/icon/failed-icon.svg";
import pendingIcon from "@/assets/dashboard/icon/pending-icon.svg";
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
    Success: successIcon,
    Pending: pendingIcon,
    Failed: failedIcon,
  };

  const status = transaction?.transactions?.[0]?.status;

  // console.log("trasaction", transaction);
  const t = useT();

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
      <div className="max-w-[514px] mx-auto">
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
                  src={statusIconMap[status] || pendingIcon}
                  alt={status || "status"}
                  className="w-full h-full object-cover"
                />
              </div>
              <h5 className="text-user-text text-[24px] font-bold mt-[16px] text-center">
                {
                  {
                    Success: t("title.addMoneySuccessful"),
                    Pending: t("title.addMoneyPending"),
                    Failed: t("title.addMoneyFailed"),
                  }[status]
                }
              </h5>
            </div>
            <div className="relative z-10 mt-[30px]">
              <div className="flex items-center justify-between gap-2 py-[16px] border-b border-[rgba(45,45,45,0.10)]">
                <h6 className="text-user-paragraph text-[14px] font-semibold">
                  {t("title.transactionId")}
                </h6>
                <p className="text-user-text text-[14px] font-bold">
                  {transaction?.transactions[0]?.tnx}
                </p>
              </div>
              <div className="flex items-center justify-between gap-2 py-[16px] border-b border-[rgba(45,45,45,0.10)]">
                <h6 className="text-user-paragraph text-[14px] font-semibold">
                  {t("title.amount")}
                </h6>
                <p className="text-user-text text-[14px] font-bold">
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
              <div className="flex items-center justify-between gap-2 py-[16px] border-b border-[rgba(45,45,45,0.10)]">
                <h6 className="text-user-paragraph text-[14px] font-semibold">
                  {t("title.walletName")}
                </h6>
                <p className="text-user-text text-[14px] font-bold">
                  {transaction?.transactions[0]?.wallet_type}
                </p>
              </div>
              <div className="flex items-center justify-between gap-2 py-[16px] border-b border-[rgba(45,45,45,0.10)]">
                <h6 className="text-user-paragraph text-[14px] font-semibold">
                  {t("title.charge")}
                </h6>
                <p className="text-user-error text-[14px] font-bold">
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
              <div className="flex items-center justify-between gap-2 pt-[16px]">
                <h6 className="text-user-paragraph text-[14px] font-semibold">
                  {t("title.totalAmount")}
                </h6>
                <p className="text-user-text text-[14px] font-bold">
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

          <Link
            href="/dashboard/add-money"
            className="primary-button w-full mt-[40px]"
          >
            {t("buttonText.depositAgain")}
          </Link>
        </div>
      </div>
    </div>
  );
};

export default AddMoneySuccess;
