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
import Image from "next/image";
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
      <div>
        <div className="flex flex-wrap gap-2 justify-between items-center mb-[35px]">
          <h4 className="text-[24px] font-semibold text-agent-text">
            {t("title.supportTickets")}
          </h4>
          <div>
            <Link
              href="/dashboard/support-tickets/create-support"
              className="primary-button-3"
            >
              <Icon icon="hugeicons:add-01" width="24" height="24" />
              {t("buttonText.createTicket")}
            </Link>
          </div>
        </div>
        <div className="bg-white rounded-[8px]">
          <div className="filter-and-button gap-2.5 pb-[20px] mb-[20px] border-b border-[rgba(12,3,16,0.10)] p-[20px]">
            <div className="filter flex items-center gap-[16px]">
              <div className="w-full sm:w-lg">
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
                  <input
                    type="text"
                    className="user-input user-input-4"
                    placeholder={t("placeholder.searchMessage")}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  <div className="w-full sm:w-sm">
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
                          <SelectItem value="open">Open</SelectItem>
                          <SelectItem value="closed">Closed</SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>
                  <button
                    className="group primary-button primary-button-md w-full sm:w-1/2"
                    onClick={handleSearch}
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
          <div className="mt-[6px] mb-[20px]">
            {loading ? (
              <div>
                <div className="text-center py-5">
                  <div className="flex justify-center items-center">
                    <LoadingSpinner />
                  </div>
                </div>
              </div>
            ) : hasFetched && supportTickets?.tickets?.length === 0 ? (
              <div>
                <div className="py-[40px] text-center">
                  <NoDataFound message="No Support Ticket Data Found" />
                </div>
              </div>
            ) : (
              <>
                {supportTickets?.tickets?.map((supportTicket) => (
                  <div
                    className="flex flex-col sm:flex-row sm:justify-between items-start sm:items-center gap-2 py-[16px] sm:py-[24px] px-[20px] border-b border-[rgba(12,3,16,0.09)] last:border-b-0"
                    key={supportTicket?.id}
                  >
                    <div className="left flex flex-col sm:flex-row items-start sm:items-center gap-[16px]">
                      <div>
                        <Image
                          src={supportTicket?.user?.avatar}
                          alt="User"
                          width={100}
                          height={100}
                          unoptimized
                          className="w-[40px] h-[40px] rounded-full flex-shrink-0"
                        />
                      </div>
                      <div>
                        <Link
                          href={`/dashboard/support-tickets/${supportTicket?.uuid}/support-chat`}
                          className="text-[16px] font-semibold text-agent-text block"
                        >
                          {supportTicket?.title}
                        </Link>
                        <span className="text-[13px] font-medium text-[rgba(12,3,16,0.60)]">
                          ({supportTicket?.uuid})
                        </span>
                        <div className="flex gap-2.5 items-center mt-[8px]">
                          <p className="text-[12px] font-medium text-[rgba(12,3,16,0.60)]">
                            Create At :{" "}
                            <CreatedAtFormatDate
                              createdAt={supportTicket?.created_at}
                            />
                          </p>
                          <div>
                            {supportTicket?.status === "open" ? (
                              <Badge status="open" />
                            ) : (
                              <Badge status="closed" />
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="right">
                      <Link
                        href={`/dashboard/support-tickets/${supportTicket?.uuid}/support-chat`}
                        className="group primary-button primary-button-sm"
                      >
                        <span className="primary-button-hover-effect"></span>
                        <span className="primary-button-text">
                          {t("buttonText.view")}
                        </span>
                      </Link>
                    </div>
                  </div>
                ))}
              </>
            )}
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
