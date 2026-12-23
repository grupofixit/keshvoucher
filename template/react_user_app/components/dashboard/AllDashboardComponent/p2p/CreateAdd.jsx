"use client";
import infoIcon from "@/assets/dashboard/icon/info-icon.png";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import Image from "next/image";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import AddSuccess from "./AddSuccess";
import P2PDynamicSteps from "./P2PDynamicSteps";
import StepOne from "./StepOne";
import StepThree from "./StepThree";
import StepTwo from "./StepTwo";

export default function CreateAdd() {
  const network = new NetworkService();
  const [step, setStep] = useState(1);
  const [tradeType, setTradeType] = useState("buy");
  const [price, setPrice] = useState("1");
  const [selectedAsset, setSelectedAsset] = useState("");
  const [selectedFiat, setSelectedFiat] = useState("");
  const [selectedAssetData, setSelectedAssetData] = useState(null);
  const [selectedFiatData, setSelectedFiatData] = useState(null);
  const [timeLimit, setTimeLimit] = useState("");
  const [selectedPaymentMethodsId, setSelectedPaymentMethodsId] = useState([]);
  const [totalAmount, setTotalAmount] = useState("");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [description, setDescription] = useState("");
  const [autoResponse, setAutoResponse] = useState("");
  const [loading, setLoading] = useState(false);
  const [responseData, setResponseData] = useState(null);
  const [eligibleUser, setEligibleUser] = useState(null);
  const [eligibleUserLoading, setEligibleUserLoading] = useState(false);
  const t = useT();
  // console.log("eligibleUser", eligibleUser);
  // console.log("asset_currency_id", selectedAsset);
  // console.log("fiat_currency_id", selectedFiat);
  // console.log("type", tradeType);
  // console.log("min_amount", minAmount);
  // console.log("max_amount", maxAmount);
  // console.log("price", price);
  // console.log("payment_duration", timeLimit);
  // console.log("description", description);
  // console.log("auto_response_message", autoResponse);
  // console.log("payment_method_ids", selectedPaymentMethodsId);

  const steps = [
    t("p2p.setTypePrice"),
    t("p2p.setTotalAmountPaymentMethod"),
    t("p2p.setRemarksAutomaticResponse"),
  ];

  //fetch eligible user
  const fetchEligibleUser = async () => {
    setEligibleUserLoading(true);
    try {
      const res = await network.get(ApiPath.p2pEligibleUser);
      setEligibleUser(res?.data?.data);
    } finally {
      setEligibleUserLoading(false);
    }
  };

  // if reload any step show a alert
  useEffect(() => {
    const handleBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, []);

  //handle create add
  const handleCreateAdd = async () => {
    try {
      setLoading(true);
      const requestBody = {
        total_amount: totalAmount,
        asset_currency_id: selectedAsset,
        fiat_currency_id: selectedFiat,
        type: tradeType,
        min_amount: minAmount,
        max_amount: maxAmount,
        price: price,
        payment_duration: timeLimit,
        description: description,
        auto_response_message: autoResponse,
        payment_method_ids: selectedPaymentMethodsId,
      };
      const res = await network.post(ApiPath.p2pAdsCreate, requestBody);
      if (res.status === "completed") {
        toast.success("P2P add created successfully!");
        setResponseData(res.data.data);
        setStep(4);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEligibleUser();
  }, []);

  return (
    <div>
      {eligibleUser === null ? null : eligibleUser?.eligible ? (
        <div className="w-full">
          {step !== 4 && <P2PDynamicSteps step={step} steps={steps} />}

          <div className="mt-9">
            {step === 1 && (
              <StepOne
                setStep={setStep}
                tradeType={tradeType}
                setTradeType={setTradeType}
                setPrice={setPrice}
                selectedAsset={selectedAsset}
                selectedFiat={selectedFiat}
                setSelectedAsset={setSelectedAsset}
                setSelectedFiat={setSelectedFiat}
                price={price}
                selectedAssetData={selectedAssetData}
                setSelectedAssetData={setSelectedAssetData}
                selectedFiatData={selectedFiatData}
                setSelectedFiatData={setSelectedFiatData}
              />
            )}

            {step === 2 && (
              <StepTwo
                setStep={setStep}
                tradeType={tradeType}
                selectedAssetData={selectedAssetData}
                selectedFiatData={selectedFiatData}
                timeLimit={timeLimit}
                setTimeLimit={setTimeLimit}
                selectedPaymentMethodsId={selectedPaymentMethodsId}
                setSelectedPaymentMethodsId={setSelectedPaymentMethodsId}
                totalAmount={totalAmount}
                setTotalAmount={setTotalAmount}
                minAmount={minAmount}
                setMinAmount={setMinAmount}
                maxAmount={maxAmount}
                setMaxAmount={setMaxAmount}
              />
            )}

            {step === 3 && (
              <StepThree
                setStep={setStep}
                description={description}
                setDescription={setDescription}
                autoResponse={autoResponse}
                setAutoResponse={setAutoResponse}
                handleCreateAdd={handleCreateAdd}
                loading={loading}
              />
            )}

            {step === 4 && <AddSuccess responseData={responseData} />}
          </div>
        </div>
      ) : (
        <div className="max-w-[514px] mx-auto border border-[#FA0] bg-[rgba(255,170,0,0.10)] p-4 rounded-[16px]">
          <div className="flex gap-3 items-center mb-5">
            <Image
              src={infoIcon}
              alt="alert"
              width={124}
              height={124}
              className="w-[40px] h-[40px]"
            />
            <div>
              <h5 className="text-user-text text-[20px] font-semibold">
                You Are Not Eligible to Post Ads
              </h5>
              <p className="text-user-error text-[14px] font-bold">
                Please fulfill the following requirements:
              </p>
            </div>
          </div>

          <ul className="!list-disc !list-inside">
            {eligibleUser?.reasons?.map((item, index) => (
              <li className="text-[14px] font-medium mb-2" key={index}>
                {item}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
