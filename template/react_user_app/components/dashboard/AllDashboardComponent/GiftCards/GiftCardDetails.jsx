"use client";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { Icon } from "@iconify/react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import GiftCardCardDetails from "./GiftCardCardDetails";
import GiftCardForm from "./GiftCardForm";

const GiftCardDetails = () => {
  const network = new NetworkService();
  const [giftCardDetails, setGiftCardDetails] = useState(null);
  const [showCardDetailsModal, setShowCardDetailsModal] = useState(false);
  const params = useParams();
  const id = params.id;
  const t = useT();

  //fetch gift card details
  const fetchGiftCardDetails = async () => {
    try {
      const res = await network.get(ApiPath.giftCardDetails(id));
      setGiftCardDetails(res.data.data);
    } finally {
    }
  };

  useEffect(() => {
    fetchGiftCardDetails();
  }, []);

  return (
    <div>
      <Link
        href="/dashboard/gift-cards"
        className="text-user-text text-[14px] font-bold flex items-center gap-2 hover:underline hover:text-user-primary transition-all duration-300 ease-in-out mb-7.5"
      >
        <Icon
          icon="lucide:arrow-left"
          width="20"
          height="20"
          className="rtl:rotate-180"
        />
        {t("buttonText.backButton")}
      </Link>

      <div className="max-w-[1058px] mx-auto">
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-7.5">
          <div>
            <GiftCardCardDetails giftCardDetails={giftCardDetails} />
          </div>
          <div>
            <GiftCardForm giftCardDetails={giftCardDetails} />
          </div>
        </div>
      </div>
    </div>
  );
};

export default GiftCardDetails;
