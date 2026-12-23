"use client";

import LoadingSpinner from "@/components/common/LoadingSpinner";
import NoDataFound from "@/components/common/NoDataFound";
import Pagination from "@/components/common/Pagination";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import Link from "next/link";
import { useEffect, useState } from "react";

const PurchaseHistory = () => {
  const network = new NetworkService();
  const [purchaseHistory, setPurchaseHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const t = useT();

  // fetch purchase history
  const fetchPurchaseHistory = async () => {
    setLoading(true);
    try {
      const res = await network.get(ApiPath.giftCardPurchaseHistory, {
        search: searchQuery,
        page: currentPage,
        per_page: perPage,
      });
      setPurchaseHistory(res?.data?.data?.gift_cards || []);
      setPerPage(res?.data?.data?.meta?.per_page);
      setLastPage(res?.data?.data?.meta?.last_page);
      setTotal(res?.data?.data?.meta?.total);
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
    fetchPurchaseHistory();
  };

  // effects
  useEffect(() => {
    fetchPurchaseHistory();
  }, [currentPage]);

  return (
    <>
      <div className="border border-user-input-border rounded-[20px] p-[20px]">
        <div className="flex justify-between items-center flex-wrap gap-4 mb-[30px]">
          <div className="filter flex flex-wrap items-center gap-[16px]">
            <div className="w-full sm:w-max">
              <input
                type="text"
                className="user-input"
                placeholder={t("allGiftCards.search")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <div className="w-full sm:w-max">
              <button
                className="group primary-button primary-button-xl w-full"
                onClick={() => {
                  handleSearch();
                }}
              >
                <span className="primary-button-hover-effect"></span>
                <span className="primary-button-text">
                  {t("buttonText.search")}
                </span>
              </button>
            </div>
          </div>
          <div>
            <Link
              href="/dashboard/gift-cards"
              className="group primary-button primary-button-xl w-full"
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">
                {t("allGiftCards.giftCards")}
              </span>
            </Link>
          </div>
        </div>
        <div className="max-w-full overflow-x-auto">
          <div className="common-table min-w-[1020px]">
            <div className="full-table">
              <table className="w-full whitespace-nowrap">
                <thead className="table-head">
                  <tr className="table-head-tr">
                    <th className="table-th table-th-first">
                      {t("allGiftCards.description")}
                    </th>
                    <th className="table-th">
                      {t("allGiftCards.transactionId")}
                    </th>
                    <th className="table-th">{t("allGiftCards.senderName")}</th>
                    <th className="table-th">
                      {t("allGiftCards.recipientEmail")}
                    </th>
                    <th className="table-th">
                      {t("allGiftCards.recipientPhone")}
                    </th>
                    <th className="table-th">{t("allGiftCards.unitPrice")}</th>
                    <th className="table-th">{t("allGiftCards.quantity")}</th>
                    <th className="table-th table-th-last">
                      {t("allGiftCards.totalPrice")}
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
                  ) : hasFetched && purchaseHistory?.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="py-[40px] text-center">
                        <NoDataFound message="No Purchase History Found" />
                      </td>
                    </tr>
                  ) : (
                    purchaseHistory?.map((history, index) => {
                      return (
                        <tr
                          className="table-body-tr last:!border-0"
                          key={index}
                        >
                          <td className="table-td">
                            <div className="flex items-center gap-[10px]">
                              <div>
                                <h6 className="text-[13px] font-bold text-user-text mb-[5px]">
                                  {history?.product_name}
                                </h6>
                                <p className="text-[12px] text-user-paragraph font-semibold">
                                  {history?.created_at}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="table-td">
                            <span className="text-[13px] text-user-text font-semibold">
                              {history?.transaction_id}
                            </span>
                          </td>
                          <td className="table-td">
                            <span className="text-[13px] text-user-paragraph font-semibold">
                              {history?.sender_name}
                            </span>
                          </td>
                          <td className="table-td">
                            <span className="text-[13px] text-user-text font-semibold">
                              {history?.recipient_email}
                            </span>
                          </td>
                          <td className="table-td">
                            <span className="text-[13px] text-user-paragraph font-semibold">
                              {history?.recipient_phone_number}
                            </span>
                          </td>
                          <td className="table-td">
                            <span className="text-[13px] text-user-text font-semibold">
                              {history?.unit_price}
                            </span>
                          </td>
                          <td className="table-td">
                            <span className="text-[13px] text-user-paragraph font-semibold">
                              {history?.quantity}
                            </span>
                          </td>
                          <td className="table-td">
                            <span className="text-[13px] text-user-text font-semibold">
                              {history?.total_price}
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
      {purchaseHistory?.length > 0 && (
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

export default PurchaseHistory;
