"use client";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { getStatStyle } from "@/utils/utils";
import Image from "next/image";
import { useEffect, useState } from "react";

const UserStats = () => {
  const network = new NetworkService();
  const [statsData, setStatsData] = useState([]);
  const [loading, setLoading] = useState(true);

  //fetch stats data
  const fetchStatsData = async () => {
    try {
      setLoading(true);
      const res = await network.get(ApiPath.dashboardStatsData);
      setStatsData(res.data.data);
    } finally {
      setLoading(false);
    }
  };

  //effects
  useEffect(() => {
    fetchStatsData();
  }, []);

  // Skeleton Card
  const SkeletonCard = () => (
    <div className="bg-gray-200 w-full h-[98px] animate-pulse rounded-[16px] flex items-center gap-[20px] px-[16px]">
      <div className="w-[40px] h-[40px] bg-gray-300 rounded-[13px] flex-shrink-0"></div>
      <div className="flex-1">
        <div className="h-[13px] bg-gray-300 rounded w-3/4 mb-[8px]"></div>
        <div className="h-[20px] bg-gray-300 rounded w-1/2"></div>
      </div>
    </div>
  );

  return (
    <div className="user-stats grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-[16px] mb-[30px]">
      {loading
        ? Array.from({ length: 10 }).map((_, index) => (
            <SkeletonCard key={index} />
          ))
        : statsData.map((stat) => {
            const { bg, iconBg, icon } = getStatStyle(stat.type);
            return (
              <div
                key={stat.type}
                className={`stat flex items-center gap-[20px] ${bg} px-[16px] rounded-[16px] h-[98px]`}
              >
                <div
                  className={`w-[40px] h-[40px] flex items-center justify-center rounded-[13px] flex-shrink-0 ${iconBg}`}
                >
                  <Image
                    src={icon}
                    alt={stat.name}
                    width={24}
                    height={24}
                    className="w-[24px] h-[24px]"
                  />
                </div>
                <div>
                  <p className="stat-name text-[13px] text-user-paragraph font-semibold mb-[5px]">
                    {stat.name}
                  </p>
                  <p className="stat-value text-[20px] text-user-text font-bold">
                    {stat.value}
                  </p>
                </div>
              </div>
            );
          })}
    </div>
  );
};

export default UserStats;
