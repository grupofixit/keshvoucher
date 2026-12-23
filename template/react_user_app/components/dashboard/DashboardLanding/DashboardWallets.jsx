"use client";
import mainWalletBg from "@/assets/dashboard/wallets/main-wallet-bg.png";
import otherWalletBg from "@/assets/dashboard/wallets/other-wallet-bg.png";
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { dynamicDecimals, getSettingValue } from "@/utils/utils";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import "swiper/css";
import "swiper/css/pagination";
import { Pagination } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";

const DashboardWallets = () => {
  const networkService = new NetworkService();
  const [walletsCardsData, setWalletsCardsData] = useState([]);
  const [loading, setLoading] = useState(false);
  const { settings } = useSettings();
  const currencySymbol = getSettingValue(settings, "currency_symbol");
  const siteCurrency = getSettingValue(settings, "site_currency");
  const siteCurrencyDecimals = getSettingValue(
    settings,
    "site_currency_decimals",
  );
  const t = useT();

  const fetchWalletsCardsData = async () => {
    try {
      setLoading(true);
      const response = await networkService.get(ApiPath.wallets);
      setWalletsCardsData(response.data.data.wallets);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWalletsCardsData();
  }, []);

  const SkeletonCard = () => (
    <div className="bg-gray-200 w-full h-[190px] animate-pulse rounded-2xl mb-[30px]"></div>
  );

  return (
    <div className="mt-[30px] border border-user-input-border rounded-[18px]">
      <div className="flex justify-between p-[20px]">
        <h2 className="text-[18px] font-bold text-user-text">
          {t("sidebarNav.myWallets")}
        </h2>
        <Link
          href="/dashboard/my-wallets"
          className="h-[28px] flex items-center justify-center text-[14px] text-user-text px-[12px] rounded-[8px] border border-user-input-border hover:border-user-primary hover:bg-user-primary hover:text-white transition-colors duration-200 ease-in-out"
        >
          {t("buttonText.viewAll")}
        </Link>
      </div>
      <div className="ms-[30px]">
        {loading ? (
          <SkeletonCard />
        ) : (
          <Swiper
            spaceBetween={16}
            slidesPerView={1.2}
            pagination={true}
            modules={[Pagination]}
            // onSlideChange={() => console.log("slide change")}
            // onSwiper={(swiper) => console.log(swiper)}
            breakpoints={{
              320: {
                slidesPerView: 1.2,
                spaceBetween: 10,
              },
              576: {
                slidesPerView: 1.5,
                spaceBetween: 10,
              },
              768: {
                slidesPerView: 2.5,
                spaceBetween: 10,
              },
              992: {
                slidesPerView: 2.2,
                spaceBetween: 10,
              },
              1200: {
                slidesPerView: 2.5,
                spaceBetween: 10,
              },
              1400: {
                slidesPerView: 3.5,
                spaceBetween: 10,
              },
              1600: {
                slidesPerView: 1.2,
                spaceBetween: 10,
              },
            }}
            className="!pb-[40px] dashboard-wallets-swiper"
          >
            {walletsCardsData.map((wallet) => (
              <SwiperSlide key={wallet.id}>
                <div className="relative mt-[10px]">
                  <div className="w-[90%] h-[20px] rounded-full bg-[rgba(116,69,255,0.12)] absolute top-[-10px] left-[50%] -translate-x-[50%] z-0"></div>
                  <div
                    className="h-full rounded-[20px] bg-cover bg-center p-[24px] text-white relative z-10"
                    style={{
                      backgroundImage: `url(${
                        wallet.is_default ? mainWalletBg.src : otherWalletBg.src
                      })`,
                    }}
                  >
                    <div className="flex gap-[10px] items-center">
                      {wallet.is_default ? (
                        <div className="main-icon w-[36px] h-[36px] rounded-full bg-white flex items-center justify-center">
                          <p className="text-[20px] font-black text-[#A869FF]">
                            {currencySymbol}
                          </p>
                        </div>
                      ) : (
                        <div className="other-icon w-[36px] h-[36px] rounded-full bg-[rgba(45,45,45,0.20)] flex items-center justify-center">
                          <Image
                            src={wallet.icon}
                            alt="coin icon"
                            height={20}
                            width={20}
                            className="w-[20px] h-[20px]"
                            unoptimized
                          />
                        </div>
                      )}

                      <div>
                        <h4 className="text-[18px] font-bold text-white">
                          {wallet.name}
                        </h4>
                        <p className="text-[14px] font-medium text-white">
                          {wallet.code}
                        </p>
                      </div>
                    </div>
                    <h3 className="mt-[20px] text-[18px] font-medium text-white">
                      {wallet.symbol}{" "}
                      {parseFloat(wallet.balance).toFixed(
                        dynamicDecimals({
                          currencyCode: wallet?.code,
                          siteCurrencyCode: siteCurrency,
                          siteCurrencyDecimals: siteCurrencyDecimals,
                          isCrypto: wallet?.is_crypto,
                        }),
                      )}{" "}
                      {wallet.code}
                    </h3>
                    <div className="mt-[30px] flex items-center gap-[10px]">
                      <Link
                        href={`/dashboard/add-money?wallet=${wallet.code}`}
                        className="h-[26px] inline-flex items-center justify-center text-[12px] text-white font-semibold bg-[rgba(45,45,45,0.19)] px-[16px] rounded-full hover:bg-[rgba(45,45,45,0.70)] transition-all duration-300"
                      >
                        {t("sidebarNav.topUp")}
                      </Link>
                      <Link
                        href={`/dashboard/withdraw/withdraw-money?walletId=${wallet.id}`}
                        className="h-[26px] inline-flex items-center justify-center text-[12px] text-white font-semibold bg-[rgba(45,45,45,0.19)] px-[16px] rounded-full hover:bg-[rgba(45,45,45,0.70)] transition-all duration-300"
                      >
                        {t("sidebarNav.withdraw")}
                      </Link>
                    </div>
                  </div>
                </div>
              </SwiperSlide>
            ))}
          </Swiper>
        )}
      </div>
    </div>
  );
};

export default DashboardWallets;
