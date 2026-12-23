"use client";
import line from "@/assets/dashboard/user/user-line.png";
import { useT } from "@/context/TranslationContext";
import { Icon } from "@iconify/react";
import Image from "next/image";
import Link from "next/link";

const QuickLinks = () => {
  const t = useT();
  return (
    <div className="bg-white rounded-[8px] p-[20px]">
      <h4 className="text-[18px] font-bold text-agent-text mb-[16px]">
        {t("title.quickLinks")}
      </h4>
      <div className="line">
        <Image
          src={line}
          alt="line"
          width={100}
          height={100}
          className="w-full h-[2px]"
        />
      </div>
      <div className="mt-[16px] grid grid-cols-2 sm:grid-cols-3 gap-[16px]">
        <Link
          href="/dashboard/add-money"
          className="flex flex-col items-center justify-center border border-[rgba(12,3,16,0.10)] py-[16px] px-[10px] rounded-[8px] hover:bg-[rgba(170,96,200,0.08)] hover:translate-y-[-3px] transition-all duration-300"
        >
          <div className="bg-[rgba(170,96,200,0.08)] w-[30px] h-[30px] flex items-center justify-center rounded-[4px]">
            <Icon
              icon="hugeicons:add-01"
              width="24"
              height="24"
              className="w-[20px] h-[20px] text-agent-primary"
            />
          </div>
          <p className="text-[13px] font-semibold text-agent-text mt-[18px] text-center">
            {t("sidebarNav.addMoney")}
          </p>
        </Link>
        <Link
          href="/dashboard/withdraw"
          className="flex flex-col items-center justify-center border border-[rgba(12,3,16,0.10)] py-[16px] px-[10px] rounded-[8px] hover:bg-[rgba(170,96,200,0.08)] hover:translate-y-[-3px] transition-all duration-300"
        >
          <div className="bg-[rgba(170,96,200,0.08)] w-[30px] h-[30px] flex items-center justify-center rounded-[4px]">
            <Icon
              icon="hugeicons:arrow-up-03"
              width="24"
              height="24"
              className="w-[20px] h-[20px] text-agent-primary"
            />
          </div>
          <p className="text-[13px] font-semibold text-agent-text mt-[18px]">
            {t("sidebarNav.withdraw")}
          </p>
        </Link>
        <Link
          href="/dashboard/cash-in"
          className="flex flex-col items-center justify-center border border-[rgba(12,3,16,0.10)] py-[16px] px-[10px] rounded-[8px] hover:bg-[rgba(170,96,200,0.08)] hover:translate-y-[-3px] transition-all duration-300"
        >
          <div className="bg-[rgba(170,96,200,0.08)] w-[30px] h-[30px] flex items-center justify-center rounded-[4px]">
            <Icon
              icon="hugeicons:arrow-down-03"
              width="24"
              height="24"
              className="w-[20px] h-[20px] text-agent-primary"
            />
          </div>
          <p className="text-[13px] font-semibold text-agent-text mt-[18px]">
            {t("sidebarNav.cashIn")}
          </p>
        </Link>
      </div>
    </div>
  );
};

export default QuickLinks;
