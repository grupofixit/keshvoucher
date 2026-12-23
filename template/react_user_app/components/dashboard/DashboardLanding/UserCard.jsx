"use client";
import exchangeImage from "@/assets/dashboard/icon/exchange.svg";
import paymentImage from "@/assets/dashboard/icon/payment.svg";
import transferImage from "@/assets/dashboard/icon/transfer.svg";
import withdrawImage from "@/assets/dashboard/icon/withdraw.svg";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { Icon } from "@iconify/react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";

const UserCard = () => {
  const network = new NetworkService();
  const [dashboardData, setDashboardData] = useState(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);
  const t = useT();

  const getDashboardData = async () => {
    setLoading(true);
    try {
      const response = await network.get(ApiPath.dashboardData);
      setDashboardData(response?.data?.data);
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (dashboardData?.user?.account_number) {
      await navigator.clipboard.writeText(dashboardData?.user?.account_number);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  useEffect(() => {
    getDashboardData();
  }, []);

  const SkeletonCard = () => (
    <div className="left animate-pulse">
      <div className="h-[20px] bg-[rgba(255,255,255,0.10)] rounded-xl w-[100px] mb-[6px]"></div>
      <div className="h-[40px] bg-[rgba(255,255,255,0.10)] rounded-xl w-[150px] mb-[15px]"></div>
      <div className="h-[40px] bg-[rgba(255,255,255,0.10)] rounded-xl w-[100px] mb-[6px]"></div>
    </div>
  );

  return (
    <>
      <div className="user-card flex flex-wrap justify-between items-center rounded-[16px] user-card-gradient p-[30px] gap-3 mb-[30px]">
        {loading ? (
          <SkeletonCard />
        ) : (
          <div className="left">
            <p className="text-white text-[16px] font-medium mb-[6px]">
              {t("user.hello")}, {dashboardData?.info?.time_wise_wish}
            </p>
            <h2 className="text-white text-[26px] sm:text-[30px] font-bold mb-[15px]">
              {dashboardData?.user?.full_name}
            </h2>
            <div className="inline-flex items-center gap-[16px] bg-[rgba(255,255,255,0.10)] px-[12px] py-[10px] rounded-[10px]">
              <p className="text-white text-[14px] font-semibold">
                {t("user.UID")}: {dashboardData?.user?.account_number}
              </p>
              <button
                onClick={handleCopy}
                className="copy-btn relative cursor-pointer"
              >
                <Icon
                  icon="lucide:copy"
                  width="16"
                  height="16"
                  className="text-white"
                />
                {copied && (
                  <span className="absolute -top-8 left-1/2 -translate-x-1/2 bg-black text-white text-xs px-2 py-1 rounded shadow">
                    {t("user.copy")}!
                  </span>
                )}
              </button>
            </div>
          </div>
        )}

        <div className="right">
          <div className="flex flex-wrap gap-[16px]">
            <div className="bg-[rgba(255,255,255,0.10)] px-[10px] py-[12px] rounded-[8px] min-w-[110px] sm:min-w-[130px] border-b border-[#D3B647] hover:translate-y-[-4px] hover:bg-[rgba(255,255,255,0.15)] transition-all duration-300">
              <Link
                href="/dashboard/transfer"
                className="flex flex-col items-center gap-[10px]"
              >
                <Image
                  src={transferImage}
                  alt="icon image"
                  width={40}
                  height={40}
                  className="w-[20px] h-[20px]"
                />
                <p className="text-white text-[12px] font-bold">
                  {t("sidebarNav.transfer")}
                </p>
              </Link>
            </div>
            <div className="bg-[rgba(255,255,255,0.10)] px-[10px] py-[12px] rounded-[8px] min-w-[110px] sm:min-w-[130px] border-b border-[#99EB99] hover:translate-y-[-4px] hover:bg-[rgba(255,255,255,0.15)] transition-all duration-300">
              <Link
                href="/dashboard/withdraw"
                className="flex flex-col items-center gap-[10px]"
              >
                <Image
                  src={withdrawImage}
                  alt="icon image"
                  width={40}
                  height={40}
                  className="w-[20px] h-[20px]"
                />
                <p className="text-white text-[12px] font-bold">
                  {t("sidebarNav.withdraw")}
                </p>
              </Link>
            </div>
            <div className="bg-[rgba(255,255,255,0.10)] px-[10px] py-[12px] rounded-[8px] min-w-[110px] sm:min-w-[130px] border-b border-[#44EED6] hover:translate-y-[-4px] hover:bg-[rgba(255,255,255,0.15)] transition-all duration-300">
              <Link
                href="/dashboard/make-payment"
                className="flex flex-col items-center gap-[10px]"
              >
                <Image
                  src={paymentImage}
                  alt="icon image"
                  width={40}
                  height={40}
                  className="w-[20px] h-[20px]"
                />
                <p className="text-white text-[12px] font-bold">
                  {t("sidebarNav.makePayment")}
                </p>
              </Link>
            </div>
            <div className="bg-[rgba(255,255,255,0.10)] px-[10px] py-[12px] rounded-[8px] min-w-[110px] sm:min-w-[130px] border-b border-[#F2A10E] hover:translate-y-[-4px] hover:bg-[rgba(255,255,255,0.15)] transition-all duration-300">
              <Link
                href="/dashboard/exchange"
                className="flex flex-col items-center gap-[10px]"
              >
                <Image
                  src={exchangeImage}
                  alt="icon image"
                  width={40}
                  height={40}
                  className="w-[20px] h-[20px]"
                />
                <p className="text-white text-[12px] font-bold">
                  {t("sidebarNav.exchange")}
                </p>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default UserCard;
