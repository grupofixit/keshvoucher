"use client";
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
import { CreatedAtFormatDate } from "@/utils/utils";
import { Icon } from "@iconify/react";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import AddPaymentMethod from "./AddPaymentMethod";
import EditPaymentMethod from "./EditPaymentMethod";

const PaymentMethod = () => {
  const networkService = new NetworkService();
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [paymentMethodData, setPaymentMethodData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [deleteId, setDeleteId] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [editData, setEditData] = useState(null);
  const [currencies, setCurrencies] = useState([]);
  const [selectedCurrency, setSelectedCurrency] = useState("");
  const t = useT();

  // fetch payment method data
  const fetchPaymentMethodData = async () => {
    setLoading(true);
    try {
      const res = await networkService.get(ApiPath.paymentMethodList, {
        page: currentPage,
        per_page: perPage,
        currency: selectedCurrency,
      });
      setPaymentMethodData(res?.data?.data);
      setPerPage(res?.data?.data?.pagination.per_page);
      setLastPage(res?.data?.data?.pagination.last_page);
      setTotal(res?.data?.data?.pagination.total);
    } finally {
      setLoading(false);
      setHasFetched(true);
    }
  };

  // fetch all currency list
  const fetchCurrencyList = async () => {
    try {
      const res = await networkService.globalGet(ApiPath.allCurrency, {
        type: "fiat",
      });
      if (res.status === "completed") {
        setCurrencies(res.data.data);
      }
    } finally {
    }
  };

  // delete payment method
  const handleDeletePaymentMethod = async (id) => {
    try {
      setDeleteLoading(true);
      const res = await networkService.delete(ApiPath.paymentMethodID(id));
      if (res.status === "completed") {
        toast.success("Payment method deleted successfully!");
        fetchPaymentMethodData();
      }
    } finally {
      setDeleteLoading(false);
    }
  };

  // page change
  const handlePageClick = (event) => {
    const selectedPage = event.selected + 1;
    setCurrentPage(selectedPage);
  };

  // effects
  useEffect(() => {
    fetchPaymentMethodData();
    fetchCurrencyList();
  }, []);

  return (
    <>
      <div className="border border-user-input-border rounded-[20px] p-[20px]">
        <div className="flex justify-between items-center flex-wrap gap-4 mb-[30px]">
          <div className="filter flex flex-wrap items-center gap-[16px]">
            <div className="w-full sm:w-max">
              <Select
                value={selectedCurrency}
                onValueChange={(value) => setSelectedCurrency(value)}
              >
                <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px] text-user-text focus:outline-none focus:shadow-outline">
                  <SelectValue placeholder={t("p2p.selectCurrency")} />
                </SelectTrigger>
                <SelectContent className="rounded-[16px]">
                  <SelectGroup>
                    {currencies?.map((currency) => {
                      return (
                        <SelectItem key={currency?.id} value={currency?.id}>
                          {currency?.name}
                        </SelectItem>
                      );
                    })}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <button
              className="group primary-button primary-button-xl w-full sm:w-max"
              onClick={() => setShowAddModal(true)}
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text flex items-center gap-1">
                <Icon icon="lucide:plus" width="20" height="20" />{" "}
                {t("p2p.addAccount")}
              </span>
            </button>
          </div>
        </div>

        <div className="max-w-full overflow-x-auto">
          <div className="common-table min-w-[1020px]">
            <div className="full-table">
              <table className="w-full whitespace-nowrap">
                <thead className="table-head">
                  <tr className="table-head-tr">
                    <th className="table-th table-th-first">
                      {t("p2p.methodName")}
                    </th>
                    <th className="table-th">{t("p2p.details")}</th>
                    <th className="table-th table-th-last">
                      {t("p2p.action")}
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
                    paymentMethodData.payment_accounts.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="py-[40px] text-center">
                        <NoDataFound message="No Payment Method Found" />
                      </td>
                    </tr>
                  ) : (
                    paymentMethodData?.payment_accounts?.map((item, index) => {
                      return (
                        <tr
                          className="table-body-tr last:!border-0"
                          key={index}
                        >
                          <td className="table-td">
                            <div className="text-[13px] text-user-text font-semibold">
                              {item?.payment_method?.name}
                            </div>
                            <div className="text-[13px] text-user-paragraph font-semibold mt-3.5">
                              <CreatedAtFormatDate
                                createdAt={item?.created_at}
                              />
                            </div>
                          </td>
                          <td className="table-td">
                            <div>
                              {item?.fields?.map((field, index) => {
                                return (
                                  <div key={index}>
                                    <span className="font-bold text-sm text-user-text">
                                      {field?.name}:{" "}
                                    </span>

                                    {field?.type === "file" ? (
                                      <button
                                        onClick={() =>
                                          window.open(field?.value, "_blank")
                                        }
                                        className="font-semibold text-sm text-user-primary"
                                      >
                                        Click to view
                                      </button>
                                    ) : (
                                      <span className="font-semibold text-sm text-user-paragraph">
                                        {typeof field?.value === "object"
                                          ? (field?.value?.value ?? "")
                                          : (field?.value ?? "")}
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </td>
                          <td className="table-td">
                            <div className="flex gap-3">
                              <Tooltip>
                                <TooltipTrigger
                                  className="cursor-pointer"
                                  onClick={() => {
                                    setEditData(item);
                                    setShowEditModal(true);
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
                              <Tooltip>
                                <TooltipTrigger
                                  className="cursor-pointer"
                                  onClick={() => {
                                    setDeleteId(item?.id);
                                    setShowDeleteModal(true);
                                  }}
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

        <EditPaymentMethod
          isOpen={showEditModal}
          onClose={() => {
            setShowEditModal(false);
            setEditData(null);
          }}
          refreshList={fetchPaymentMethodData}
          editData={editData}
        />

        <AddPaymentMethod
          isOpen={showAddModal}
          onClose={() => setShowAddModal(false)}
          refreshList={fetchPaymentMethodData}
        />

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
                onClick={async () => {
                  await handleDeletePaymentMethod(deleteId);
                  setShowDeleteModal(false);
                  setDeleteId(null);
                }}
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
          <p className="text-center">{t("p2p.areYouSureToDelete")}</p>
        </DeleteConfirmationModal>
      </div>

      {paymentMethodData?.payment_accounts?.length > 0 && (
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

export default PaymentMethod;
