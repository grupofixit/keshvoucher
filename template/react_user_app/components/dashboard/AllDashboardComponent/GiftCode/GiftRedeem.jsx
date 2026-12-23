"use client";
import { Spinner } from "@/components/ui/spinner";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "react-toastify";

const GiftRedeem = () => {
  const network = new NetworkService();
  const [giftCode, setGiftCode] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const t = useT();

  // handle redeem gift code
  const handleRedeemGiftCode = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      const requestBody = {
        code: giftCode,
      };
      const res = await network.post(ApiPath.redeemGiftCode, requestBody);
      if (res.status === "completed") {
        toast.success("Gift code redeemed successfully!");
        setGiftCode("");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-[514px] mx-auto">
      <form onSubmit={handleRedeemGiftCode} className="grid grid-cols-12 gap-7">
        <div className="col-span-12">
          <label className="user-label">
            {t("label.giftCode")} <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            className="user-input"
            value={giftCode}
            onChange={(e) => setGiftCode(e.target.value)}
          />
          <p className="text-user-text text-[13px] font-semibold mt-3 bg-yellow-200 px-3 py-2 rounded-lg">
            {t("title.giftRedeemNote")}
          </p>
        </div>
        <div className="col-span-12">
          <button
            className="group primary-button w-full"
            type="submit"
            disabled={loading}
          >
            <span className="primary-button-hover-effect"></span>
            <span className="primary-button-text">
              {loading ? (
                <div className="flex items-center gap-2">
                  <Spinner />
                  {t("buttonText.redeeming")}
                </div>
              ) : (
                t("buttonText.redeem")
              )}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
};

export default GiftRedeem;
