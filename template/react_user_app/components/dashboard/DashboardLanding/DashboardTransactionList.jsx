"use client";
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
import Link from "next/link";
import { useEffect, useState } from "react";

const DashboardTransactionList = () => {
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
      setTransactions(response.data.data.transactions);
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
    <div className="flex justify-between items-center px-[16px] py-[24px] border-b border-user-border last:border-b-0 animate-pulse">
      <div className="left flex items-center gap-[10px]">
        <div className="w-[40px] h-[40px] rounded-[13px] bg-gray-200"></div>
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
    <div className="border border-user-input-border rounded-[18px]">
      <div className="flex justify-between p-[20px] border-b border-b-user-input-border">
        <h2 className="text-[18px] font-bold text-user-text">
          {t("sidebarNav.translationsHistory")}
        </h2>
        <Link
          href="/dashboard/transaction-history"
          className="h-[28px] flex items-center justify-center text-[14px] text-user-text px-[12px] rounded-[8px] border border-user-input-border hover:border-user-primary hover:bg-user-primary hover:text-white transition-colors duration-200 ease-in-out"
        >
          {t("buttonText.viewAll")}
        </Link>
      </div>

      <div>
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
                key={index}
                className="flex justify-between items-center px-[16px] py-[24px] border-b border-user-border last:border-b-0"
              >
                <div className="left flex items-center gap-[10px]">
                  <div
                    className={`icon w-[40px] h-[40px] flex items-center justify-center rounded-[13px] flex-shrink-0 ${bg}`}
                  >
                    <i
                      className={`${icon} flex justify-center items-center text-white text-[20px]`}
                    ></i>
                  </div>
                  <div>
                    <h4 className="text-[14px] font-extrabold text-user-text mb-[5px]">
                      {transaction.type}
                    </h4>
                    <p className="text-[12px] font-semibold text-user-paragraph">
                      {transaction.created_at}
                    </p>
                  </div>
                </div>
                <div className="right">
                  <p className="text-[14px] font-bold">
                    <span
                      className={
                        transaction.is_plus
                          ? "text-user-success"
                          : "text-user-error"
                      }
                    >
                      {transaction.is_plus ? "+" : "-"}
                    </span>
                    <span
                      className={
                        transaction.is_plus
                          ? "text-user-success"
                          : "text-user-error"
                      }
                    >
                      {Number(transaction.amount.replace(/,/g, "")).toFixed(
                        dynamicDecimals({
                          currencyCode: transaction.trx_currency,
                          siteCurrencyCode: siteCurrency,
                          siteCurrencyDecimals: siteCurrencyDecimals,
                          isCrypto: transaction?.is_crypto,
                        })
                      )}{" "}
                      {transaction.trx_currency_code}
                    </span>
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

export default DashboardTransactionList;
