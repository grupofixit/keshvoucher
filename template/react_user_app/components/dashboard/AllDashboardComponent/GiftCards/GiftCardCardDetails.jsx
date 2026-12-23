"use client";
import { useT } from "@/context/TranslationContext";
import Image from "next/image";
import GiftCardCardDetailsSkeleton from "./GiftCardCardDetailsSkeleton";

const GiftCardCardDetails = ({ giftCardDetails }) => {
  const t = useT();
  if (!giftCardDetails) {
    return <GiftCardCardDetailsSkeleton />;
  }
  return (
    <>
      <div className="border border-[rgba(45,45,45,0.10)] rounded-[22px] p-4 sm:p-5 bg-[#F5F7F9] relative">
        <div className="max-w-[283px] mx-auto">
          <div className="h-[168px] sm:h-[180px] w-full rounded-[12px] overflow-hidden">
            <Image
              src={giftCardDetails?.logoUrls[0]}
              alt="gift card"
              width={500}
              height={500}
              className="w-full h-full object-cover"
            />
          </div>
        </div>
        <div className="mt-7.5">
          <h6 className="text-user-text text-[14px] font-semibold mb-2.5">
            {t("allGiftCards.redeemInstructions")}
          </h6>
          <p className="text-user-paragraph text-[14px] font-medium">
            {giftCardDetails?.redeemInstruction?.verbose}
          </p>
        </div>
      </div>
    </>
  );
};

export default GiftCardCardDetails;
