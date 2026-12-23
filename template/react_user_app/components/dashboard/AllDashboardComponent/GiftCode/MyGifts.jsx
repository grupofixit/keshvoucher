"use client";
import Badge from "@/components/common/Badge";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import NoDataFound from "@/components/common/NoDataFound";
import Pagination from "@/components/common/Pagination";
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import {
  CreatedAtFormatDate,
  dynamicDecimals,
  getSettingValue,
} from "@/utils/utils";
import { Icon } from "@iconify/react";
import Link from "next/link";
import { useEffect, useState } from "react";

const MyGifts = () => {
  const network = new NetworkService();
  const [giftHistory, setGiftHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);
  const [paymentSettings, setPaymentSettings] = useState([]);
  const [copiedIndex, setCopiedIndex] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const { settings } = useSettings();
  const siteCurrency = getSettingValue(settings, "site_currency");
  const siteCurrencyDecimals = getSettingValue(
    settings,
    "site_currency_decimals"
  );
  const t = useT();

  // fetch gift history
  const fetchGiftHistory = async () => {
    setLoading(true);
    try {
      const res = await network.get(ApiPath.giftHistory, {
        code: searchQuery,
        page: currentPage,
        per_page: perPage,
      });
      setGiftHistory(res.data.data);
      setPerPage(res.data.data.pagination.per_page);
      setLastPage(res.data.data.pagination.last_page);
      setTotal(res.data.data.pagination.total);
    } finally {
      setLoading(false);
      setHasFetched(true);
    }
  };

  // handle copy
  const handleCopy = async (text, index) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex(null), 2000);
    } catch (err) {
      console.error("Failed to copy text: ", err);
    }
  };

  // page change
  const handlePageClick = (event) => {
    const selectedPage = event.selected + 1;
    setCurrentPage(selectedPage);
  };

  //effects
  useEffect(() => {
    fetchGiftHistory();
  }, [searchQuery, currentPage]);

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
                  placeholder={t("sidebarNav.giftCode")}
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
          <div>
            <Link
              href="/dashboard/gift-codes/create-gift"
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
                {t("buttonText.createGift")}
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
                      # {t("tableHead.slNo")}
                    </th>
                    <th className="table-th">{t("tableHead.giftCode")}</th>
                    <th className="table-th">{t("tableHead.amount")}</th>
                    <th className="table-th">{t("tableHead.status")}</th>
                    <th className="table-th">{t("tableHead.claimedAt")}</th>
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
                  ) : hasFetched && giftHistory?.gifts?.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="py-[40px] text-center">
                        <NoDataFound message="No Gift Data Found" />
                      </td>
                    </tr>
                  ) : (
                    giftHistory?.gifts?.map((gift, index) => {
                      return (
                        <tr
                          className="table-body-tr last:!border-0"
                          key={gift.id}
                        >
                          <td className="table-td">
                            <span className="text-[13px] text-user-text font-semibold">
                              {index + 1}
                            </span>
                          </td>
                          <td className="table-td">
                            <span className="text-[13px] text-user-paragraph font-semibold">
                              {gift.code}
                            </span>
                          </td>
                          <td className="table-td">
                            <span className="text-[13px] text-user-text font-semibold">
                              {Number(gift.amount).toFixed(
                                dynamicDecimals({
                                  currencyCode: gift.currency,
                                  siteCurrencyCode: siteCurrency,
                                  siteCurrencyDecimals: siteCurrencyDecimals,
                                  isCrypto: gift?.is_crypto,
                                })
                              )}{" "}
                              {gift.currency}
                            </span>
                          </td>
                          <td className="table-td">
                            {gift.is_redeemed ? (
                              <Badge status="Claimed" />
                            ) : (
                              <Badge status="Claimable" />
                            )}
                          </td>
                          <td className="table-td">
                            <span className="text-[13px] text-user-paragraph font-semibold">
                              <CreatedAtFormatDate
                                createdAt={gift.created_at}
                              />
                            </span>
                          </td>
                          <td className="table-td relative">
                            <button
                              className="copy-btn cursor-pointer"
                              onClick={() => handleCopy(gift.code, index)}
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
                              <span className="absolute top-[0px] left-1/2 -translate-x-1/2 bg-black text-white text-xs rounded-md px-2 py-1 shadow-md animate-fade-in-out">
                                Copied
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
      {giftHistory?.gifts?.length > 0 && (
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

export default MyGifts;
