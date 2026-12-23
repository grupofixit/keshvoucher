"use client";

import Badge from "@/components/common/Badge";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import NoDataFound from "@/components/common/NoDataFound";
import Pagination from "@/components/common/Pagination";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { CreatedAtFormatDate } from "@/utils/utils";
import { useEffect, useState } from "react";

const BillPaymentHistory = () => {
  const network = new NetworkService();
  const [billPaymentHistory, setBillPaymentHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const t = useT();

  // fetch bill payment history
  const fetchBillPaymentHistory = async () => {
    setLoading(true);
    try {
      const res = await network.get(ApiPath.billPaymentHistory, {
        search: searchQuery,
        page: currentPage,
        per_page: perPage,
      });
      setBillPaymentHistory(res?.data?.data);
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

  useEffect(() => {
    fetchBillPaymentHistory();
  }, [searchQuery, currentPage]);

  return (
    <div>
      <h2 className="text-[20px] font-bold text-user-text mb-5">
        Bill Payment History
      </h2>
      <div className="border border-user-input-border rounded-[20px] p-[20px]">
        <div className="max-w-full overflow-x-auto">
          <div className="common-table min-w-[1020px]">
            <div className="full-table">
              <table className="w-full whitespace-nowrap">
                <thead className="table-head">
                  <tr className="table-head-tr">
                    <th className="table-th table-th-first">Service</th>
                    <th className="table-th">Type</th>
                    <th className="table-th">Amount</th>
                    <th className="table-th">Charge</th>
                    <th className="table-th">Status</th>
                    <th className="table-th">Method</th>
                    <th className="table-th table-th-last">Created At</th>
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
                  ) : hasFetched && billPaymentHistory?.bills?.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="py-[40px] text-center">
                        <NoDataFound message="No Bill Payment History Found" />
                      </td>
                    </tr>
                  ) : (
                    billPaymentHistory?.bills?.map((bill, index) => {
                      return (
                        <tr
                          className="table-body-tr last:!border-0"
                          key={index}
                        >
                          <td className="table-td">
                            <span className="text-[13px] text-user-text font-semibold">
                              {bill?.service_name}
                            </span>
                          </td>
                          <td className="table-td">
                            <span className="text-[13px] text-user-text font-semibold">
                              {bill?.service_type}
                            </span>
                          </td>
                          <td className="table-td">
                            <span className="text-[13px] text-user-paragraph font-semibold">
                              {bill?.amount}
                            </span>
                          </td>
                          <td className="table-td">
                            <span className="text-[13px] text-user-paragraph font-semibold">
                              {bill?.charge}
                            </span>
                          </td>
                          <td className="table-td">
                            <Badge status={bill?.status} />
                          </td>
                          <td className="table-td">
                            <span className="text-[13px] text-user-paragraph font-semibold">
                              {bill?.method}
                            </span>
                          </td>
                          <td className="table-td">
                            <span className="text-[13px] text-user-paragraph font-semibold">
                              <CreatedAtFormatDate
                                createdAt={bill?.created_at}
                              />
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
      {billPaymentHistory?.bills?.length > 0 && (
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
    </div>
  );
};

export default BillPaymentHistory;
