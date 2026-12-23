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
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import {
  CreatedAtFormatDate,
  dynamicDecimals,
  formatLocalDate,
  getSettingValue,
} from "@/utils/utils";
import { Icon } from "@iconify/react";
import { useEffect, useState } from "react";
import Flatpickr from "react-flatpickr";
import { toast } from "react-toastify";

const ReceivedRequest = () => {
  const networkService = new NetworkService();
  const [receivedData, setReceivedData] = useState();
  const [loading, setLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  // console.log("start date and end date", startDate, endDate);
  const { settings } = useSettings();
  const siteCurrency = getSettingValue(settings, "site_currency");
  const siteCurrencyDecimals = getSettingValue(
    settings,
    "site_currency_decimals"
  );
  const t = useT();

  // Fetch receive request
  const fetchReceiveRequest = async () => {
    try {
      setLoading(true);
      const res = await networkService.get(ApiPath.requestMoneyReceived, {
        type: "received",
        page: currentPage,
        per_page: perPage,
        status: status,
        date_from: startDate,
        date_to: endDate,
      });
      setReceivedData(res.data.data);
      setPerPage(res.data.data.pagination.per_page);
      setLastPage(res.data.data.pagination.last_page);
      setTotal(res.data.data.pagination.total);
    } finally {
      setLoading(false);
      setHasFetched(true);
    }
  };

  // Handle Accept / Reject
  const handleAcceptReject = async (id, action) => {
    try {
      const res = await networkService.post(
        ApiPath.requestMoneyResID(id),
        {},
        { action: action }
      );
      toast.success(res.data.message);

      fetchReceiveRequest();
    } finally {
    }
  };

  // page change
  const handlePageClick = (event) => {
    const selectedPage = event.selected + 1;
    setCurrentPage(selectedPage);
  };

  useEffect(() => {
    fetchReceiveRequest();
  }, [currentPage, status, startDate, endDate]);

  return (
    <>
      <div className="border border-user-input-border rounded-[20px] p-[20px]">
        <div className="filter flex flex-wrap items-center gap-[16px] mb-[30px]">
          <div className="w-full sm:w-max">
            <Flatpickr
              className="border-2 border-user-input-border rounded-[16px] px-3 h-[48px] text-sm focus:outline-none focus:ring-1 focus:ring-transparent focus:border-user-primary w-full sm:w-max"
              placeholder={t("placeholder.selectDateRange")}
              options={{
                mode: "range",
                dateFormat: "Y-m-d",
                closeOnSelect: false,
              }}
              onChange={(selectedDates) => {
                if (selectedDates.length === 2) {
                  const [start, end] = selectedDates;
                  setStartDate(formatLocalDate(start));
                  setEndDate(formatLocalDate(end));
                }
              }}
            />
          </div>
          <div className="w-full sm:w-max">
            <Select value={status} onValueChange={(value) => setStatus(value)}>
              <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px] text-user-text focus:outline-none focus:shadow-outline">
                <SelectValue placeholder={t("placeholder.selectStatus")} />
              </SelectTrigger>
              <SelectContent className="rounded-[16px]">
                <SelectGroup>
                  <SelectItem value="success">Success</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
          <div className="w-full sm:w-max">
            <button
              className="group primary-button primary-button-xl w-full"
              onClick={() => {
                setCurrentPage(1);
                fetchReceiveRequest();
              }}
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">
                {t("buttonText.search")}
              </span>
            </button>
          </div>
        </div>
        <div className="max-w-full overflow-x-auto">
          <div className="common-table min-w-[1020px]">
            <div className="full-table">
              <table className="w-full whitespace-nowrap">
                <thead className="table-head">
                  <tr className="table-head-tr">
                    <th className="table-th table-th-first">
                      {t("tableHead.description")}
                    </th>
                    <th className="table-th">{t("tableHead.currency")}</th>
                    <th className="table-th">{t("tableHead.amount")}</th>
                    <th className="table-th">{t("tableHead.charge")}</th>
                    <th className="table-th">{t("tableHead.finalAmount")}</th>
                    <th className="table-th">{t("tableHead.status")}</th>
                    <th className="table-th table-th-last">
                      {t("tableHead.action")}
                    </th>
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
                  ) : hasFetched && receivedData?.requests?.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="py-[40px] text-center">
                        <NoDataFound message="No Received Request Found" />
                      </td>
                    </tr>
                  ) : (
                    <>
                      {receivedData?.requests.map((item) => (
                        <tr
                          className="table-body-tr last:!border-0"
                          key={item.id}
                        >
                          <td className="table-td">
                            <div className="flex items-center gap-[10px]">
                              <div>
                                <h6 className="text-[13px] font-bold text-user-text mb-[5px]">
                                  {item.requester?.name}
                                </h6>
                                <p className="text-[12px] text-user-paragraph font-semibold">
                                  <CreatedAtFormatDate
                                    createdAt={item?.created_at}
                                  />
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="table-td">
                            <span className="text-[13px] text-user-text font-semibold">
                              {item?.currency}
                            </span>
                          </td>
                          <td className="table-td">
                            <div className="flex items-center gap-[5px]">
                              <Icon
                                icon="lucide:arrow-up"
                                width="20"
                                height="20"
                                className={`w-[20px] h-[20px] text-user-success`}
                              />
                              <span className="block text-[13px] text-user-text font-semibold">
                                +
                                {Number(item?.amount).toFixed(
                                  dynamicDecimals({
                                    currencyCode: item?.currency,
                                    siteCurrencyCode: siteCurrency,
                                    siteCurrencyDecimals: siteCurrencyDecimals,
                                    isCrypto: item?.is_crypto,
                                  })
                                )}{" "}
                                {item?.currency}
                              </span>
                            </div>
                          </td>
                          <td className="table-td">
                            <div className="flex items-center gap-[5px]">
                              <Icon
                                icon="lucide:arrow-down"
                                width="20"
                                height="20"
                                className="w-[20px] h-[20px] text-user-error"
                              />
                              <span className="block text-[13px] text-user-paragraph font-semibold">
                                -
                                {Number(item?.charge).toFixed(
                                  dynamicDecimals({
                                    currencyCode: item?.currency,
                                    siteCurrencyCode: siteCurrency,
                                    siteCurrencyDecimals: siteCurrencyDecimals,
                                    isCrypto: item?.is_crypto,
                                  })
                                )}{" "}
                                {item.currency}
                              </span>
                            </div>
                          </td>
                          <td className="table-td">
                            <div className="flex items-center gap-[5px]">
                              <Icon
                                icon="lucide:arrow-up"
                                width="20"
                                height="20"
                                className="w-[20px] h-[20px] text-user-success"
                              />
                              <span className="block text-[13px] text-user-paragraph font-semibold">
                                +
                                {Number(item?.final_amount).toFixed(
                                  dynamicDecimals({
                                    currencyCode: item?.currency,
                                    siteCurrencyCode: siteCurrency,
                                    siteCurrencyDecimals: siteCurrencyDecimals,
                                    isCrypto: item?.is_crypto,
                                  })
                                )}{" "}
                                {item.currency}
                              </span>
                            </div>
                          </td>
                          <td className="table-td">
                            <Badge status={item?.status} />
                          </td>
                          <td className="table-td">
                            {item?.can_action ? (
                              <div className="flex items-center gap-[10px]">
                                <button
                                  type="button"
                                  className="decline-button"
                                  onClick={() =>
                                    handleAcceptReject(item?.id, "reject")
                                  }
                                >
                                  Decline
                                </button>
                                <button
                                  type="button"
                                  className="accept-button"
                                  onClick={() =>
                                    handleAcceptReject(item?.id, "accept")
                                  }
                                >
                                  Accept
                                </button>
                              </div>
                            ) : (
                              <div>--</div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
      {receivedData?.requests?.length > 0 && (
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

export default ReceivedRequest;
