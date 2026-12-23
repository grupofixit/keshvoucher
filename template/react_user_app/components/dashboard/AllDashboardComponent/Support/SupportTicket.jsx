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

const SupportTicket = () => {
  const network = new NetworkService();
  const [supportTickets, setSupportTickets] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [status, setStatus] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const t = useT();

  const fetchSupportTickets = async () => {
    setLoading(true);
    try {
      const res = await network.get(ApiPath.supportTicket, {
        page: currentPage,
        per_page: perPage,
        subject: searchQuery,
        status: status,
      });
      setSupportTickets(res.data.data);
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

  const handleSearch = () => {
    fetchSupportTickets();
  };

  useEffect(() => {
    fetchSupportTickets();
  }, [status, currentPage]);

  return (
    <>
      <div className="border border-user-input-border rounded-[20px] p-[20px]">
        <div className="filter-and-button flex flex-wrap justify-between gap-2.5 mb-[30px]">
          <div className="filter flex flex-wrap items-center gap-[16px]">
            <div className="w-full sm:w-max">
              <input
                type="text"
                className="user-input"
                placeholder={t("placeholder.searchMessage")}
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
                  <SelectValue placeholder={t("placeholder.selectStatus")} />
                </SelectTrigger>
                <SelectContent className="rounded-[16px]">
                  <SelectGroup>
                    <SelectItem value="open">Open</SelectItem>
                    <SelectItem value="closed">Closed</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="w-full sm:w-max">
              <button
                className="group primary-button primary-button-xl w-full"
                onClick={handleSearch}
              >
                <span className="primary-button-hover-effect"></span>
                <span className="primary-button-text">
                  {t("buttonText.search")}
                </span>
              </button>
            </div>
          </div>
          <div className="button">
            <Link
              href="/dashboard/support-ticket/create-support"
              className="group primary-button primary-button-xl"
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text flex items-center gap-[8px]">
                <Icon
                  icon="lucide:plus"
                  width="20"
                  height="20"
                  className="w-[20px] h-[20px] text-white"
                />
                {t("buttonText.createTicket")}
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
                      {t("tableHead.ticketTitle")}
                    </th>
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
                  ) : hasFetched && supportTickets?.tickets?.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="py-[40px] text-center">
                        <NoDataFound message="No Support Ticket Data Found" />
                      </td>
                    </tr>
                  ) : (
                    <>
                      {supportTickets?.tickets?.map((supportTicket) => (
                        <tr
                          className="table-body-tr last:!border-0"
                          key={supportTicket?.id}
                        >
                          <td className="table-td">
                            <div className="flex items-center gap-[10px]">
                              <div>
                                <h6 className="text-[13px] font-bold text-user-text mb-[5px]">
                                  {supportTicket?.uuid} - {supportTicket?.title}
                                </h6>
                                <p className="text-[12px] text-user-paragraph font-semibold">
                                  <CreatedAtFormatDate
                                    createdAt={supportTicket?.created_at}
                                  />
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="table-td">
                            {supportTicket?.status === "open" ? (
                              <Badge status="open" />
                            ) : (
                              <Badge status="closed" />
                            )}
                          </td>
                          <td className="table-td">
                            <div className="inline-block">
                              <Link
                                href={`/dashboard/support-ticket/${supportTicket?.uuid}/support-chat`}
                                className="view-details-button"
                              >
                                {t("buttonText.view")}
                              </Link>
                            </div>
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
      {supportTickets?.tickets?.length > 0 && (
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

export default SupportTicket;
