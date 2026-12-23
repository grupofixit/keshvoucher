"use client";
import defaultWalletIcon from "@/assets/dashboard/icon/wallet-default.jpg";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { getSettingValue } from "@/utils/utils";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";

const CreatePaymentLink = () => {
  const networkService = new NetworkService();
  const [selectAmount, setSelectAmount] = useState("");
  const [selectedCurrency, setSelectedCurrency] = useState("");
  const [currencies, setCurrencies] = useState([]);
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const { settings } = useSettings();
  const siteCurrency = getSettingValue(settings, "site_currency");
  const siteCurrencySymbol = getSettingValue(settings, "currency_symbol");
  const t = useT();
  const router = useRouter();

  // fetch all currency list
  const fetchCurrencyList = async () => {
    try {
      const res = await networkService.globalGet(ApiPath.allCurrency);
      if (res.status === "completed") {
        setCurrencies(res.data.data);
      }
    } finally {
    }
  };

  //handle submit payment link
  const handleSubmitPaymentLink = async () => {
    setLoading(true);
    try {
      const requestBody = {
        amount: selectAmount,
        currency: selectedCurrency,
        notes: notes,
      };
      const res = await networkService.post(
        ApiPath.createPaymentLink,
        requestBody
      );
      if (res.status === "completed") {
        toast.success("Payment link created successfully!");
        router.push("/dashboard/payment-links");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCurrencyList();
  }, []);

  return (
    <div>
      <div className="max-w-[514px] mx-auto mt-[30px]">
        <div className="bg-[#fff2a7] px-3 py-2 rounded-md mb-3">
          <p className="text-user-text text-[14px] font-medium">
            {t("title.paymentLinkNote")}
          </p>
        </div>
        <div className="grid grid-cols-12 gap-7">
          <div className="col-span-12">
            <label className="user-label">{t("title.amount")}</label>
            <input
              type="text"
              className="user-input"
              value={selectAmount}
              onChange={(e) => setSelectAmount(e.target.value)}
            />
          </div>
          <div className="col-span-12">
            <label className="user-label">{t("title.currency")}</label>
            <Select
              onValueChange={(value) => setSelectedCurrency(value)}
              value={selectedCurrency || ""}
            >
              <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px] text-user-text focus:outline-none focus:shadow-outline">
                <SelectValue placeholder={t("placeholder.selectCurrency")} />
              </SelectTrigger>

              <SelectContent className="rounded-[16px]">
                <SelectGroup>
                  <SelectLabel>
                    {t("placeholder.availableCurrencies")}
                  </SelectLabel>
                  <SelectItem value={siteCurrency}>
                    <div className="flex items-center gap-2">
                      <div className="w-[18px] h-[18px] rounded-full border border-gray-300 flex items-center justify-center">
                        {siteCurrencySymbol}
                      </div>
                      <span>{siteCurrency}</span>
                    </div>
                  </SelectItem>
                  {currencies.map((currency) => (
                    <SelectItem
                      key={currency.id}
                      value={currency.code.toString()}
                    >
                      <div className="flex items-center gap-2">
                        <div>
                          <Image
                            src={currency.icon || defaultWalletIcon}
                            alt="wallet"
                            width={24}
                            height={24}
                            unoptimized
                            className="w-[18px] h-[18px] rounded-full"
                          />
                        </div>
                        {currency.name}
                      </div>
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
          <div className="col-span-12">
            <label htmlFor="subject" className="user-label">
              {t("title.yourNote")}
            </label>
            <div>
              <div className="relative">
                <textarea
                  className="user-textarea"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>
          </div>
          {/* Button */}
          <div className="col-span-12">
            <button
              className="group primary-button w-full"
              onClick={handleSubmitPaymentLink}
              disabled={loading}
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">
                {loading ? (
                  <div className="flex items-center gap-2">
                    <Spinner />
                    {t("buttonText.creatingLink")}
                  </div>
                ) : (
                  t("buttonText.createLink")
                )}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CreatePaymentLink;
