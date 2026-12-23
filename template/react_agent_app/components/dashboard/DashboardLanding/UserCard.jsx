"use client";
import agentCardBg from "@/assets/dashboard/agent/agent-card-bg.png";
import agentImage from "@/assets/dashboard/agent/agent.png";
import { useT } from "@/context/TranslationContext";
import { useUser } from "@/context/UserContext";
import NetworkService from "@/network/service/networkService";
import { Icon } from "@iconify/react";
import Image from "next/image";
import { useState } from "react";

const UserCard = () => {
  const network = new NetworkService();
  const [copied, setCopied] = useState(false);
  const { user, loading } = useUser();
  const t = useT();

  const handleCopy = async () => {
    if (user?.user?.account_number) {
      await navigator.clipboard.writeText(user?.user?.account_number);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  const SkeletonCard = () => (
    <div>
      <div className="h-[20px] bg-gray-200 rounded-[5px] w-[120px] mb-[8px] animate-pulse"></div>
      <div className="h-[40px] bg-gray-200 rounded-xl w-[180px] mb-[15px] animate-pulse"></div>
      <div className="h-[40px] bg-gray-200 rounded-[30px] w-[180px] animate-pulse"></div>
    </div>
  );

  return (
    <div
      className="bg-center bg-cover bg-no-repeat w-full rounded-[8px] relative"
      style={{ backgroundImage: `url(${agentCardBg.src})` }}
    >
      <div className="px-[20px] sm:px-[30px] py-[20px] sm:py-[35px]">
        {loading ? (
          <SkeletonCard />
        ) : (
          <div>
            <p className="text-[14px] font-medium text-agent-primary mb-[8px]">
              {user?.user?.greetings}
            </p>
            <h2 className="text-[24px] sm:text-[30px] font-bold text-agent-text">
              {user?.user?.full_name}
            </h2>
            <div className="inline-flex items-center gap-[10px] mt-[18px] bg-agent-primary px-[14px] py-[10px] rounded-[30px]">
              <h6 className="text-[14px] font-bold text-white">
                {t("user.AID")}: {user?.user?.account_number}
              </h6>
              <div className="vr-bar w-[2px] h-[11px] bg-[rgba(255,255,255,0.50)]"></div>
              <button className="copy-btn relative" onClick={handleCopy}>
                <Icon
                  icon="hugeicons:copy-01"
                  width="24"
                  height="24"
                  className="w-[16px] h-[16px] text-white"
                />
                {copied && (
                  <span className="absolute -top-7 left-1/2 -translate-x-1/2 bg-black text-white text-xs px-2 py-1 rounded shadow">
                    {t("user.copy")}!
                  </span>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
      <div className="absolute bottom-0 rtl:left-[50px] ltr:right-[50px] hidden sm:block">
        <div className="w-[236px] h-auto">
          <Image
            src={agentImage}
            alt="Agent Card"
            width={500}
            height={500}
            className="w-full h-auto"
          />
        </div>
      </div>
    </div>
  );
};

export default UserCard;
