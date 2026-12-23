"use client";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { Icon } from "@iconify/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import ReferralTreeNode from "./ReferralTreeNode";

const ReferralTree = () => {
  const network = new NetworkService();
  const [treeData, setTreeData] = useState(null);
  const t = useT();

  // fetch tree data
  const fetchTreeData = async () => {
    try {
      const res = await network.get(ApiPath.referralTree);
      setTreeData(res.data.data);
    } finally {
    }
  };

  // effects
  useEffect(() => {
    fetchTreeData();
  }, []);

  return (
    <div>
      <div>
        <Link
          href="/dashboard/inviting/referred-friends"
          className="text-user-text text-[14px] font-bold flex items-center gap-2 hover:underline hover:text-user-primary transition-all duration-300 ease-in-out mb-3"
        >
          <Icon icon="lucide:arrow-left" width="20" height="20" />
          {t("buttonText.referredFriends")}
        </Link>
      </div>
      <div className="referral-tree-main overflow-x-auto">
        <div className="td-referral-tree">
          <ul>
            <ReferralTreeNode node={treeData} />
          </ul>
        </div>
      </div>
    </div>
  );
};

export default ReferralTree;
