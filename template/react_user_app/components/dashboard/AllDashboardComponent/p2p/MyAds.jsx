"use client";
import Badge from "@/components/common/Badge";
import DeleteConfirmationModal from "@/components/common/DeleteConfirmationModal";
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
import { Spinner } from "@/components/ui/spinner";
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
import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import MyAdsEdit from "./MyAdsEdit";

const MyAds = () => {
  const networkService = new NetworkService();
  const [myAdsData, setMyAdsData] = useState([]);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [assets, setAssets] = useState([]);
  const [faits, setFaits] = useState([]);
  const [assetSearchQuery, setAssetSearchQuery] = useState("");
  const [faitSearchQuery, setFaitSearchQuery] = useState("");
  const [selectedAdId, setSelectedAdId] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedAd, setSelectedAd] = useState(null);
  const [selectedType, setSelectedType] = useState("");
  const [selectedAsset, setSelectedAsset] = useState("");
  const [selectedFiat, setSelectedFiat] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("");
  const t = useT();

  // fetch asset
  const fetchAssets = async () => {
    try {
      const res = await networkService.globalGet(ApiPath.allCurrency, {
        type: "crypto",
      });
      setAssets(res.data.data);
    } finally {
    }
  };

  // fetch fiat
  const fetchFaits = async () => {
    try {
      const res = await networkService.globalGet(ApiPath.allCurrency, {
        type: "fiat",
      });
      setFaits(res.data.data);
    } finally {
    }
  };

  // filter asset
  const filteredAssets = assets.filter((asset) =>
    asset.name.toLowerCase().includes(assetSearchQuery.toLowerCase()),
  );

  // filter fiat
  const filteredFaits = faits.filter((fait) =>
    fait.name.toLowerCase().includes(faitSearchQuery.toLowerCase()),
  );

  // fetch my ads data
  const fetchMyAdsData = async (filters = {}) => {
    setLoading(true);

    try {
      const params = {
        page: currentPage,
        per_page: perPage,
        ...filters,
      };

      const res = await networkService.get(ApiPath.p2pMyAds, params);

      setMyAdsData(res.data.data);
      setPerPage(res.data.data.pagination.per_page);
      setLastPage(res.data.data.pagination.last_page);
      setTotal(res.data.data.pagination.total);
    } finally {
      setLoading(false);
      setHasFetched(true);
    }
  };

  const triggerFilter = (overrides = {}) => {
    const merged = {
      type: selectedType,
      status: selectedStatus,
      asset_currency: selectedAsset,
      fiat_currency: selectedFiat,
      ...overrides,
    };

    const filters = Object.fromEntries(
      Object.entries(merged).filter(([, v]) => v !== ""),
    );

    setCurrentPage(1);
    fetchMyAdsData(filters);
  };

  const handleSearch = () => triggerFilter();

  const handleDeleteClick = (adId) => {
    setSelectedAdId(adId);
    setShowDeleteModal(true);
  };

  // close modal
  const handleDeleteClose = () => {
    setShowDeleteModal(false);
    setSelectedAdId(null);
  };

  // confirm delete
  const handleDeleteConfirm = async () => {
    if (!selectedAdId) return;
    setDeleteLoading(true);
    try {
      await networkService.delete(ApiPath.p2pAdsID(selectedAdId));
      handleDeleteClose();
      fetchMyAdsData();
    } catch (error) {
      console.error("Failed to delete ad:", error);
    } finally {
      setDeleteLoading(false);
    }
  };

  // handle pause click
  const handlePauseClick = async (adId, currentStatus) => {
    try {
      await networkService.post(ApiPath.p2pAdsStatusChange(adId), {
        _method: "PATCH",
        status: currentStatus === "active" ? "inactive" : "active",
      });
      toast.success("Ad status updated successfully!");
      fetchMyAdsData();
    } finally {
    }
  };

  // page change
  const handlePageClick = (event) => {
    const selectedPage = event.selected + 1;
    setCurrentPage(selectedPage);
  };

  // effects
  useEffect(() => {
    fetchMyAdsData();
  }, [currentPage]);

  useEffect(() => {
    fetchAssets();
    fetchFaits();
  }, []);

  return (
    <>
      <div className="border border-user-input-border rounded-[20px] p-[20px]">
        <div className="flex justify-between items-center flex-wrap gap-4 mb-[30px]">
          <div className="filter flex flex-wrap items-center gap-[16px]">
            <div className="w-full sm:w-max">
              <Select
                value={selectedType}
                onValueChange={(val) => {
                  setSelectedType(val);
                  triggerFilter({ type: val });
                }}
              >
                <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px] text-user-text focus:outline-none focus:shadow-outline">
                  <SelectValue placeholder={t("p2p.selectType")} />
                </SelectTrigger>
                <SelectContent className="rounded-[16px]">
                  <SelectGroup>
                    <SelectItem value="buy">Buy</SelectItem>
                    <SelectItem value="sell">Sell</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="w-full sm:w-max">
              <Select
                value={selectedAsset}
                onValueChange={(val) => {
                  setSelectedAsset(val);
                  triggerFilter({ asset_currency: val });
                }}
              >
                <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px]">
                  <SelectValue placeholder={t("p2p.selectAsset")} />
                </SelectTrigger>

                <SelectContent
                  searchable={true}
                  searchPlaceholder={t("p2p.searchAsset")}
                  searchValue={assetSearchQuery}
                  onSearchChange={setAssetSearchQuery}
                >
                  <SelectGroup>
                    {filteredAssets.length > 0 ? (
                      filteredAssets.map((asset) => (
                        <SelectItem key={asset?.id} value={asset?.id}>
                          {asset?.name} ({asset?.code})
                        </SelectItem>
                      ))
                    ) : (
                      <div className="px-3 py-2 text-sm">No asset found</div>
                    )}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="w-full sm:w-max">
              <Select
                value={selectedFiat}
                onValueChange={(val) => {
                  setSelectedFiat(val);
                  triggerFilter({ fiat_currency: val });
                }}
              >
                <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px]">
                  <SelectValue placeholder={t("p2p.selectFiat")} />
                </SelectTrigger>

                <SelectContent
                  searchable={true}
                  searchPlaceholder={t("p2p.searchFiat")}
                  searchValue={faitSearchQuery}
                  onSearchChange={setFaitSearchQuery}
                >
                  <SelectGroup>
                    {filteredFaits.length > 0 ? (
                      filteredFaits.map((fiat) => (
                        <SelectItem key={fiat?.id} value={fiat?.id}>
                          {fiat?.name} ({fiat?.code})
                        </SelectItem>
                      ))
                    ) : (
                      <div className="px-3 py-2 text-sm">No fiat found</div>
                    )}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="w-full sm:w-max">
              <Select
                value={selectedStatus}
                onValueChange={(val) => {
                  setSelectedStatus(val);
                  triggerFilter({ status: val });
                }}
              >
                <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px] text-user-text focus:outline-none focus:shadow-outline">
                  <SelectValue placeholder={t("p2p.selectStatus")} />
                </SelectTrigger>
                <SelectContent className="rounded-[16px]">
                  <SelectGroup>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="cancelled">Cancelled</SelectItem>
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
                <span className="primary-button-text">{t("p2p.search")}</span>
              </button>
            </div>
          </div>
          <div>
            <Link
              href="/dashboard/p2p/create-ad"
              className="group primary-button primary-button-xl w-full"
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">{t("p2p.postNow")}</span>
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
                      {t("p2p.adNumberType")} <br /> {t("p2p.assetFiat")}
                    </th>
                    <th className="table-th">
                      {t("p2p.totalAmount")} <br /> {t("p2p.completedTradeQty")}{" "}
                      <br /> {t("p2p.orderLimit")}
                    </th>
                    <th className="table-th">
                      {t("p2p.price")} <br /> {t("p2p.exchangeRate")}
                    </th>
                    <th className="table-th">{t("p2p.paymentMethod")}</th>
                    <th className="table-th">
                      {t("p2p.lastUpdated")} <br /> {t("p2p.createTime")}
                    </th>
                    <th className="table-th">{t("p2p.status")}</th>
                    <th className="table-th table-th-last">
                      {t("p2p.actions")}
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
                  ) : hasFetched && myAdsData?.ads?.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="py-[40px] text-center">
                        <NoDataFound message="No My Ads Found" />
                      </td>
                    </tr>
                  ) : (
                    myAdsData?.ads?.map((item, index) => {
                      return (
                        <tr
                          className="table-body-tr last:!border-0"
                          key={index}
                        >
                          <td className="table-td">
                            <div className="flex gap-2 items-center">
                              <p className="text-user-text text-[16px] font-bold">
                                {item?.ad_number} /
                              </p>
                              {item?.ad_type === "sell" ? (
                                <div className="inline py-[3px] px-[12px] rounded-[6px] bg-[rgba(246,71,93,0.08)] text-user-error text-[14px] font-semibold border border-[rgba(246,71,93,0.30)]">
                                  Sell
                                </div>
                              ) : (
                                <div className="inline py-[3px] px-[12px] rounded-[6px] bg-[rgba(20,174,111,0.04)] text-user-success text-[14px] font-semibold border border-[rgba(20,174,111,0.60)]">
                                  Buy
                                </div>
                              )}
                            </div>
                            <div className="text-[13px] text-user-paragraph font-semibold mt-3.5">
                              {item?.asset_fiat_pair}
                            </div>
                          </td>
                          <td className="table-td">
                            <div className="text-[13px] text-user-text font-semibold mb-1">
                              {item?.total_amount}
                            </div>
                            <div className="text-[13px] text-user-paragraph font-semibold mb-1">
                              {item?.completed_orders} Orders
                            </div>
                            <div className="text-[13px] text-user-text font-semibold">
                              {item?.order_limit}
                            </div>
                          </td>
                          <td className="table-td">
                            <div className="text-[13px] text-user-text font-semibold mb-1">
                              {item?.exchange_text}
                            </div>
                          </td>
                          <td className="table-td">
                            <div className="text-[13px] text-user-paragraph font-semibold">
                              {item?.payment_methods?.map((method) => (
                                <div key={method?.id}>
                                  {method?.payment_method?.name}
                                </div>
                              ))}
                            </div>
                          </td>
                          <td className="table-td">
                            <div className="text-[13px] text-user-text font-semibold mb-1">
                              {item?.last_updated}
                            </div>
                            <div className="text-[13px] text-user-paragraph font-semibold">
                              {item?.created_at}
                            </div>
                          </td>
                          <td className="table-td">
                            <Badge status={item?.status} />
                          </td>
                          <td className="table-td">
                            <div className="flex gap-3">
                              <Tooltip>
                                <TooltipTrigger
                                  className="cursor-pointer"
                                  onClick={() => {
                                    setSelectedAd(item);
                                    setShowAddModal(true);
                                  }}
                                >
                                  <Icon
                                    icon="lucide:edit"
                                    width="20"
                                    height="20"
                                    className="text-user-text"
                                  />
                                </TooltipTrigger>
                                <TooltipContent>
                                  <p>{t("p2p.edit")}</p>
                                </TooltipContent>
                              </Tooltip>
                              {(item?.status === "active" ||
                                item?.status === "inactive") && (
                                <Tooltip>
                                  <TooltipTrigger
                                    className="cursor-pointer"
                                    onClick={() =>
                                      handlePauseClick(item?.id, item?.status)
                                    }
                                  >
                                    <Icon
                                      icon={
                                        item?.status === "active"
                                          ? "lucide:circle-pause"
                                          : "lucide:circle-play"
                                      }
                                      width="20"
                                      height="20"
                                      className="text-user-primary"
                                    />
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    <p>
                                      {item?.status === "active"
                                        ? t("p2p.pauseAd")
                                        : t("p2p.resumeAd")}
                                    </p>
                                  </TooltipContent>
                                </Tooltip>
                              )}
                              <Tooltip>
                                <TooltipTrigger
                                  className="cursor-pointer"
                                  onClick={() => handleDeleteClick(item?.id)}
                                >
                                  <Icon
                                    icon="lucide:trash-2"
                                    width="20"
                                    height="20"
                                    className="text-user-error"
                                  />
                                </TooltipTrigger>
                                <TooltipContent>
                                  <p>{t("p2p.delete")}</p>
                                </TooltipContent>
                              </Tooltip>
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
        <DeleteConfirmationModal
          isOpen={showDeleteModal}
          onClose={() => setShowDeleteModal(false)}
          title={t("p2p.confirmDelete")}
          footer={
            <>
              <button
                onClick={() => setShowDeleteModal(false)}
                className="group primary-button primary-button-xl primary-border w-full"
              >
                <span className="primary-button-hover-effect"></span>
                <span className="primary-button-text">{t("p2p.cancel")}</span>
              </button>
              <button
                className="group primary-button primary-button-xl primary-error-btn w-full"
                onClick={handleDeleteConfirm}
                disabled={deleteLoading}
              >
                <span className="primary-button-hover-effect primary-button-hover-effect-error"></span>
                <span className="primary-button-text">
                  {deleteLoading ? (
                    <div className="flex items-center gap-2">
                      <Spinner />
                      {t("p2p.deleting")}
                    </div>
                  ) : (
                    <span>{t("p2p.delete")}</span>
                  )}
                </span>
              </button>
            </>
          }
        >
          <p className="text-center">{t("p2p.areYouSureToDeleteAd")}</p>
        </DeleteConfirmationModal>
        <MyAdsEdit
          isOpen={showAddModal}
          onClose={() => {
            setShowAddModal(false);
            setSelectedAd(null);
          }}
          adData={selectedAd}
          onSuccess={fetchMyAdsData}
        />
      </div>
      {myAdsData?.ads?.length > 0 && (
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

export default MyAds;
