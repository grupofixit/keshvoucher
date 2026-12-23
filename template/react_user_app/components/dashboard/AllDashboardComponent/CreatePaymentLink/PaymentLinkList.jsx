"use client";
import Badge from "@/components/common/Badge";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import NoDataFound from "@/components/common/NoDataFound";
import Pagination from "@/components/common/Pagination";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { CreatedAtFormatDate } from "@/utils/utils";
import { Icon } from "@iconify/react";
import { useEffect, useState } from "react";

const PaymentLinkList = () => {
  const networkService = new NetworkService();
  const [paymentLinks, setPaymentLinks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [copiedIndex, setCopiedIndex] = useState(null);
  const t = useT();

  const fetchPaymentLinks = async () => {
    setLoading(true);
    try {
      const res = await networkService.get(ApiPath.paymentLinkList, {
        search: searchQuery,
        page: currentPage,
        per_page: perPage,
      });
      setPaymentLinks(res.data.data);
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

  // handle copy
  const handleCopy = async (text, index) => {
    if (!text) return;

    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }

      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex(null), 2000);
    } catch (err) {
      console.error("Copy failed:", err);
    }
  };

  useEffect(() => {
    fetchPaymentLinks();
  }, [currentPage, searchQuery]);

  return (
    <>
      <div className="border border-user-input-border rounded-[20px] p-[20px]">
        <div className="filter-and-button flex flex-wrap justify-between gap-2.5 mb-[30px]">
          <div className="filter flex flex-wrap items-center gap-[16px]">
            <div className="w-full sm:w-max">
              <div className="relative">
                <input
                  type="text"
                  className="user-input user-input-left"
                  placeholder={t("placeholder.searchNumber")}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                <div className="absolute top-[50%] translate-y-[-50%] rtl:right-[16px] ltr:left-[16px]">
                  <Icon
                    icon="lucide:search"
                    width="20"
                    height="20"
                    className="w-[18px] h-[18px] text-user-paragraph"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="max-w-full overflow-x-auto">
          <div className="common-table min-w-[1020px]">
            <div className="full-table">
              <table className="w-full whitespace-nowrap">
                <thead className="table-head">
                  <tr className="table-head-tr">
                    <th className="table-th table-th-first">
                      {t("tableHead.number")}
                    </th>
                    <th className="table-th table-th-first">
                      {t("tableHead.note")}
                    </th>
                    <th className="table-th">{t("tableHead.status")}</th>
                    <th className="table-th">{t("tableHead.createdAt")}</th>
                    <th className="table-th table-th-last">
                      {t("tableHead.copyPaymentLink")}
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
                  ) : hasFetched &&
                    paymentLinks?.payment_links?.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="py-[40px] text-center">
                        <NoDataFound message="No Gift Data Found" />
                      </td>
                    </tr>
                  ) : (
                    paymentLinks?.payment_links?.map((paymentLink, index) => {
                      return (
                        <tr
                          className="table-body-tr last:!border-0"
                          key={index}
                        >
                          <td className="table-td">
                            <span className="text-[13px] text-user-text font-semibold">
                              {paymentLink?.number}
                            </span>
                          </td>
                          <td className="table-td">
                            <span className="text-[13px] text-user-text font-semibold">
                              {paymentLink?.notes}
                            </span>
                          </td>
                          <td className="table-td">
                            {paymentLink?.is_paid === true ? (
                              <Badge status="Paid" />
                            ) : (
                              <Badge status="Unpaid" />
                            )}
                          </td>
                          <td className="table-td">
                            <span className="text-[13px] text-user-paragraph font-semibold">
                              <CreatedAtFormatDate
                                createdAt={paymentLink?.created_at}
                              />
                            </span>
                          </td>
                          <td className="table-td relative">
                            <button
                              className="copy-btn cursor-pointer"
                              onClick={() =>
                                handleCopy(paymentLink?.payment_link, index)
                              }
                            >
                              <Icon
                                icon="lucide:copy"
                                width="20"
                                height="20"
                                className={`w-[20px] h-[20px] transition-colors duration-200 ${
                                  copiedIndex === index
                                    ? "text-green-500"
                                    : "text-user-primary"
                                }`}
                              />
                            </button>
                            {copiedIndex === index && (
                              <span className="absolute top-[0px] left-0 bg-black text-white text-xs rounded-md px-2 py-1 shadow-md animate-fade-in-out">
                                {t("user.copy")}
                              </span>
                            )}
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
      {paymentLinks?.payment_links?.length > 0 && (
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

export default PaymentLinkList;
