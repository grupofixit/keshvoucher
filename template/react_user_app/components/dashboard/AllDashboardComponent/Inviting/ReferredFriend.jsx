"use client";
import Badge from "@/components/common/Badge";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import NoDataFound from "@/components/common/NoDataFound";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { CreatedAtFormatDate } from "@/utils/utils";
import { Icon } from "@iconify/react";
import Link from "next/link";
import { useEffect, useState } from "react";

const ReferredFriend = () => {
  const network = new NetworkService();
  const [referredFriends, setReferredFriends] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);
  const t = useT();

  // fetch referred friends
  const fetchReferredFriends = async () => {
    setLoading(true);
    try {
      const res = await network.get(ApiPath.referredFriends);
      setReferredFriends(res.data.data);
    } finally {
      setLoading(false);
      setHasFetched(true);
    }
  };

  // effects
  useEffect(() => {
    fetchReferredFriends();
  }, []);

  return (
    <div>
      <div className="flex justify-between items-center gap-2 flex-wrap mb-[35px]">
        <div>
          <Link
            href="/dashboard/inviting"
            className="text-user-text text-[14px] font-bold flex items-center gap-2 hover:underline hover:text-user-primary transition-all duration-300 ease-in-out"
          >
            <Icon icon="lucide:arrow-left" width="20" height="20" />
            {t("buttonText.backButton")}
          </Link>
        </div>
        <div>
          <Link
            href="/dashboard/inviting/referral-tree"
            className="group primary-button primary-button-xl"
          >
            <span className="primary-button-hover-effect"></span>
            <span className="primary-button-text flex items-center gap-[8px]">
              {t("buttonText.referralTree")}
            </span>
          </Link>
        </div>
      </div>
      <div className="border border-user-input-border rounded-[20px] p-[20px]">
        <div className="max-w-full overflow-x-auto">
          <div className="common-table min-w-[1020px]">
            <div className="full-table">
              <table className="w-full whitespace-nowrap">
                <thead className="table-head">
                  <tr className="table-head-tr">
                    <th className="table-th table-th-first">
                      {t("tableHead.referredFriends")}
                    </th>
                    <th className="table-th table-th-last">
                      {t("tableHead.status")}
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
                  ) : hasFetched && referredFriends.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="py-[40px] text-center">
                        <NoDataFound message="No Referred Friends Data Found" />
                      </td>
                    </tr>
                  ) : (
                    <>
                      {referredFriends.map((referredFriend) => (
                        <tr className="table-body-tr last:!border-0">
                          <td className="table-td">
                            <div className="flex items-center gap-[10px]">
                              <div>
                                <h6 className="text-[13px] font-bold text-user-text mb-[5px]">
                                  {referredFriend?.username}
                                </h6>
                                <p className="text-[12px] text-user-paragraph font-semibold">
                                  <CreatedAtFormatDate
                                    createdAt={referredFriend?.created_at}
                                  />
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="table-td">
                            {referredFriend?.status === true ? (
                              <Badge status="Active" />
                            ) : (
                              <Badge status="Inactive" />
                            )}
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
    </div>
  );
};

export default ReferredFriend;
