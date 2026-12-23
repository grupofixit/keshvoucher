"use client";
import cardBgImage from "@/assets/dashboard/virtual-card/card-bg.png";
import CardShapeBg from "@/assets/dashboard/virtual-card/card-shape.png";
import cardChip from "@/assets/dashboard/virtual-card/chip-image.svg";
import visaLogo from "@/assets/dashboard/virtual-card/visa-logo.svg";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { Icon } from "@iconify/react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";

const VirtualCard = () => {
  const network = new NetworkService();
  const [virtualCards, setVirtualCards] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showNumber, setShowNumber] = useState([]);
  const t = useT();

  const cardColorHex = {
    cardBgColor1: "#1573FF",
    cardBgColor2: "#4B23C2",
    cardBgColor3: "#238AC2",
    cardBgColor4: "#67B2D8",
    cardBgColor5: "#B95E82",
    cardBgColor6: "#007E6E",
    cardBgColor7: "#CE7E5A",
    cardBgColor8: "#FF9013",
    cardBgColor9: "#703B3B",
    cardBgColor10: "#043915",
  };
  const cardColors = Object.values(cardColorHex);

  const fetchVirtualCards = async () => {
    try {
      setLoading(true);
      const res = await network.get(ApiPath.virtualCards);
      const cards = res.data.data || [];
      setVirtualCards(cards);
      setShowNumber(Array(cards.length).fill(false));
    } finally {
      setLoading(false);
    }
  };

  const toggleNumber = (i) => {
    const updated = [...showNumber];
    updated[i] = !updated[i];
    setShowNumber(updated);
  };

  const maskNumber = (num = "") => {
    const visible = num.slice(-4);
    const masked = "*".repeat(num.length - 4);
    return masked + visible;
  };

  useEffect(() => {
    fetchVirtualCards();
  }, []);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 3xl:grid-cols-4 gap-7.5">
      {loading ? (
        [...Array(4)].map((_, i) => (
          <div key={i}>
            <div className="h-[205px] bg-gray-200 rounded-[16px] animate-pulse"></div>
          </div>
        ))
      ) : (
        <>
          <div className="border-2 border-dashed border-user-input-border rounded-[16px] min-h-[205px] px-[55px] bg-[rgba(241,241,241,0.2)]">
            <div className="flex flex-col items-center justify-center h-full">
              <h4 className="text-user-text text-[20px] font-bold mb-6.5 text-center">
                {t("allVirtualCard.virtualCardCreateTitle")}
              </h4>

              <Link
                href="/dashboard/virtual-card/virtual-card-add-instruction"
                className="group primary-button primary-button-xl"
              >
                <Icon
                  icon="humbleicons:plus"
                  width="20"
                  height="20"
                  className="w-[20px] h-[20px] text-white"
                />
                <span className="ml-2">{t("allVirtualCard.CreateCard")}</span>
              </Link>
            </div>
          </div>
          {virtualCards.map((item, index) => (
            <Link
              href={`/dashboard/virtual-card/${item.id}/virtual-card-details`}
              key={index}
              className="rounded-2xl min-h-[205px] bg-no-repeat w-full h-full bg-center p-[16px] relative"
              style={{
                backgroundColor: cardColors[index % cardColors.length],
                backgroundImage: `url(${cardBgImage.src})`,
              }}
            >
              <div className="relative z-[2]">
                <div className="flex justify-between items-center mb-[30px]">
                  <div className="w-[38px] h-auto">
                    <Image
                      src={cardChip}
                      alt="card-chip"
                      width={100}
                      height={100}
                      className="w-full h-auto"
                    />
                  </div>
                  <div className="w-[38px] h-auto">
                    <Image
                      src={visaLogo}
                      alt="visa-logo"
                      width={200}
                      height={200}
                      className="w-full h-auto"
                    />
                  </div>
                </div>

                <div className="mb-[16px]">
                  <h5 className="text-white text-[18px] font-semibold mb-[16px]">
                    {item?.card_holder?.name || "Unnamed Card"}
                  </h5>

                  <div className="flex gap-2 items-center">
                    <p className="text-white text-[18px] font-medium">
                      {showNumber[index]
                        ? item.card_number
                        : maskNumber(item.card_number)}
                    </p>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        toggleNumber(index);
                      }}
                    >
                      <Icon
                        icon={
                          showNumber[index]
                            ? "humbleicons:eye-off"
                            : "humbleicons:eye"
                        }
                        width="24"
                        height="24"
                        className="text-white cursor-pointer"
                      />
                    </button>
                  </div>
                </div>

                <div className="flex justify-between items-center">
                  <div>
                    <p className="text-white text-[14px] font-medium mb-1">
                      {t("allVirtualCard.expiryDate")}
                    </p>
                    <p className="text-white text-[16px] font-medium">
                      {String(item.expiration_month).padStart(2, "0")}/
                      {String(item.expiration_year).slice(-2)}
                    </p>
                  </div>

                  <div>
                    <p className="text-white text-[14px] font-medium mb-1">
                      CVC
                    </p>
                    <p className="text-white text-[16px] font-medium">
                      {item.cvc}
                    </p>
                  </div>

                  <div>
                    {item.status === "active" ? (
                      <div className="h-[30px] bg-[#DBFFDA] rounded-[10px] font-semibold text-sm flex items-center justify-center text-[#468C45] px-[10px] capitalize">
                        {item.status}
                      </div>
                    ) : (
                      <div className="h-[30px] bg-[#FFDBDB] rounded-[10px] font-semibold text-sm flex items-center justify-center text-[#DC3C22] px-[10px] capitalize">
                        {item.status}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="absolute top-[6px] right-[6px] h-[calc(100%-12px)] z-[1]">
                <div className="w-[220px] h-full">
                  <Image
                    src={CardShapeBg}
                    alt="card bg"
                    width={1000}
                    height={1000}
                    className="w-full h-full"
                  />
                </div>
              </div>
            </Link>
          ))}
        </>
      )}
    </div>
  );
};

export default VirtualCard;
