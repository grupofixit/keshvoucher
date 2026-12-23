"use client";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

const layout = ({ children }) => {
  const networkService = new NetworkService();
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [selectedAsset, setSelectedAsset] = useState(null);
  const [allAssets, setAllAssets] = useState([]);
  const t = useT();

  // fetch all assets
  const fetchAllAssets = async () => {
    try {
      const res = await networkService.get(ApiPath.p2pMarketConfig);
      const assets = res?.data?.data?.asset_currencies || [];

      setAllAssets(assets);

      // set default selected asset
      if (assets.length > 0) {
        setSelectedAsset(assets[0]);
      }
    } finally {
    }
  };

  // Hide navigation for these routes
  const hideNavigation =
    pathname.includes("/dashboard/p2p/p2p-trading/") &&
    (pathname.endsWith("/details") || pathname.endsWith("/order-details"));

  const isActive = (path) => {
    return pathname === path;
  };

  // set selected asset
  useEffect(() => {
    if (!allAssets.length) return;

    const assetParam = searchParams.get("asset");

    if (assetParam) {
      const found = allAssets.find(
        (asset) => asset.id.toString() === assetParam,
      );
      if (found) {
        setSelectedAsset(found);
      }
    } else {
      const firstAsset = allAssets[0];
      setSelectedAsset(firstAsset);

      if (pathname.includes("/p2p-buy") || pathname.includes("/p2p-sell")) {
        router.replace(`${pathname}?asset=${firstAsset.id}`, {
          scroll: false,
        });
      }
    }
  }, [allAssets, pathname, searchParams]);

  // Handle crypto selection
  const handleAssetSelect = (asset) => {
    setSelectedAsset(asset);
    router.push(`${pathname}?asset=${asset.id}`, { scroll: false });
  };

  useEffect(() => {
    fetchAllAssets();
  }, []);

  return (
    <div>
      {!hideNavigation && (
        <div className="border rounded-[20px] border-[rgba(45,45,45,0.16)] p-5">
          <div className="flex flex-wrap gap-4 items-center mb-[30px]">
            <div className="inline-flex items-center border-2 border-[rgba(45,45,45,0.16)] p-[6px] rounded-[16px]">
              <Link
                href={`/dashboard/p2p/p2p-trading/p2p-buy?asset=${selectedAsset?.id}`}
                className={`px-8 h-[36px] flex items-center justify-center rounded-[10px] font-semibold text-[14px] transition-colors duration-200 ${isActive("/dashboard/p2p/p2p-trading/p2p-buy") ? "bg-user-success text-white" : "text-user-text bg-white"}`}
              >
                {t("p2p.buy")}
              </Link>

              <Link
                href={`/dashboard/p2p/p2p-trading/p2p-sell?asset=${selectedAsset?.id}`}
                className={`px-8 h-[36px] flex items-center justify-center rounded-[10px] font-semibold text-[14px] transition-colors duration-200 ${isActive("/dashboard/p2p/p2p-trading/p2p-sell") ? "bg-user-error text-white" : "text-user-text bg-white"}`}
              >
                {t("p2p.sell")}
              </Link>
            </div>
            <div className="flex flex-wrap gap-3">
              {allAssets.map((asset) => (
                <button
                  key={asset.id}
                  onClick={() => handleAssetSelect(asset)}
                  className={`h-[28px] flex items-center justify-center px-4 border rounded-[5px] text-[12px] font-bold transition-all duration-300 ease-in-out${selectedAsset?.id === asset.id ? "border-user-primary text-user-primary bg-[rgba(116,69,255,0.04)]" : "border-[rgba(45,45,45,0.16)] text-user-paragraph hover:bg-[rgba(116,69,255,0.04)] hover:text-user-primary hover:border-user-primary"}`}
                >
                  {asset.code}
                </button>
              ))}
            </div>
          </div>
          <div>{children}</div>
        </div>
      )}
      {hideNavigation && <div>{children}</div>}
    </div>
  );
};

export default layout;
