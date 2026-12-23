"use client";
import line from "@/assets/dashboard/user/user-line.png";
import NoDataFound from "@/components/common/NoDataFound";
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import {
  dynamicDecimals,
  getSettingValue,
  getUserTransactionIcon,
} from "@/utils/utils";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";

const RecentTransaction = () => {
  const networkService = new NetworkService();
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);
  const { settings } = useSettings();
  const siteCurrency = getSettingValue(settings, "site_currency");
  const siteCurrencyDecimals = getSettingValue(
    settings,
    "site_currency_decimals"
  );
  const t = useT();

  // Fetch Transactions
  const fetchResTransactionsData = async () => {
    try {
      setLoading(true);
      const response = await networkService.get(ApiPath.transactions);
      setTransactions(response?.data?.data?.transactions);
    } finally {
      setLoading(false);
      setHasFetched(true);
    }
  };

  useEffect(() => {
    fetchResTransactionsData();
  }, []);

  // Skeleton Card
  const SkeletonCard = () => (
    <div className="flex justify-between items-center p-[16px] border border-[rgba(12,3,16,0.10)] rounded-[8px] animate-pulse">
      <div className="left flex items-center gap-[10px]">
        <div className="w-[40px] h-[40px] rounded-[30px] bg-gray-200"></div>
        <div className="space-y-2">
          <div className="h-[14px] w-[120px] bg-gray-200 rounded"></div>
          <div className="h-[10px] w-[80px] bg-gray-200 rounded"></div>
        </div>
      </div>
      <div className="right">
        <div className="h-[14px] w-[50px] bg-gray-200 rounded"></div>
      </div>
    </div>
  );

  return (
    <div className="bg-white rounded-[8px] p-[20px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-[18px] font-bold text-agent-text">
          {t("title.recentTransactions")}
        </h4>
        <Link
          href="/dashboard/transactions"
          className="text-[14px] font-semibold text-agent-primary"
        >
          {t("buttonText.viewAll")}
        </Link>
      </div>
      <div className="line my-[16px]">
        <Image
          src={line}
          alt="line"
          width={100}
          height={100}
          className="w-full h-[2px]"
        />
      </div>
      <div className="space-y-[15px]">
        {loading ? (
          Array.from({ length: 5 }).map((_, i) => <SkeletonCard key={i} />)
        ) : hasFetched && transactions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-[40px] text-center">
            <NoDataFound message="No transactions found" />
          </div>
        ) : (
          transactions.slice(0, 5).map((transaction, index) => {
            const { icon, bg } = getUserTransactionIcon(transaction.type);

            return (
              <div
                className="flex justify-between items-center p-[16px] border border-[rgba(12,3,16,0.10)] rounded-[8px]"
                key={index}
              >
                <div className="left flex items-center gap-[10px]">
                  <div
                    className={`icon w-[40px] h-[40px] flex items-center justify-center rounded-full flex-shrink-0 ${bg}`}
                  >
                    <i
                      className={`${icon} flex justify-center items-center text-agent-text text-[17px]`}
                    ></i>
                  </div>
                  <div>
                    <h4 className="text-[14px] font-bold text-agent-text mb-[5px]">
                      {transaction.type}
                    </h4>
                    <p className="text-[12px] font-medium text-agent-paragraph">
                      {transaction.created_at}
                      <span>
                        <i className="fi fi-ts-home text-red-500"></i>
                      </span>
                    </p>
                  </div>
                </div>
                <div className="right">
                  <p className="text-[14px] font-bold text-agent-text">
                    {Number(transaction.amount.replace(/,/g, "")).toFixed(
                      dynamicDecimals({
                        currencyCode: transaction.trx_currency,
                        siteCurrencyCode: siteCurrency,
                        siteCurrencyDecimals: siteCurrencyDecimals,
                        isCrypto: transaction?.is_crypto,
                      })
                    )}{" "}
                    {transaction.trx_currency_code}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default RecentTransaction;
