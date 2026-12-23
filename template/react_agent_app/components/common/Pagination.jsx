"use client";
import { useT } from "@/context/TranslationContext";
import ReactPaginate from "react-paginate";

const Pagination = ({
  lastPage,
  handlePageClick,
  currentPage,
  perPage,
  total,
}) => {
  const start = (currentPage - 1) * perPage + 1;
  const end = Math.min(currentPage * perPage, total);
  const t = useT();

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-[14px] font-semibold text-agent-paragraph">
        {total > 0
          ? `${t("buttonText.showing")} ${start} to ${end} of ${total}`
          : "No results"}
      </p>
      <div className="main-pagination">
        <ReactPaginate
          forcePage={currentPage - 1}
          breakLabel="..."
          nextLabel={t("buttonText.next")}
          previousLabel={t("buttonText.previous")}
          onPageChange={handlePageClick}
          pageRangeDisplayed={2}
          marginPagesDisplayed={1}
          pageCount={lastPage || 0}
          breakClassName="cursor-pointer"
          breakLinkClassName="w-full h-full flex items-center justify-center font-bold text-[rgba(45,45,45,0.60)]
          "
          containerClassName="flex items-center space-x-3"
          pageClassName="h-[40px] w-[40px] border border-[rgba(12,3,16,0.10)] rounded-full flex items-center justify-center text-[16px] font-bold text-[rgba(12,3,16,0.60)] cursor-pointer"
          pageLinkClassName="w-full h-full flex items-center justify-center"
          activeClassName="bg-agent-primary text-white border-agent-primary"
          previousClassName="flex items-center justify-center text-[14px] text-agent-text font-bold cursor-pointer hover:text-agent-text"
          previousLinkClassName="w-full h-full flex items-center justify-center"
          nextClassName="flex items-center justify-center text-[14px] text-agent-text font-bold cursor-pointer hover:text-agent-text"
          nextLinkClassName="w-full h-full flex items-center justify-center"
          disabledClassName="opacity-50 cursor-not-allowed"
        />
      </div>
    </div>
  );
};

export default Pagination;
