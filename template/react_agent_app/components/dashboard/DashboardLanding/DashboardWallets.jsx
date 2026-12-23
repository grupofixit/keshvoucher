"use client";
import topUpIcon from "@/assets/dashboard/icon/top-up-icon.svg";
import withdrawIcon from "@/assets/dashboard/icon/withdraw-icon.svg";
import line from "@/assets/dashboard/user/user-line.png";
import walletBg2 from "@/assets/dashboard/wallets-bg/bitcoin-wallet-bg.png";
import walletBg4 from "@/assets/dashboard/wallets-bg/ethereum-wallet-bg.png";
import walletBg3 from "@/assets/dashboard/wallets-bg/euro-wallet-bg.png";
import walletBg5 from "@/assets/dashboard/wallets-bg/indian-rupee-wallet-bg.png";
import walletBg1 from "@/assets/dashboard/wallets-bg/main-wallet-bg.png";
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { dynamicDecimals, getSettingValue } from "@/utils/utils";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";

const DashboardWallets = () => {
  const networkService = new NetworkService();
  const [walletsCardsData, setWalletsCardsData] = useState([]);
  const [loading, setLoading] = useState(false);
  const { settings } = useSettings();
  const currencySymbol = getSettingValue(settings, "currency_symbol");
  const siteCurrency = getSettingValue(settings, "site_currency");
  const siteCurrencyDecimals = getSettingValue(
    settings,
    "site_currency_decimals"
  );
  const t = useT();
  const walletBackgrounds = [
    walletBg1,
    walletBg2,
    walletBg3,
    walletBg4,
    walletBg5,
  ];

  const fetchWalletsCardsData = async () => {
    try {
      setLoading(true);
      const response = await networkService.get(ApiPath.wallets);
      setWalletsCardsData(response?.data?.data?.wallets);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWalletsCardsData();
  }, []);

  const SkeletonCard = () => (
    <div className="bg-gray-200 w-full h-[205px] animate-pulse rounded-[8px]"></div>
  );

  return (
    <div className="bg-white rounded-[8px] p-[20px] sm:p-[30px]">
      <div className="flex justify-between items-center">
        <h4 className="text-[18px] font-bold text-agent-text">
          {t("sidebarNav.myWallets")}
        </h4>
        <Link
          href="/dashboard/my-wallets"
          className="text-[14px] font-semibold text-agent-primary"
        >
          {t("buttonText.allWallets")}
        </Link>
      </div>
      <div className="line my-[16px]">
        <Image
          src={line}
          alt="line"
          width={100}
          height={100}
          className="w-full h-[2px]"
        />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-[30px]">
        {loading ? (
          <>
            {[1, 2, 3].map((i) => (
              <SkeletonCard key={i} />
            ))}
          </>
        ) : (
          <>
            {walletsCardsData.slice(0, 3).map((wallet, index) => (
              <div
                key={wallet.id}
                className="bg-center bg-cover bg-no-repeat rounded-[8px] p-[18px]"
                style={{
                  backgroundImage: `url(${
                    walletBackgrounds[index % walletBackgrounds.length].src
                  })`,
                }}
              >
                <div className="flex justify-between items-start mb-[24px]">
                  <div>
                    <h6 className="text-[16px] font-bold text-white mb-0.5">
                      {wallet.name}
                    </h6>
                    <p className="text-[14px] font-medium text-white">
                      {wallet.code}
                    </p>
                  </div>
                  <div>
                    {wallet?.is_default ? (
                      <div className="symbol h-[26px] w-[26px] border-2 border-white rounded-full flex items-center justify-center">
                        <p className="text-white text-[12px] font-bold">$</p>
                      </div>
                    ) : (
                      <div className="icon-image">
                        <Image
                          src={wallet.icon}
                          alt="wallet"
                          width={100}
                          height={100}
                          unoptimized
                          className="w-[24px] h-[24px]"
                        />
                      </div>
                    )}
                  </div>
                </div>
                <h3 className="text-[16px] sm:text-[20px] font-bold text-white mb-[33px]">
                  {wallet.symbol}{" "}
                  {parseFloat(wallet.balance).toFixed(
                    dynamicDecimals({
                      currencyCode: wallet?.code,
                      siteCurrencyCode: siteCurrency,
                      siteCurrencyDecimals: siteCurrencyDecimals,
                      isCrypto: wallet?.is_crypto,
                    })
                  )}{" "}
                  {wallet.code}
                </h3>
                <div className="flex items-center gap-[16px]">
                  <Link
                    href={`/dashboard/add-money?wallet=${wallet.code}`}
                    className="text-[10px] sm:text-[12px] font-bold text-white flex items-center gap-1 h-[28px] px-[12px] rounded-[24px] bg-[#d3ad00]"
                  >
                    <Image
                      src={topUpIcon}
                      alt="top up"
                      width={16}
                      height={16}
                    />
                    {t("sidebarNav.topUp")}
                  </Link>
                  <Link
                    href="/dashboard/withdraw"
                    className="text-[10px] sm:text-[12px] font-bold text-white flex items-center gap-1 h-[28px] px-[12px] rounded-[24px] bg-agent-error"
                  >
                    <Image
                      src={withdrawIcon}
                      alt="top up"
                      width={16}
                      height={16}
                    />
                    {t("sidebarNav.withdraw")}
                  </Link>
                </div>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
};

export default DashboardWallets;
