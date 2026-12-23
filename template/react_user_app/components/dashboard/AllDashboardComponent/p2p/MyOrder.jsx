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
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { CreatedAtFormatDate } from "@/utils/utils";
import { Icon } from "@iconify/react";
import Link from "next/link";
import { useEffect, useState } from "react";

const MyOrder = () => {
  const networkService = new NetworkService();
  const [myOrderData, setMyOrderData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [status, setStatus] = useState("");
  const [appliedSearchQuery, setAppliedSearchQuery] = useState("");
  const [copiedOrderId, setCopiedOrderId] = useState(null);
  const t = useT();

  console.log("my orders", myOrderData);

  // fetch my order data
  const fetchMyOrderData = async () => {
    setLoading(true);
    try {
      const res = await networkService.get(ApiPath.p2pMyOrders, {
        page: currentPage,
        per_page: perPage,
        order_number: appliedSearchQuery,
        status: status,
      });

      setMyOrderData(res.data.data);
      setPerPage(res.data.data.pagination.per_page);
      setLastPage(res.data.data.pagination.last_page);
      setTotal(res.data.data.pagination.total);
    } finally {
      setLoading(false);
      setHasFetched(true);
    }
  };

  // page change
  const handlePageClick = (event) => {
    const selectedPage = event.selected + 1;
    setCurrentPage(selectedPage);
  };

  // handle search
  const handleSearch = () => {
    setCurrentPage(1);
    setAppliedSearchQuery(searchQuery);
  };

  // handle copy
  const handleCopy = async (text, orderId) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = text;
        textArea.style.position = "fixed";
        textArea.style.left = "-999999px";
        textArea.style.top = "-999999px";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();

        document.execCommand("copy");

        document.body.removeChild(textArea);
      }

      setCopiedOrderId(orderId);

      setTimeout(() => {
        setCopiedOrderId(null);
      }, 3000);
    } catch (err) {
      console.error("Copy failed:", err);
    }
  };

  // effects
  useEffect(() => {
    fetchMyOrderData();
  }, [currentPage, status, appliedSearchQuery]);

  return (
    <>
      <div className="border border-user-input-border rounded-[20px] p-[20px]">
        <div className="flex justify-between items-center flex-wrap gap-4 mb-[30px]">
          <div className="filter flex flex-wrap items-center gap-[16px]">
            <div className="w-full sm:w-max">
              <input
                type="text"
                className="user-input"
                placeholder={t("p2p.searchOrderNumber")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <div className="w-full sm:w-max">
              <Select
                value={status}
                onValueChange={(value) => setStatus(value)}
              >
                <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px] text-user-text focus:outline-none focus:shadow-outline">
                  <SelectValue placeholder={t("p2p.selectStatus")} />
                </SelectTrigger>
                <SelectContent className="rounded-[16px]">
                  <SelectGroup>
                    <SelectItem value="pending_payment">
                      Pending Payment
                    </SelectItem>
                    <SelectItem value="paid">Paid</SelectItem>
                    <SelectItem value="disputed">Disputed</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="cancelled">Cancelled</SelectItem>
                    <SelectItem value="expired">Expired</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="w-full sm:w-max">
              <button
                className="group primary-button primary-button-xl w-full"
                onClick={() => handleSearch()}
              >
                <span className="primary-button-hover-effect"></span>
                <span className="primary-button-text">
                  {t("buttonText.search")}
                </span>
              </button>
            </div>
          </div>
        </div>
        <div className="max-w-full overflow-x-auto">
          <div className="common-table min-w-[1020px]">
            <div className="full-table">
              <table className="w-full whitespace-nowrap">
                <thead className="table-head">
                  <tr className="table-head-tr">
                    <th className="table-th table-th-first">{t("p2p.type")}</th>
                    <th className="table-th">{t("p2p.orderNumber")}</th>
                    <th className="table-th">{t("p2p.price")}</th>
                    <th className="table-th">{t("p2p.fiatCryptoAmount")}</th>
                    <th className="table-th">{t("p2p.counterparty")}</th>
                    <th className="table-th">{t("p2p.status")}</th>
                    <th className="table-th">{t("p2p.action")}</th>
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
                  ) : hasFetched && myOrderData?.orders?.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="py-[40px] text-center">
                        <NoDataFound message="No My Order Found" />
                      </td>
                    </tr>
                  ) : (
                    myOrderData?.orders?.map((item, index) => {
                      return (
                        <tr
                          className="table-body-tr last:!border-0"
                          key={index}
                        >
                          <td className="table-td">
                            {item?.ad_type === "sell" ? (
                              <div className="inline py-[6px] px-[12px] rounded-[6px] bg-[rgba(20,174,111,0.04)] text-user-success text-[14px] font-semibold border border-[rgba(20,174,111,0.60)]">
                                Buy {item?.ads_asset_currency}
                              </div>
                            ) : (
                              <div className="inline py-[6px] px-[12px] rounded-[6px] bg-[rgba(246,71,93,0.08)] text-user-error text-[14px] font-semibold border border-[rgba(246,71,93,0.30)]">
                                Sell {item?.ads_asset_currency}
                              </div>
                            )}
                            <div className="text-[13px] text-user-paragraph font-semibold mt-3.5">
                              <CreatedAtFormatDate
                                createdAt={item?.created_at}
                              />
                            </div>
                          </td>
                          <td className="table-td">
                            <div className="flex items-center gap-2.5">
                              <div className="text-[13px] text-user-text font-semibold">
                                {item?.order_number}
                              </div>
                              <button
                                onClick={() =>
                                  handleCopy(item?.order_number, item?.id)
                                }
                                className="cursor-pointer text-user-primary relative"
                              >
                                <Icon
                                  icon="lucide:copy"
                                  width="16"
                                  height="16"
                                />

                                {copiedOrderId === item?.id && (
                                  <div className="absolute -top-7 left-1/2 -translate-x-1/2 bg-black text-white text-[11px] px-2 py-1 rounded whitespace-nowrap">
                                    {t("p2p.copied")}
                                  </div>
                                )}
                              </button>
                            </div>
                          </td>
                          <td className="table-td">
                            <span className="text-[13px] text-user-text font-semibold">
                              {item?.price}
                            </span>
                          </td>
                          <td className="table-td">
                            <div className="text-[13px] text-user-text font-semibold mb-1">
                              {item?.fiat_amount}
                            </div>
                            <div className="text-[13px] text-user-paragraph font-semibold">
                              {item?.asset_amount}
                            </div>
                          </td>
                          <td className="table-td">
                            <div className="text-[13px] text-user-text font-semibold mb-2">
                              {item?.role?.seller?.username}
                            </div>
                            <Link
                              href={`/dashboard/p2p/p2p-trading/order-details?id=${item?.id}`}
                              className="bg-[rgba(255,93,0,0.08)] px-3 py-2.5 rounded-[11px] inline-flex items-center gap-1.5"
                            >
                              <span className="text-[12px] text-[#FF5D00] font-bold">
                                {t("p2p.chat")}
                              </span>
                              <Icon
                                icon="lucide:message-circle"
                                width="24"
                                height="24"
                                className="text-[#FF5D00] h-4 w-4"
                              />
                            </Link>
                          </td>
                          <td className="table-td">
                            <Badge status={item?.status} />
                          </td>
                          <td className="table-td">
                            <div className="flex gap-3">
                              <Link
                                href={`/dashboard/p2p/p2p-trading/order-details?id=${item?.id}`}
                                className="view-details-button"
                              >
                                {t("buttonText.view")}
                              </Link>
                            </div>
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
      {myOrderData?.orders?.length > 0 && (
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

export default MyOrder;
