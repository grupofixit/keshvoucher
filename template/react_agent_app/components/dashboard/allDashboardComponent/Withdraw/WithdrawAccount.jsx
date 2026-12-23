"use client";
import DeleteConfirmationModal from "@/components/common/DeleteConfirmationModal";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import NoDataFound from "@/components/common/NoDataFound";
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
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";

const WithdrawAccount = () => {
  const network = new NetworkService();
  const [withdrawAllAccountData, setWithdrawAllAccountData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [deleteId, setDeleteId] = useState(null);
  const router = useRouter();
  const t = useT();

  // Fetch withdraw account data
  const withdrawAllAccountDataGet = async (keyword = searchQuery) => {
    setLoading(true);
    try {
      const res = await network.get(ApiPath.withdrawAccount, {
        keyword: keyword,
      });
      if (res.status === "completed") {
        setWithdrawAllAccountData(res.data.data);
      }
    } finally {
      setLoading(false);
      setHasFetched(true);
    }
  };

  // Handle search button click
  const handleSearch = () => {
    withdrawAllAccountDataGet(searchQuery);
  };

  // Handle enter key press in search input
  const handleKeyPress = (e) => {
    if (e.key === "Enter") {
      handleSearch();
    }
  };

  // handle delete
  const handleDelete = async (id) => {
    try {
      const res = await network.delete(ApiPath.withdrawAccountID(id));
      if (res.status === "completed") {
        toast.success("Withdraw account deleted successfully!");
        withdrawAllAccountDataGet();
      }
    } finally {
    }
  };

  // Initial data fetch
  useEffect(() => {
    withdrawAllAccountDataGet();
  }, []);

  return (
    <>
      <div>
        <div className="flex flex-wrap gap-2 justify-between items-center mb-[35px]">
          <h4 className="text-[24px] font-semibold text-agent-text">
            {t("sidebarNav.withdrawAccount")}
          </h4>
          <div>
            <Link
              href="/dashboard/withdraw/withdraw-account/add-withdraw-account"
              className="primary-button-3"
            >
              <Icon icon="hugeicons:add-01" width="24" height="24" />
              {t("buttonText.addWithdrawAccounts")}
            </Link>
          </div>
        </div>
        <div className="bg-white rounded-[8px]">
          <div className="filter-and-button flex flex-wrap justify-between gap-2.5 pb-[20px] mb-[20px] border-b border-[rgba(12,3,16,0.10)] p-[20px]">
            <div className="filter flex flex-wrap items-center gap-[16px]">
              <div className="w-full sm:w-sm">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    className="user-input user-input-4"
                    placeholder={t("label.accountName")}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyPress={handleKeyPress}
                  />
                  <button
                    className="group primary-button primary-button-md w-1/2"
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
          <div className="max-w-full overflow-x-auto px-[20px] pb-[20px]">
            <div className="common-table min-w-[1020px]">
              <div className="full-table">
                <table className="w-full whitespace-nowrap">
                  <thead className="table-head">
                    <tr className="table-head-tr">
                      <th className="table-th">{t("title.walletName")}</th>
                      <th className="table-th">{t("label.accountName")}</th>
                      <th className="table-th">{t("tableHead.action")}</th>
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
                      withdrawAllAccountData?.accounts?.length === 0 ? (
                      <tr>
                        <td colSpan="7" className="py-[40px] text-center">
                          <NoDataFound message="No Withdraw Account Found" />
                        </td>
                      </tr>
                    ) : (
                      withdrawAllAccountData?.accounts?.map((item, index) => {
                        return (
                          <tr
                            className="table-body-tr last:!border-0"
                            key={index}
                          >
                            <td className="table-td">
                              <span className="text-[13px] text-agent-paragraph font-semibold">
                                {item.wallet_name}
                              </span>
                            </td>
                            <td className="table-td">
                              <span className="text-[13px] text-agent-paragraph font-semibold">
                                {item.method_name}
                              </span>
                            </td>
                            <td className="table-td">
                              <div className="flex items-center gap-[18px]">
                                <Link
                                  href={`/dashboard/withdraw/withdraw-account/${item.id}/edit-withdraw-account`}
                                  className="flex justify-center items-center"
                                >
                                  <Tooltip>
                                    <TooltipTrigger className="cursor-pointer">
                                      <Icon
                                        icon="hugeicons:pencil-edit-02"
                                        width="24"
                                        height="24"
                                        className="text-agent-primary"
                                      />
                                    </TooltipTrigger>
                                    <TooltipContent>
                                      <p>{t("buttonText.editAccount")}</p>
                                    </TooltipContent>
                                  </Tooltip>
                                </Link>
                                <button
                                  className="flex justify-center items-center"
                                  onClick={() => {
                                    setShowDeleteModal(true);
                                    setDeleteId(item.id);
                                  }}
                                >
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <span className="cursor-pointer">
                                        <Icon
                                          icon="hugeicons:delete-02"
                                          width="24"
                                          height="24"
                                          className="text-agent-error"
                                        />
                                      </span>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                      <p>{t("buttonText.deleteAccount")}</p>
                                    </TooltipContent>
                                  </Tooltip>
                                </button>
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
        </div>
      </div>
      <DeleteConfirmationModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        title={t("title.confirmDelete")}
        footer={
          <>
            <button
              onClick={() => setShowDeleteModal(false)}
              className="group primary-button primary-border primary-button-md w-full"
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">
                {t("buttonText.cancel")}
              </span>
            </button>
            <button
              onClick={() => {
                handleDelete(deleteId);
                setShowDeleteModal(false);
              }}
              className="group primary-button primary-button-md w-full"
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">
                {t("buttonText.delete")}
              </span>
            </button>
          </>
        }
      >
        <p className="text-center">{t("title.areYouSureToDeleteAccount")}</p>
      </DeleteConfirmationModal>
    </>
  );
};

export default WithdrawAccount;
