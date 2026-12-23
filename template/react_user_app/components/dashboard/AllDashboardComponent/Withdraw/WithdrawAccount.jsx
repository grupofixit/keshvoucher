"use client";

import DeleteConfirmationModal from "@/components/common/DeleteConfirmationModal";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import NoDataFound from "@/components/common/NoDataFound";
import VerifyPasscodeModal from "@/components/common/VerifyPasscodeModal";
import { Spinner } from "@/components/ui/spinner";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import { useUser } from "@/context/UserContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { CreatedAtFormatDate, getSettingValue } from "@/utils/utils";
import { Icon } from "@iconify/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";

const WithdrawAccount = () => {
  const network = new NetworkService();

  const [withdrawAllAccountData, setWithdrawAllAccountData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletePasscodeModal, setDeletePasscodeModal] = useState(false);

  const [deleteId, setDeleteId] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");

  const [passcode, setPasscode] = useState("");
  const [passcodeVerifyLoading, setPasscodeVerifyLoading] = useState(false);

  const { settings } = useSettings();
  const { user } = useUser();
  const siteWithdrawPasscodeStatus = getSettingValue(
    settings,
    "withdraw_passcode_status"
  );
  const t = useT();

  // Fetch withdraw accounts
  const withdrawAllAccountDataGet = async () => {
    setLoading(true);
    try {
      const res = await network.get(ApiPath.withdrawAccount, {
        keyword: searchQuery,
      });

      if (res.status === "completed") {
        setWithdrawAllAccountData(res.data.data);
      }
    } finally {
      setLoading(false);
      setHasFetched(true);
    }
  };

  // Delete account
  const handleDelete = async (id) => {
    if (!id) {
      toast.error("Invalid delete request");
      return;
    }

    try {
      const res = await network.delete(ApiPath.withdrawAccountID(id));

      if (res.status === "completed") {
        toast.success("Withdraw account deleted successfully!");
        withdrawAllAccountDataGet();
      }
    } catch {
      toast.error("Delete failed");
    }
  };

  // Verify passcode and delete
  const handlePasscodeVerify = async () => {
    if (!passcode) return;

    try {
      setPasscodeVerifyLoading(true);

      const res = await network.post(ApiPath.verifyPasscode, {
        passcode,
      });

      if (res.status === "completed") {
        await handleDelete(deleteId);

        setDeletePasscodeModal(false);
        setShowDeleteModal(false);
        setPasscode("");
        setDeleteId(null);
      }
    } finally {
      setPasscodeVerifyLoading(false);
    }
  };

  useEffect(() => {
    withdrawAllAccountDataGet();
  }, [searchQuery]);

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
                  placeholder={t("label.accountName")}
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
              href="/dashboard/withdraw/withdraw-account/add-withdraw-account"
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
                {t("buttonText.addAccount")}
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
                    <th className="table-th">{t("tableHead.createdTime")}</th>
                    <th className="table-th">{t("tableHead.wallet")}</th>
                    <th className="table-th">{t("tableHead.account")}</th>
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
                  ) : hasFetched &&
                    withdrawAllAccountData?.accounts?.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="py-[40px] text-center">
                        <NoDataFound
                          message={t("validation.noWithdrawDataFound")}
                        />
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
                            <span className="text-[13px] text-user-text font-semibold">
                              # {index + 1}
                            </span>
                          </td>
                          <td className="table-td">
                            <span className="text-[13px] text-user-paragraph font-semibold">
                              <CreatedAtFormatDate
                                createdAt={item?.created_at}
                              />
                            </span>
                          </td>
                          <td className="table-td">
                            <span className="text-[13px] text-user-text font-semibold">
                              {item.wallet_name}
                            </span>
                          </td>
                          <td className="table-td">
                            <span className="text-[13px] text-user-paragraph font-semibold">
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
                                      icon="lucide:edit"
                                      width="20"
                                      height="20"
                                      className="w-[20px] h-[20px] text-user-primary"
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
                                        icon="lucide:trash-2"
                                        width="20"
                                        height="20"
                                        className="w-[20px] h-[20px] text-user-error"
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
      <DeleteConfirmationModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        title="Confirm Delete!"
        footer={
          <>
            <button
              onClick={() => setShowDeleteModal(false)}
              className="primary-button primary-border w-full"
            >
              Cancel
            </button>
            <button
              onClick={() => {
                if (
                  siteWithdrawPasscodeStatus === "1" &&
                  user?.passcode !== "0"
                ) {
                  setDeletePasscodeModal(true);
                  return;
                }

                handleDelete(deleteId);
                setShowDeleteModal(false);
              }}
              className="primary-button primary-error-btn w-full"
            >
              Delete
            </button>
          </>
        }
      >
        <p className="text-center">
          Are you sure you want to delete this Account?
        </p>
      </DeleteConfirmationModal>

      <VerifyPasscodeModal
        isOpen={deletePasscodeModal}
        onClose={() => setDeletePasscodeModal(false)}
        title="Passcode"
        footer={
          <button
            className="primary-button w-full"
            onClick={handlePasscodeVerify}
            disabled={passcodeVerifyLoading || !passcode}
          >
            {passcodeVerifyLoading ? (
              <div className="flex items-center gap-2">
                <Spinner />
                {t("buttonText.verifyingPasscode")}
              </div>
            ) : (
              t("buttonText.verifyPasscode")
            )}
          </button>
        }
      >
        <label className="user-label">
          Passcode <span className="text-red-500">*</span>
        </label>
        <input
          type="text"
          className="user-input"
          value={passcode}
          onChange={(e) => setPasscode(e.target.value)}
        />
      </VerifyPasscodeModal>
    </>
  );
};

export default WithdrawAccount;
