"use client";
import CustomInputWithSelect from "@/components/common/CustomInputWithSelect";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import NoDataFound from "@/components/common/NoDataFound";
import SelectWithCheckbox from "@/components/common/SelectWithCheckbox";
import UserBadge from "@/components/common/UserBadge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { Icon } from "@iconify/react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

const Sell = () => {
  const networkService = new NetworkService();
  const [amount, setAmount] = useState("");
  const [selectedCrypto, setSelectedCrypto] = useState(null);
  const [selectedPayments, setSelectedPayments] = useState([]);
  const [marketplaceAdds, setMarketplaceAdds] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const searchParams = useSearchParams();
  const assetCurrencyId = searchParams.get("asset");
  const [allConfigData, setAllConfigData] = useState([]);
  const t = useT();

  // fetch p2p config
  const fetchP2PConfig = async () => {
    try {
      const res = await networkService.get(ApiPath.p2pMarketConfig);
      setAllConfigData(res?.data?.data);
    } finally {
    }
  };

  // fetch marketplace adds
  const fetchMarketplaceAdds = async (page = 1) => {
    try {
      setLoading(true);

      if (page === 1) {
        setMarketplaceAdds([]);
      }

      const res = await networkService.get(ApiPath.p2pMarketplaceAdds, {
        type: "buy",
        page,
        asset_currency_id: assetCurrencyId,
        fiat_currency_id: selectedCrypto?.value,
        min_amount: amount,
        payment_method_id: selectedPayments,
      });

      let newAds = res?.data?.data?.ads || [];
      const pagination = res?.data?.data?.pagination;

      setMarketplaceAdds((prev) =>
        page === 1 ? newAds : [...prev, ...newAds],
      );

      setCurrentPage(pagination.current_page);
      setLastPage(pagination.last_page);
    } finally {
      setLoading(false);
      setHasFetched(true);
    }
  };

  const cryptoOptions =
    allConfigData?.fiat_currencies?.map((currency) => ({
      name: currency.code,
      value: currency.id,
      icon: currency.icon,
      symbol: currency.symbol,
    })) || [];

  useEffect(() => {
    if (cryptoOptions.length > 0 && !selectedCrypto) {
      setSelectedCrypto(cryptoOptions[0]);
    }
  }, [allConfigData]);

  const paymentOptions =
    allConfigData?.payment_methods
      ?.filter(
        (method) =>
          String(method?.currency?.id) === String(selectedCrypto?.value),
      )
      .map((method) => ({
        label: method.name,
        value: method.id,
      })) || [];

  const selectedAsset =
    allConfigData?.asset_currencies?.find(
      (asset) => asset.id.toString() === assetCurrencyId,
    ) || null;

  const handleAmountChange = (e) => {
    setAmount(e.target.value);
  };

  const handleSelectCrypto = (option) => {
    setSelectedCrypto(option);
  };

  const handlePaymentSelection = (selected) => {
    setSelectedPayments(selected);
  };

  useEffect(() => {
    setSelectedPayments((prev) =>
      prev.filter((item) =>
        paymentOptions.some((option) => String(option.value) === String(item)),
      ),
    );
  }, [selectedCrypto, allConfigData]);

  useEffect(() => {
    if (!assetCurrencyId) return;
    if (!selectedCrypto) return;
    if (!allConfigData?.asset_currencies?.length) return;

    fetchMarketplaceAdds(1);
  }, [assetCurrencyId, selectedCrypto, amount, selectedPayments]);

  useEffect(() => {
    const handleScroll = () => {
      if (loading) return;
      if (currentPage >= lastPage) return;

      const scrollTop = window.scrollY;
      const windowHeight = window.innerHeight;
      const fullHeight = document.documentElement.scrollHeight;

      if (scrollTop + windowHeight + 100 >= fullHeight) {
        fetchMarketplaceAdds(currentPage + 1);
      }
    };

    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, [currentPage, lastPage, loading]);

  useEffect(() => {
    fetchP2PConfig();
  }, []);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 mb-[30px]">
        <CustomInputWithSelect
          value={amount}
          onChange={handleAmountChange}
          placeholder={t("p2p.enterAmount")}
          options={cryptoOptions}
          selectedOption={selectedCrypto}
          onSelectOption={handleSelectCrypto}
        />

        <SelectWithCheckbox
          options={paymentOptions}
          selectedItems={selectedPayments}
          onSelectionChange={handlePaymentSelection}
          placeholder={t("p2p.allPayments")}
          showSearch={true}
        />
      </div>
      <div className="max-w-full overflow-x-auto">
        <div className="common-table min-w-[1020px]">
          <div className="full-table">
            <table className="w-full whitespace-nowrap">
              <thead className="table-head">
                <tr className="table-head-tr">
                  <th className="table-th table-th-first">
                    {t("p2p.advertisers")}
                  </th>
                  <th className="table-th">{t("p2p.price")}</th>
                  <th className="table-th">{t("p2p.availableOrderLimit")}</th>
                  <th className="table-th">{t("p2p.paymentMethod")}</th>
                  <th className="table-th table-th-last">{t("p2p.trade")}</th>
                </tr>
              </thead>
              <tbody className="table-body">
                {hasFetched && marketplaceAdds.length === 0 && !loading ? (
                  <tr>
                    <td colSpan="7" className="py-[40px] text-center">
                      <NoDataFound message="No Marketplace Adds Found" />
                    </td>
                  </tr>
                ) : (
                  <>
                    {marketplaceAdds.map((add, index) => {
                      return (
                        <tr
                          key={index}
                          className="table-body-tr last:!border-0"
                        >
                          <td className="table-td">
                            <div className="flex items-start gap-4">
                              <div className="relative inline-block">
                                <div className="inline-flex items-center justify-center h-10 w-10 rounded-full bg-[rgba(45,45,45,0.70)] text-white text-[18px] font-bold">
                                  {add?.advertiser?.avatar_text}
                                </div>
                              </div>
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <h3 className="text-user-text text-[16px] font-bold mb-2">
                                    {add?.advertiser?.username}
                                  </h3>
                                  <div>
                                    {add?.advertiser?.is_verified_trader ===
                                    true ? (
                                      <UserBadge badgeType="verified" />
                                    ) : null}
                                  </div>
                                </div>
                                <p className="text-user-paragraph text-[13px] font-medium mb-1">
                                  {add?.completed_orders} orders |{" "}
                                  {add?.completion_rate >= 0
                                    ? add?.completion_rate + "%"
                                    : "0%"}{" "}
                                  completion
                                </p>
                                <div className="flex gap-2 items-center">
                                  <Icon
                                    icon="lucide:clock"
                                    width="20"
                                    height="20"
                                    className="text-user-text h-4 w-4"
                                  />
                                  <p className="text-user-text text-[13px] font-medium">
                                    {add?.response_time}
                                  </p>
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="table-td">
                            <span className="text-[13px] text-user-paragraph font-semibold">
                              {add?.price}
                            </span>
                          </td>
                          <td className="table-td">
                            <div className="flex flex-col gap-1">
                              <span className="text-[13px] text-user-text font-semibold">
                                {add?.total_amount}
                              </span>
                              <span className="text-[13px] text-user-paragraph font-semibold">
                                {add?.order_limit}
                              </span>
                            </div>
                          </td>
                          <td className="table-td">
                            <div>
                              {add?.payment_methods?.map((method, index) => (
                                <div
                                  key={method?.id}
                                  className="text-[13px] text-user-text font-semibold mb-1 relative after:absolute after:top-1/2 after:-translate-y-1/2 after:left-[-7px] after:w-[3px] after:h-3/4 after:rounded-full after:bg-user-primary"
                                >
                                  {method?.payment_method?.name}
                                </div>
                              ))}
                            </div>
                          </td>
                          <td className="table-td">
                            {add?.is_own_ad === true ? (
                              <Tooltip>
                                <TooltipTrigger className="cursor-pointer">
                                  <div className="h-[36px] px-[24px] rounded-[9px] bg-gray-300 text-white text-[14px] font-semibold inline-flex justify-center items-center">
                                    {t("p2p.sell")} {selectedAsset?.code}
                                  </div>
                                </TooltipTrigger>
                                <TooltipContent>
                                  <p>{t("p2p.youCantSellYourOwnAd")}</p>
                                </TooltipContent>
                              </Tooltip>
                            ) : (
                              <Link
                                href={`/dashboard/p2p/p2p-trading/${add?.id}/details`}
                                className="h-[36px] px-[24px] rounded-[9px] bg-user-error text-white text-[14px] font-semibold inline-flex justify-center items-center"
                              >
                                {t("p2p.sell")} {selectedAsset?.code}
                              </Link>
                            )}
                          </td>
                        </tr>
                      );
                    })}

                    {loading && (
                      <tr>
                        <td colSpan="7" className="text-center pt-5">
                          <div className="flex justify-center items-center">
                            <LoadingSpinner />
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Sell;
