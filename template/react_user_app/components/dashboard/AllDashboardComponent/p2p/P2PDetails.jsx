"use client";
import MethodSelect from "@/components/common/MethodSelect";
import UserBadge from "@/components/common/UserBadge";
import { Spinner } from "@/components/ui/spinner";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import AddPaymentMethod from "./AddPaymentMethod";
import P2PDetailsSkeleton from "./P2PDetailsSkeleton";

const P2PDetails = () => {
  const networkService = new NetworkService();
  const params = useParams();
  const id = params?.id;
  const [amount, setAmount] = useState("");
  const [selectedCrypto, setSelectedCrypto] = useState(null);
  const [selectedMethod, setSelectedMethod] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [addDetails, setAddDetails] = useState(null);
  const [loading, setLoading] = useState(false);
  const [buyLoading, setBuyLoading] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [receiveAmount, setReceiveAmount] = useState("");
  const [myPaymentMethods, setMyPaymentMethods] = useState([]);
  const router = useRouter();
  const t = useT();
  const isBuyAd = String(addDetails?.ad_type || "").toLowerCase() === "buy";

  const formatDecimalInput = (num, maxDecimals = 8) => {
    const fixed = Number(num).toFixed(maxDecimals);
    const trimmed = fixed.replace(/\.?0+$/, "");
    return trimmed === "" ? "0" : trimmed;
  };

  //fetch add details
  const fetchAddDetails = async () => {
    setLoading(true);
    try {
      const res = await networkService.get(ApiPath.p2pMarketplaceDetails(id));
      if (res.status === "completed") {
        setAddDetails(res.data.data);
      }
    } finally {
      setLoading(false);
    }
  };

  //fetch all payment methods
  const fetchMyPaymentMethods = async () => {
    try {
      const res = await networkService.get(ApiPath.myPaymentMethodList(id));
      if (res.status === "completed") {
        setMyPaymentMethods(res.data.data);
      }
    } finally {
    }
  };

  //handle pay amount change
  const handlePayAmountChange = (e) => {
    const value = e.target.value;
    if (!/^\d*\.?\d*$/.test(value)) return;

    setPayAmount(value);

    if (!value || !addDetails?.raw_price) {
      setReceiveAmount("");
      return;
    }

    const input = parseFloat(value);
    if (isNaN(input)) {
      setReceiveAmount("");
      return;
    }

    const price = parseFloat(addDetails?.raw_price);
    if (!price) {
      setReceiveAmount("");
      return;
    }

    const result = isBuyAd ? input * price : input / price;

    setReceiveAmount(formatDecimalInput(result, 8));
  };

  //handle receive amount change
  const handleReceiveAmountChange = (e) => {
    const value = e.target.value;
    if (!/^\d*\.?\d*$/.test(value)) return;

    setReceiveAmount(value);

    if (!value || !addDetails?.raw_price) {
      setPayAmount("");
      return;
    }

    const input = parseFloat(value);
    if (isNaN(input)) {
      setPayAmount("");
      return;
    }

    const price = parseFloat(addDetails?.raw_price);
    if (!price) {
      setPayAmount("");
      return;
    }

    const result = isBuyAd ? input / price : input * price;

    setPayAmount(formatDecimalInput(result, 8));
  };

  // Payment method options
  const paymentMethods =
    myPaymentMethods?.payment_methods?.map((item) => ({
      name: item?.payment_method?.name,
      value: item?.payment_method?.id,
    })) || [];

  //handle buy now
  const handleBuyNow = async () => {
    if (!payAmount) return toast.error("Please enter an amount");
    if (!selectedMethod) return toast.error("Please select a payment method");
    try {
      setBuyLoading(true);
      const requestBody = {
        payment_method_id: selectedMethod,
        fiat_amount: isBuyAd ? receiveAmount : payAmount,
        asset_amount: isBuyAd ? payAmount : receiveAmount,
        ad_id: id,
      };
      const res = await networkService.post(
        ApiPath.p2pOrderCreate,
        requestBody,
      );
      if (res.status === "completed") {
        toast.success(res.data.message);
        router.push(
          `/dashboard/p2p/p2p-trading/order-details?id=${res?.data?.data?.id}`,
        );
      }
    } finally {
      setBuyLoading(false);
    }
  };

  useEffect(() => {
    if (id) {
      fetchAddDetails();
    }
  }, [id]);

  useEffect(() => {
    if (id) {
      fetchMyPaymentMethods();
    }
  }, [id]);

  if (loading) return <P2PDetailsSkeleton />;

  return (
    <div className="max-w-[1088px] mx-auto">
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-7 2xl:gap-15">
        <div className="border border-user-border rounded-[22px] p-5 sm:p-[30px]">
          <div className="flex items-start gap-4 mb-7.5">
            <div className="relative inline-block">
              <div className="inline-flex items-center justify-center h-10 w-10 rounded-full bg-[rgba(45,45,45,0.70)] text-white text-[18px] font-bold">
                {addDetails?.advertiser?.avatar_text}
              </div>
              {/* <span className="block h-2.5 w-2.5 bg-[#ADADAD] rounded-full border border-white absolute bottom-0 right-0"></span> */}
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h3 className="text-user-text text-[16px] font-bold mb-2">
                  {addDetails?.advertiser?.username}
                </h3>
                <div>
                  {addDetails?.advertiser?.is_verified_trader === true ? (
                    <UserBadge badgeType="verified" />
                  ) : null}
                </div>
              </div>
              <p className="text-user-paragraph text-[13px] font-medium mb-1">
                {addDetails?.completed_orders} orders |{" "}
                {addDetails?.completion_rate >= 0
                  ? addDetails?.completion_rate + "%"
                  : "0%"}{" "}
                completion
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-7.5 mb-7.5">
            <div>
              <p className="text-user-paragraph text-[13px] font-medium">
                {t("p2p.available")}
              </p>
              <h6 className="text-user-text text-[13px] font-semibold">
                {addDetails?.total_amount}
              </h6>
            </div>
            <div className="relative sm:after:absolute sm:after:top-1/2 sm:after:-translate-1/2 sm:rtl:after:right-[-25%] sm:ltr:after:left-[-25%] sm:after:w-[2px] sm:after:h-[22px] sm:after:bg-user-border sm:before:absolute sm:before:top-1/2 sm:before:-translate-1/2 sm:rtl:before:left-[-5%] sm:ltr:before:right-[-5%] sm:before:w-[2px] sm:before:h-[22px] sm:before:bg-user-border">
              <p className="text-user-paragraph text-[13px] font-medium">
                {t("p2p.paymentTimeLimit")}
              </p>
              <h6 className="text-user-text text-[13px] font-semibold">
                {addDetails?.response_time}
              </h6>
            </div>
            <div>
              <p className="text-user-paragraph text-[13px] font-medium">
                {t("p2p.avgReleaseTime")}
              </p>
              <h6 className="text-user-text text-[13px] font-semibold">
                {addDetails?.average_release_time}
              </h6>
            </div>
          </div>
          <div>
            <h3 className="text-user-text text-[16px] font-bold mb-5 pb-3 border-b border-user-border">
              {t("p2p.advertisersTerms")}
            </h3>
            <p className="text-user-paragraph text-[14px] font-medium">
              {addDetails?.description}
            </p>
          </div>
        </div>
        <div className="border border-user-border rounded-[22px] p-5 sm:p-[30px]">
          <h5 className="text-user-text text-[16px] font-semibold mb-7.5">
            {t("p2p.price")}:{" "}
            <span className="text-user-success font-bold">
              {addDetails?.price}
            </span>
          </h5>
          <div>
            <div className="space-y-5 sm:space-y-5">
              <div className="border border-user-border rounded-[16px] p-4">
                <p className="text-[rgba(45,45,45,0.60)] text-[14px] font-semibold mb-3.5">
                  {isBuyAd ? t("p2p.youSell") : t("p2p.youPay")}
                </p>
                <div className="flex justify-between gap-3 items-center">
                  <div className="w-full">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={payAmount}
                      onChange={handlePayAmountChange}
                      placeholder="0.00"
                      className="h-[48px] w-full text-user-text text-[18px] font-bold focus:outline-none focus:ring-0 focus:border-transparent"
                    />
                  </div>
                  <div className="rtl:border-r ltr:border-l border-user-border rtl:pr-3 ltr:pl-3 rtl:ml-3 ltr:mr-3">
                    {isBuyAd ? (
                      <div className="flex gap-2 items-center">
                        {addDetails?.asset_currency?.icon ? (
                          <Image
                            src={addDetails?.asset_currency?.icon}
                            alt="usd"
                            width={20}
                            height={20}
                            className="w-[16px] h-[16px] object-cover rounded-full"
                          />
                        ) : (
                          <div className="w-[16px] h-[16px] rounded-full bg-[#9280FD] flex items-center justify-center text-white text-[12px] font-bold">
                            {addDetails?.asset_currency?.symbol}
                          </div>
                        )}
                        <p className="text-user-text text-[14px] font-semibold">
                          {addDetails?.asset_currency?.code}
                        </p>
                      </div>
                    ) : (
                      <div className="flex gap-2 items-center">
                        {addDetails?.fiat_currency?.icon ? (
                          <Image
                            src={addDetails?.fiat_currency?.icon}
                            alt="usd"
                            width={20}
                            height={20}
                            className="w-[16px] h-[16px] object-cover rounded-full"
                          />
                        ) : (
                          <div className="w-[16px] h-[16px] rounded-full bg-[#9280FD] flex items-center justify-center text-white text-[12px] font-bold">
                            {addDetails?.fiat_currency?.symbol}
                          </div>
                        )}
                        <p className="text-user-text text-[14px] font-semibold">
                          {addDetails?.fiat_currency?.code}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <div className="border border-user-border rounded-[16px] p-4">
                <p className="text-[rgba(45,45,45,0.60)] text-[14px] font-semibold mb-3.5">
                  {t("p2p.youReceive")}
                </p>
                <div className="flex justify-between items-center">
                  <div className="w-full">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={receiveAmount}
                      onChange={handleReceiveAmountChange}
                      placeholder="0.00"
                      className="h-[48px] w-full text-user-text text-[18px] font-bold focus:outline-none focus:ring-0 focus:border-transparent"
                    />
                  </div>
                  <div className="rtl:border-r ltr:border-l border-user-border rtl:pr-3 ltr:pl-3">
                    {isBuyAd ? (
                      <div className="flex gap-2 items-center">
                        {addDetails?.fiat_currency?.icon ? (
                          <Image
                            src={addDetails?.fiat_currency?.icon}
                            alt="usd"
                            width={20}
                            height={20}
                            className="w-[16px] h-[16px] object-cover rounded-full"
                          />
                        ) : (
                          <div className="w-[16px] h-[16px] rounded-full bg-[#9280FD] flex items-center justify-center text-white text-[12px] font-bold">
                            {addDetails?.fiat_currency?.symbol}
                          </div>
                        )}
                        <p className="text-user-text text-[14px] font-semibold">
                          {addDetails?.fiat_currency?.code}
                        </p>
                      </div>
                    ) : (
                      <div className="flex gap-2 items-center">
                        {addDetails?.asset_currency?.icon ? (
                          <Image
                            src={addDetails?.asset_currency?.icon}
                            alt="usd"
                            width={20}
                            height={20}
                            className="w-[16px] h-[16px] object-cover rounded-full"
                          />
                        ) : (
                          <div className="w-[16px] h-[16px] rounded-full bg-[#9280FD] flex items-center justify-center text-white text-[12px] font-bold">
                            {addDetails?.asset_currency?.symbol}
                          </div>
                        )}
                        <p className="text-user-text text-[14px] font-semibold">
                          {addDetails?.asset_currency?.code}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <p className="text-user-error text-[13px] font-medium">
                <span className="font-bold">{t("p2p.orderLimit")} : </span>
                {addDetails?.raw_order_limit?.min}{" "}
                {addDetails?.fiat_currency?.code} -
                {addDetails?.raw_order_limit?.max}{" "}
                {addDetails?.fiat_currency?.code}
              </p>
              <div className="">
                <label className="user-label">{t("p2p.paymentMethod")}</label>
                <MethodSelect
                  options={paymentMethods}
                  selectedOption={selectedMethod}
                  onSelectOption={setSelectedMethod}
                  onAddNew={() => setShowAddModal(true)}
                />
              </div>
              <div className="flex flex-row items-center gap-3">
                <div className="w-full">
                  <Link
                    href="/dashboard/p2p/p2p-trading"
                    className="group primary-button w-full primary-border !rounded-[10px]"
                  >
                    <span className="primary-button-hover-effect"></span>
                    <span className="primary-button-text">
                      {t("p2p.cancel")}
                    </span>
                  </Link>
                </div>
                <div className="w-full">
                  {isBuyAd ? (
                    <button
                      className="group primary-button primary-error w-full !rounded-[10px]"
                      onClick={handleBuyNow}
                      disabled={buyLoading}
                    >
                      <span className="primary-button-hover-effect primary-button-hover-effect-error"></span>
                      <span className="primary-button-text">
                        {buyLoading ? (
                          <div className="flex items-center gap-2">
                            <Spinner />
                            {t("p2p.selling")}
                          </div>
                        ) : (
                          t("p2p.sellNow")
                        )}
                      </span>
                    </button>
                  ) : (
                    <button
                      className="group primary-button w-full !rounded-[10px]"
                      onClick={handleBuyNow}
                      disabled={buyLoading}
                    >
                      <span className="primary-button-hover-effect"></span>
                      <span className="primary-button-text">
                        {buyLoading ? (
                          <div className="flex items-center gap-2">
                            <Spinner />
                            {t("p2p.buying")}
                          </div>
                        ) : (
                          t("p2p.buyNow")
                        )}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      {/* Add Payment Method Modal */}
      <AddPaymentMethod
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        refreshList={fetchMyPaymentMethods}
        isP2PDetails={true}
        fiatCurrencyID={addDetails?.fiat_currency?.id}
      />
    </div>
  );
};

export default P2PDetails;
