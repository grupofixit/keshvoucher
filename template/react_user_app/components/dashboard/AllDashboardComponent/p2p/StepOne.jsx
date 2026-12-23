"use client";
import PriceInput from "@/components/common/PriceInput";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";

const StepOne = ({
  setStep,
  tradeType,
  setTradeType,
  setPrice,
  setSelectedAsset,
  setSelectedFiat,
  selectedAsset,
  selectedFiat,
  price,
  selectedAssetData,
  setSelectedAssetData,
  selectedFiatData,
  setSelectedFiatData,
}) => {
  const network = new NetworkService();
  const [assetSearchQuery, setAssetSearchQuery] = useState("");
  const [faitSearchQuery, setFaitSearchQuery] = useState("");
  const [priceType, setPriceType] = useState("fixed");
  const [assets, setAssets] = useState([]);
  const [faits, setFaits] = useState([]);
  const [heightOrderPrice, setHeightOrderPrice] = useState(0);
  const t = useT();

  // fetch asset
  const fetchAssets = async () => {
    try {
      const res = await network.globalGet(ApiPath.allCurrency, {
        type: "crypto",
      });
      setAssets(res.data.data);
    } finally {
    }
  };

  // fetch fiat
  const fetchFaits = async () => {
    try {
      const res = await network.globalGet(ApiPath.allCurrency, {
        type: "fiat",
      });
      setFaits(res.data.data);
    } finally {
    }
  };

  //fetch height order price
  const fetchHeightOrderPrice = async () => {
    try {
      const res = await network.get(ApiPath.p2pHeightOrderPrice, {
        type: tradeType,
        asset_currency_id: selectedAsset,
        fiat_currency_id: selectedFiat,
      });
      setHeightOrderPrice(res?.data?.data?.highest_price);
    } finally {
    }
  };

  // max decimal precision for floating
  const MAX_DECIMALS = 8;
  const FLOAT_STEP = 1 / Math.pow(10, MAX_DECIMALS);

  // format floating number safely (max 8 decimals, no trailing zeros)
  const formatFloating = (num) => {
    return parseFloat(num.toFixed(MAX_DECIMALS)).toString();
  };

  // filter asset
  const filteredAssets = assets.filter((asset) =>
    asset.name.toLowerCase().includes(assetSearchQuery.toLowerCase()),
  );

  // filter fiat
  const filteredFaits = faits.filter((fait) =>
    fait.name.toLowerCase().includes(faitSearchQuery.toLowerCase()),
  );

  // increment
  const handleIncrement = () => {
    let current = parseFloat(price) || 0;

    if (priceType === "fixed") {
      current += 1;
      setPrice(String(Math.round(current)));
    } else {
      current += FLOAT_STEP;
      setPrice(formatFloating(current));
    }
  };

  // decrement
  const handleDecrement = () => {
    let current = parseFloat(price) || 0;

    if (priceType === "fixed") {
      current = Math.max(0, current - 1);
      setPrice(String(Math.round(current)));
    } else {
      current = Math.max(0, current - FLOAT_STEP);
      setPrice(formatFloating(current));
    }
  };

  // manual input
  const handlePriceChange = (e) => {
    let value = e.target.value;

    if (value === "") {
      setPrice("");
      return;
    }

    let num = parseFloat(value);

    if (isNaN(num)) return;

    if (priceType === "fixed") {
      setPrice(String(Math.round(num)));
    } else {
      setPrice(formatFloating(num));
    }
  };

  // price type switch
  const handlePriceTypeChange = (e) => {
    const type = e.target.value;
    setPriceType(type);

    let current = parseFloat(price) || 0;

    if (type === "fixed") {
      setPrice(String(Math.round(current)));
    } else {
      setPrice(formatFloating(current));
    }
  };

  // validate step one
  const validateStepOne = () => {
    if (!selectedAsset) {
      toast.error("Please select an Asset");
      return false;
    }

    if (!selectedFiat) {
      toast.error("Please select a Fiat currency");
      return false;
    }

    if (!price || parseFloat(price) <= 0) {
      toast.error("Please enter a valid price");
      return false;
    }

    return true;
  };

  useEffect(() => {
    fetchAssets();
    fetchFaits();
  }, []);

  useEffect(() => {
    if (selectedAsset && selectedFiat) {
      fetchHeightOrderPrice();
    }
  }, [selectedAsset, selectedFiat]);

  return (
    <div>
      <div>
        <div className="inline-flex items-center border-2 border-user-border rounded-[16px] p-[6px]">
          <button
            onClick={() => setTradeType("buy")}
            className={`px-4 py-2.5 rounded-[10px] text-sm font-bold transition-all ${
              tradeType === "buy"
                ? "bg-user-success text-white"
                : "bg-white text-user-paragraph"
            }`}
          >
            {t("p2p.iWantToBuy")}
          </button>

          <button
            onClick={() => setTradeType("sell")}
            className={`px-4 py-2.5 rounded-[10px] text-sm font-bold transition-all ${
              tradeType === "sell"
                ? "bg-user-error text-white"
                : "bg-white text-user-paragraph"
            }`}
          >
            {t("p2p.iWantToSell")}
          </button>
        </div>

        <div className="mt-6">
          <div className="buy-content max-w-[621px] border border-user-border rounded-[22px] p-5 sm:p-7.5">
            <div className="grid grid-cols-3 sm:grid-cols-12 gap-7.5">
              <div className="col-span-3 sm:col-span-6">
                <label className="user-label">
                  {t("p2p.asset")} <span className="text-user-error">*</span>
                </label>

                <Select
                  value={selectedAsset}
                  onValueChange={(value) => {
                    setSelectedAsset(value);

                    const asset = assets.find(
                      (item) => String(item.id) === String(value),
                    );

                    setSelectedAssetData(asset);
                  }}
                >
                  <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px]">
                    <SelectValue placeholder={t("p2p.selectAsset")} />
                  </SelectTrigger>

                  <SelectContent
                    searchable={true}
                    searchPlaceholder={t("p2p.searchAsset")}
                    searchValue={assetSearchQuery}
                    onSearchChange={setAssetSearchQuery}
                  >
                    <SelectGroup>
                      {filteredAssets.length > 0 ? (
                        filteredAssets.map((asset) => (
                          <SelectItem key={asset?.id} value={asset?.id}>
                            {asset?.name} ({asset?.code})
                          </SelectItem>
                        ))
                      ) : (
                        <div className="px-3 py-2 text-sm">No asset found</div>
                      )}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>

              <div className="col-span-3 sm:col-span-6">
                <label className="user-label">
                  {t("p2p.fiat")} <span className="text-user-error">*</span>
                </label>

                <Select
                  value={selectedFiat}
                  onValueChange={(value) => {
                    setSelectedFiat(value);

                    const fiat = faits.find(
                      (item) => String(item.id) === String(value),
                    );

                    setSelectedFiatData(fiat);
                  }}
                >
                  <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px]">
                    <SelectValue placeholder={t("p2p.selectFiat")} />
                  </SelectTrigger>

                  <SelectContent
                    searchable={true}
                    searchPlaceholder={t("p2p.searchFiat")}
                    searchValue={faitSearchQuery}
                    onSearchChange={setFaitSearchQuery}
                  >
                    <SelectGroup>
                      {filteredFaits.length > 0 ? (
                        filteredFaits.map((fiat) => (
                          <SelectItem key={fiat?.id} value={fiat?.id}>
                            {fiat?.name} ({fiat?.code})
                          </SelectItem>
                        ))
                      ) : (
                        <div className="px-3 py-2 text-sm">No fiat found</div>
                      )}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>

              <div className="col-span-3 sm:col-span-6">
                <label className="user-label">
                  {t("p2p.priceType")}{" "}
                  <span className="text-user-error">*</span>
                </label>

                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 cursor-pointer text-sm text-user-text font-medium">
                    <input
                      type="radio"
                      name="priceType"
                      value="fixed"
                      checked={priceType === "fixed"}
                      onChange={handlePriceTypeChange}
                      className="checkbox-colored"
                    />
                    {t("p2p.fixed")}
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer text-sm text-user-text font-medium">
                    <input
                      type="radio"
                      name="priceType"
                      value="floating"
                      checked={priceType === "floating"}
                      onChange={handlePriceTypeChange}
                      className="checkbox-colored"
                    />
                    {t("p2p.floating")}
                  </label>
                </div>

                {/* Price input */}
                <div className="mt-5">
                  <PriceInput
                    value={price}
                    onChange={setPrice}
                    priceType={priceType}
                    maxDecimals={8}
                  />
                </div>
              </div>
            </div>

            <div className="mt-7.5 flex flex-wrap items-center gap-4.5">
              <div className="min-w-[160px] p-4 bg-[rgba(116,69,255,0.08)] rounded-[12px]">
                <p className="text-user-paragraph text-[12px] font-semibold mb-1">
                  {t("p2p.yourPrice")}
                </p>
                <h5 className="text-user-text text-[16px] font-bold">
                  {selectedFiatData?.symbol} {price}
                </h5>
              </div>
              <div className="min-w-[160px] p-4 bg-[rgba(116,69,255,0.08)] rounded-[12px]">
                <p className="text-user-paragraph text-[12px] font-semibold mb-1">
                  {t("p2p.highestOrderPrice")}
                </p>
                <h5 className="text-user-text text-[16px] font-bold">
                  {selectedFiatData?.symbol} {heightOrderPrice}
                </h5>
              </div>
            </div>

            <button
              onClick={() => {
                if (validateStepOne()) {
                  setStep(2);
                }
              }}
              className="primary-button group w-full mt-[40px]"
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">{t("p2p.next")}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StepOne;
