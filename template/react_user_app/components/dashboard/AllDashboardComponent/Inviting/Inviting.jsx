"use client";
import crossIcon from "@/assets/dashboard/icon/cross.png";
import tickIcon from "@/assets/dashboard/icon/tik.png";
import inviteImage from "@/assets/dashboard/inviting/inviting.png";
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { getSettingValue } from "@/utils/utils";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";

const Inviting = () => {
  const network = new NetworkService();
  const [referralInfo, setReferralInfo] = useState(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);
  const t = useT();
  const { settings } = useSettings();
  const isShowRules = getSettingValue(settings, "referral_rules_visibility");
  // console.log("ddd", referralInfo);

  // get referral info
  const getReferralInfo = async () => {
    try {
      setLoading(true);
      const res = await network.get(ApiPath.referralInfo);
      setReferralInfo(res.data.data);
    } catch (error) {
      console.error("Failed to fetch referral info:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    getReferralInfo();
  }, []);

  // handle copy
  const handleCopy = () => {
    const referralLink = referralInfo?.code || "";
    navigator.clipboard.writeText(referralLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  return (
    <div className="relative">
      <div className="absolute top-0 rtl:left-0 ltr:right-0 hidden sm:block">
        <Link
          href="/dashboard/inviting/referred-friends"
          className="group primary-button primary-button-xl cursor-pointer"
        >
          <span className="primary-button-hover-effect"></span>
          <span className="primary-button-text">
            {t("tableHead.referredFriends")}
          </span>
        </Link>
      </div>
      <div className="max-w-[485px] mx-auto relative flex justify-center">
        <div className="w-[300px] sm:w-[480px] h-auto">
          <Image
            src={inviteImage}
            alt="inviting"
            width={1000}
            height={1000}
            className="w-full h-full object-cover"
          />
        </div>

        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-full">
          {loading ? (
            <div className="h-[40px] bg-gray-200 rounded-md w-[70%] mx-auto animate-pulse"></div>
          ) : (
            <h3 className="text-user-text text-[20px] sm:text-[40px] font-semibold text-center">
              <span className="text-user-primary pe-2">
                {t("title.earn")} {referralInfo?.amount}
              </span>
              {t("title.afterInviting")}
            </h3>
          )}
          <div className="flex sm:hidden items-center justify-center mt-[10px]">
            <Link
              href="/dashboard/inviting/referred-friends"
              className="group primary-button primary-button-xl cursor-pointer"
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">
                {t("tableHead.referredFriends")}
              </span>
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-[1060px] mx-auto mt-[30px] sm:mt-[60px]">
        {loading ? (
          <div className="space-y-4">
            <div className="h-[50px] bg-gray-200 rounded-md animate-pulse"></div>
            <div className="h-[20px] bg-gray-200 rounded-md w-[60%] animate-pulse"></div>
            <div className="flex gap-[10px] mt-[20px]">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-[40px] w-[40px] bg-gray-200 rounded-full animate-pulse"
                ></div>
              ))}
            </div>
            <div className="space-y-2 mt-[30px]">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-[20px] bg-gray-200 rounded-md animate-pulse"
                ></div>
              ))}
            </div>
          </div>
        ) : (
          <>
            {/* Referral Input */}
            <div className="relative">
              <input
                type="text"
                readOnly
                className="user-input user-input-2 user-input-right-button"
                value={referralInfo?.code}
              />
              <div className="absolute top-[50%] translate-y-[-50%] rtl:left-[10px] ltr:right-[10px]">
                <button
                  onClick={handleCopy}
                  className="copy-btn group primary-button primary-button-md cursor-pointer"
                >
                  <span className="primary-button-hover-effect"></span>
                  <span className="primary-button-text">
                    {copied ? t("user.copy") : t("buttonText.copyCode")}
                  </span>
                </button>
              </div>
            </div>

            {/* Joined Info */}
            <p className="text-user-text text-[14px] font-medium mt-[8px]">
              {referralInfo?.referral_count} {t("title.peopleJoined")}
            </p>
            {/* Rules Section */}
            {isShowRules === "1" && (
              <div className="rules mt-[28px]">
                {referralInfo?.rules.map((item, index) => (
                  <div
                    className="mt-[16px] flex items-center gap-[16px]"
                    key={index}
                  >
                    {item.icon === "tick" ? (
                      <Image
                        src={tickIcon}
                        alt="tick"
                        width={24}
                        height={24}
                        className="inline-block"
                      />
                    ) : (
                      <Image
                        src={crossIcon}
                        alt="cross"
                        width={24}
                        height={24}
                        className="inline-block"
                      />
                    )}
                    <p className="text-[rgba(45,45,45,0.80)] text-[16px] font-medium">
                      {item.rule}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default Inviting;
