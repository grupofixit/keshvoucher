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
      <p className="text-[14px] font-semibold text-user-paragraph">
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
          containerClassName="flex items-center space-x-2"
          pageClassName="h-[30px] w-[30px] flex items-center justify-center font-bold hover:text-user-primary text-[rgba(45,45,45,0.60)] cursor-pointer"
          pageLinkClassName="w-full h-full flex items-center justify-center"
          activeClassName="text-user-primary"
          previousClassName="flex items-center justify-center text-[14px] text-user-text font-bold cursor-pointer hover:text-user-text"
          previousLinkClassName="w-full h-full flex items-center justify-center"
          nextClassName="flex items-center justify-center text-[14px] text-user-text font-bold cursor-pointer hover:text-user-text"
          nextLinkClassName="w-full h-full flex items-center justify-center"
          disabledClassName="opacity-50 cursor-not-allowed"
        />
      </div>
    </div>
  );
};

export default Pagination;
