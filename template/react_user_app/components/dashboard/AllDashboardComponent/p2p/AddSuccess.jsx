"use client";
import successIcon from "@/assets/dashboard/icon/success-icon.svg";
import { useT } from "@/context/TranslationContext";
import { Icon } from "@iconify/react";
import Image from "next/image";
import Link from "next/link";

const AddSuccess = ({ responseData }) => {
  const t = useT();

  const handleShare = async () => {
    const baseUrl = window.location.origin;
    const shareLink = `${baseUrl}/dashboard/p2p/p2p-trading/${responseData?.id}/details`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: `P2P Ad - ${responseData?.asset_fiat_pair}`,
          text: `Check out this P2P ${responseData?.ad_type} ad!`,
          url: shareLink,
        });
      } catch (error) {
        console.error("Share failed:", error);
      }
    }
  };

  return (
    <div className="max-w-[500px] mx-auto flex justify-center items-center mt-10 bg-white">
      <div>
        <div className="flex flex-col items-center gap-3">
          <Image
            src={successIcon}
            alt="success"
            className="w-[56px] h-[56px] object-cover"
          />
          <h5 className="text-user-text text-[20px] font-semibold text-center">
            {responseData?.status === "pending"
              ? t("p2p.adSubmittedUnderReview")
              : t("p2p.adSuccessfullyPosted")}
          </h5>
          <p className="text-user-paragraph text-[14px] font-medium text-center">
            {t("p2p.adSuccessfullyPostedDetails")}
          </p>
        </div>
        <div className="mt-7.5 border border-user-border rounded-[22px] p-5 sm:p-7.5">
          <div className="flex flex-wrap justify-between gap-2 items-center border-b border-user-border pb-4 mb-4">
            <h5 className="text-user-text text-[16px] font-bold">
              <span className="text-user-success">
                {responseData?.ad_type === "sell" ? "Sell" : "Buy"}
              </span>{" "}
              {"-"} {responseData?.asset_fiat_pair}
            </h5>
            <div className="flex gap-2 items-center">
              <button
                onClick={handleShare}
                className="text-user-text"
                title={t("p2p.shareAd")}
              >
                <Icon icon="lucide:share-2" width="20" height="20" />
              </button>
            </div>
          </div>
          <div className="bg-[#F9F9F9] rounded-[12px] p-4">
            <div className="flex flex-wrap gap-2 justify-between items-center py-4 border-b border-user-border">
              <p className="text-user-paragraph text-[14px] font-medium">
                {t("p2p.totalAmount")}
              </p>
              <p className="text-user-text text-[14px] font-bold">
                {responseData?.total_amount}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 justify-between items-center py-4 border-b border-user-border">
              <p className="text-user-paragraph text-[14px] font-medium">
                {t("p2p.limit")}
              </p>
              <p className="text-user-text text-[14px] font-bold">
                {responseData?.order_limit}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 justify-between items-center py-4 border-b border-user-border">
              <p className="text-user-paragraph text-[14px] font-medium">
                {t("p2p.adNumber")}
              </p>
              <p className="text-user-text text-[14px] font-bold">
                {responseData?.ad_number}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 justify-between items-center py-4">
              <p className="text-user-paragraph text-[14px] font-medium">
                {t("p2p.paymentMethod")}
              </p>
              <p className="text-user-text text-[14px] font-bold">
                {responseData?.payment_methods?.map((method) => (
                  <span key={method?.id}>
                    {method?.payment_method?.name} {","}
                  </span>
                ))}
              </p>
            </div>
          </div>
          <div>
            <Link
              href="/dashboard/p2p/my-ads"
              className="primary-button w-full mt-7.5"
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">{t("p2p.myAds")}</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AddSuccess;
