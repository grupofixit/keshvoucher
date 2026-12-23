"use client";
import Badge from "@/components/common/Badge";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import NoDataFound from "@/components/common/NoDataFound";
import Pagination from "@/components/common/Pagination";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { getSettingValue, getUserTransactionIcon } from "@/utils/utils";
import { Icon } from "@iconify/react";
import { useEffect, useState } from "react";

const TransactionHistory = () => {
  const networkService = new NetworkService();
  const [transactions, setTransactions] = useState([]);
  const [transactionsTypes, setTransactionsTypes] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);
  const { settings } = useSettings();
  const [exportLoading, setExportLoading] = useState(false);
  const siteCurrency = getSettingValue(settings, "site_currency");
  const siteCurrencyDecimals = getSettingValue(
    settings,
    "site_currency_decimals",
  );
  const t = useT();

  // Fetch Transactions
  const fetchResTransactionsData = async () => {
    try {
      setLoading(true);
      const response = await networkService.get(ApiPath.transactions, {
        page: currentPage,
        per_page: perPage,
        txn: searchQuery,
        status: status,
        type: type === "all" ? "" : type,
      });
      setTransactions(response.data.data.transactions);
      setPerPage(response.data.data.meta.per_page);
      setLastPage(response.data.data.meta.last_page);
      setTotal(response.data.data.meta.total);
    } finally {
      setLoading(false);
      setHasFetched(true);
    }
  };

  //fetch transactions types
  const fetchTransactionsTypes = async () => {
    try {
      const response = await networkService.get(ApiPath.transactionsTypes);
      setTransactionsTypes(response.data.data.user_types);
    } finally {
    }
  };

  //export csv
  const exportCSV = async () => {
    setExportLoading(true);
    try {
      const response = await networkService.get(ApiPath.transactions, {
        page: currentPage,
        per_page: perPage,
        txn: searchQuery,
        type: type === "all" ? "" : type,
        status: status === "all" ? "" : status,
        export: true,
      });

      if (response.status === "completed") {
        const url = window.URL.createObjectURL(
          new Blob([response.data], {
            type: "text/csv",
          }),
        );
        const link = document.createElement("a");
        link.href = url;
        link.setAttribute("download", "transactions.csv");
        document.body.appendChild(link);
        link.click();
      }
    } finally {
      setExportLoading(false);
    }
  };

  // page change
  const handlePageClick = (event) => {
    const selectedPage = event.selected + 1;
    setCurrentPage(selectedPage);
  };

  useEffect(() => {
    fetchResTransactionsData();
  }, [currentPage, type, status]);

  useEffect(() => {
    fetchTransactionsTypes();
  }, []);

  return (
    <>
      <div>
        <div className="flex flex-wrap gap-2 justify-between items-center mb-[35px]">
          <h4 className="text-[24px] font-semibold text-agent-text">
            {t("title.transactions")}
          </h4>
        </div>
        <div className="bg-white rounded-[8px]">
          <div className="filter-and-button flex justify-between flex-wrap gap-2.5 pb-[20px] mb-[20px] border-b border-[rgba(12,3,16,0.10)] p-[20px]">
            <div className="filter flex items-center gap-[16px]">
              <div className="w-full sm:w-4xl">
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
                  <div className="w-full sm:w-max">
                    <input
                      type="text"
                      className="user-input !h-[40px]"
                      placeholder={t("placeholder.transactionId")}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>
                  <div className="w-full sm:w-max">
                    <Select
                      value={type}
                      onValueChange={(value) => setType(value)}
                    >
                      <SelectTrigger className="w-full !h-[40px] border border-[rgba(12,3,16,0.2)] rounded-[30px] text-agent-text">
                        <SelectValue
                          placeholder={t("placeholder.selectType")}
                        />
                      </SelectTrigger>
                      <SelectContent className="rounded-[16px]">
                        <SelectGroup>
                          <SelectItem value="all">All</SelectItem>
                          {transactionsTypes.map((type) => {
                            return (
                              <SelectItem key={type.name} value={type.value}>
                                {type.name}
                              </SelectItem>
                            );
                          })}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="w-full sm:w-max">
                    <Select
                      value={status}
                      onValueChange={(value) => setStatus(value)}
                    >
                      <SelectTrigger className="w-full !h-[40px] border border-[rgba(12,3,16,0.2)] rounded-[30px] text-agent-text">
                        <SelectValue
                          placeholder={t("placeholder.selectStatus")}
                        />
                      </SelectTrigger>

                      <SelectContent className="rounded-[16px]">
                        <SelectGroup>
                          <SelectItem value="success">Success</SelectItem>
                          <SelectItem value="pending">Pending</SelectItem>
                          <SelectItem value="Failed">Failed</SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="w-full sm:w-max">
                    <button
                      className="group primary-button primary-button-md w-full"
                      onClick={() => {
                        setCurrentPage(1);
                        fetchResTransactionsData();
                      }}
                    >
                      <span className="primary-button-hover-effect"></span>
                      <span className="primary-button-text">
                        {t("buttonText.search")}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
            <div>
              <button
                className="group primary-button primary-button-md w-full"
                onClick={() => exportCSV()}
                disabled={exportLoading}
              >
                <span className="primary-button-hover-effect"></span>
                <span className="primary-button-text">
                  {exportLoading ? (
                    <div className="flex items-center gap-2">
                      <Spinner />
                      {t("buttonText.exporting")}
                    </div>
                  ) : (
                    t("buttonText.exportCsv")
                  )}
                </span>
              </button>
            </div>
          </div>
          <div className="max-w-full overflow-x-auto px-[20px] pb-[20px]">
            <div className="common-table min-w-[1020px]">
              <div className="full-table">
                <table className="w-full whitespace-nowrap">
                  <thead className="table-head">
                    <tr className="table-head-tr">
                      <th className="table-th">{t("tableHead.description")}</th>
                      <th className="table-th">
                        {t("tableHead.transactionId")}
                      </th>
                      <th className="table-th">{t("tableHead.type")}</th>
                      <th className="table-th">{t("tableHead.amount")}</th>
                      <th className="table-th">{t("tableHead.charge")}</th>
                      <th className="table-th">{t("tableHead.status")}</th>
                      <th className="table-th">{t("tableHead.method")}</th>
                    </tr>
                  </thead>

                  <tbody className="table-body">
                    {loading ? (
                      <tr>
                        <td colSpan="7" className="text-center pt-5">
                          <div className="flex justify-center items-center">
                            <LoadingSpinner />
                          </div>
                        </td>
                      </tr>
                    ) : hasFetched && transactions.length === 0 ? (
                      <tr>
                        <td colSpan="7" className="py-[40px] text-center">
                          <NoDataFound message="No Transactions Found" />
                        </td>
                      </tr>
                    ) : (
                      transactions.map((transaction, index) => {
                        const { icon, bg } = getUserTransactionIcon(
                          transaction.type,
                        );
                        return (
                          <tr
                            className="table-body-tr last:!border-0"
                            key={index}
                          >
                            <td className="table-td">
                              <div className="flex items-center gap-[10px]">
                                <div
                                  className={`icon w-[40px] h-[40px] flex items-center justify-center rounded-[13px] flex-shrink-0 ${bg}`}
                                >
                                  <i
                                    className={`${icon} flex justify-center items-center text-agent-text text-[20px]`}
                                  ></i>
                                </div>
                                <div>
                                  <h6 className="text-[13px] font-bold text-agent-text mb-[5px]">
                                    {transaction.description}
                                  </h6>
                                  <p className="text-[12px] text-agent-paragraph font-semibold">
                                    {transaction.created_at}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="table-td">
                              <span className="text-[13px] text-agent-paragraph font-semibold">
                                {transaction.tnx}
                              </span>
                            </td>
                            <td className="table-td">
                              <span className="text-[13px] text-agent-paragraph font-semibold">
                                {transaction.type}
                              </span>
                            </td>
                            <td className="table-td">
                              <div className="flex items-center gap-[5px]">
                                <Icon
                                  icon={
                                    transaction.is_plus
                                      ? "lucide:arrow-up"
                                      : "lucide:arrow-down"
                                  }
                                  width="20"
                                  height="20"
                                  className={`w-[20px] h-[20px] ${
                                    transaction.is_plus
                                      ? "text-agent-success"
                                      : "text-agent-error"
                                  }`}
                                />
                                <span className="block text-[13px] text-agent-paragraph font-semibold">
                                  {transaction.is_plus ? "+" : "-"}
                                  {transaction.amount}{" "}
                                  {transaction.trx_currency_code}
                                </span>
                              </div>
                            </td>
                            <td className="table-td">
                              <div className="flex items-center gap-[5px]">
                                <Icon
                                  icon="lucide:arrow-down"
                                  width="24"
                                  height="24"
                                  className="text-agent-error w-[20px] h-[20px]"
                                />
                                <span className="block text-[13px] text-agent-paragraph font-semibold">
                                  -{transaction.charge}{" "}
                                  {transaction.trx_currency_code}
                                </span>
                              </div>
                            </td>
                            <td className="table-td">
                              <Badge status={transaction.status} />
                            </td>
                            <td className="table-td">
                              <span className="text-[13px] text-agent-paragraph font-semibold">
                                {transaction.method}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
      {transactions.length > 0 && (
        <div className="mt-[30px]">
          <Pagination
            lastPage={lastPage}
            handlePageClick={handlePageClick}
            currentPage={currentPage}
            perPage={perPage}
            total={total}
          />
        </div>
      )}
    </>
  );
};

export default TransactionHistory;
