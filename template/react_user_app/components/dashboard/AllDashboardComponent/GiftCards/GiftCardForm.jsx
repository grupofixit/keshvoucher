"use client";
import CommonModal from "@/components/common/CommonModal";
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
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import GiftCardFormSkeleton from "./GiftCardFormSkeleton";

const GiftCardForm = ({ giftCardDetails }) => {
  const network = new NetworkService();
  const [selectedAmount, setSelectedAmount] = useState("");
  const [selectedCountry, setSelectedCountry] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [inputDetailsModal, setInputDetailsModal] = useState(false);
  const [successModal, setSuccessModal] = useState(false);
  const [giftCardsCountries, setGiftCardsCountries] = useState([]);
  const [giftCardsCountriesLoading, setGiftCardsCountriesLoading] =
    useState(false);
  const [loading, setLoading] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [countrySearchQuery, setCountrySearchQuery] = useState("");
  const [successResponse, setSuccessResponse] = useState(null);
  const t = useT();

  // Get selected country details
  const selectedCountryDetails = useMemo(() => {
    return giftCardsCountries.find(
      (country) => country?.code === selectedCountry,
    );
  }, [selectedCountry, giftCardsCountries]);

  // Get dial code
  const dialCode = useMemo(() => {
    return selectedCountryDetails?.dial_code || "+880";
  }, [selectedCountryDetails]);

  // Filter countries based on search query
  const filteredCountries = useMemo(() => {
    if (!countrySearchQuery) return giftCardsCountries;

    return giftCardsCountries.filter((country) =>
      country?.name?.toLowerCase().includes(countrySearchQuery.toLowerCase()),
    );
  }, [giftCardsCountries, countrySearchQuery]);

  // Calculate unit price (amount * exchange rate)
  const unitPrice = useMemo(() => {
    if (
      !selectedAmount ||
      !giftCardDetails?.recipientCurrencyToSenderCurrencyExchangeRate
    ) {
      return 0;
    }
    return (
      parseFloat(selectedAmount) *
      parseFloat(giftCardDetails.recipientCurrencyToSenderCurrencyExchangeRate)
    );
  }, [selectedAmount, giftCardDetails]);

  // Calculate total fee (senderFee + order_charge) * quantity
  const totalFee = useMemo(() => {
    const senderFee = parseFloat(giftCardDetails?.senderFee || 0);
    const orderCharge = parseFloat(giftCardDetails?.order_charge || 0);
    const quantityValue = parseFloat(quantity || 1);
    return (senderFee + orderCharge) * quantityValue;
  }, [giftCardDetails, quantity]);

  // Calculate subtotal (quantity * unit price)
  const subtotal = useMemo(() => {
    return quantity * unitPrice;
  }, [quantity, unitPrice]);

  // Calculate total (subtotal + total fee)
  const total = useMemo(() => {
    return subtotal + totalFee;
  }, [subtotal, totalFee]);

  // fetch gift cards countries
  const fetchGiftCardsCountries = async () => {
    setGiftCardsCountriesLoading(true);
    try {
      const res = await network.globalGet(ApiPath.allCountry);
      setGiftCardsCountries(res.data.data);

      if (res.data.data && res.data.data.length > 0) {
        setSelectedCountry(res.data.data[0].code);
      }
    } finally {
      setGiftCardsCountriesLoading(false);
    }
  };

  //effects
  useEffect(() => {
    fetchGiftCardsCountries();
  }, []);

  // loading
  if (!giftCardDetails) {
    return <GiftCardFormSkeleton />;
  }

  // handle continue
  const handleContinue = () => {
    if (!selectedAmount) {
      toast.error("Please select an amount");
      return;
    }
    if (!email) {
      toast.error("Please enter your email");
      return;
    }
    if (!selectedCountry) {
      toast.error("Please select a country");
      return;
    }
    if (!phone) {
      toast.error("Please enter your phone number");
      return;
    }
    if (!name) {
      toast.error("Please enter your name");
      return;
    }
    if (!quantity || quantity < 1) {
      toast.error("Please select a valid quantity");
      return;
    }
    setInputDetailsModal(true);
  };

  // pay now
  const payNow = async () => {
    try {
      setLoading(true);
      const requestBody = {
        product_id: giftCardDetails?.productId,
        quantity: quantity,
        recipient_email: email,
        sender_name: name,
        unit_price: selectedAmount,
        country_code: selectedCountry,
        phone_number: `${dialCode}${phone}`,
      };
      const res = await network.post(ApiPath.giftCardPayment, requestBody);
      if (res.status === "completed") {
        setSuccessResponse(res?.data?.data);
        toast.success(res?.data?.message);
        setInputDetailsModal(false);
        setSuccessModal(true);
        setSelectedAmount("");
        setEmail("");
        setPhone("");
        setName("");
        setQuantity(1);
      } else {
        setInputDetailsModal(false);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="border border-[rgba(45,45,45,0.16)] rounded-[22px] p-4 sm:p-7.5">
        <div className="grid grid-cols-12 gap-6">
          {giftCardDetails?.denominationType === "FIXED" ? (
            <div className="col-span-12">
              <label className="user-label">
                {t("allGiftCards.amount")}{" "}
                <span className="text-red-500">*</span>
              </label>
              <div className="flex flex-wrap gap-2">
                {giftCardDetails?.fixedRecipientDenominations?.map(
                  (denomination) => (
                    <button
                      key={denomination}
                      onClick={() => setSelectedAmount(denomination)}
                      className={`px-5 py-2 rounded-[10px] text-sm font-semibold transition-all ${
                        selectedAmount === denomination
                          ? "bg-user-primary text-white border-2 border-user-primary"
                          : "bg-white border-2 border-[rgba(45,45,45,0.16)] text-user-paragraph"
                      }`}
                    >
                      {denomination} {giftCardDetails?.recipientCurrencyCode}
                    </button>
                  ),
                )}
              </div>
            </div>
          ) : (
            <div className="col-span-12">
              <label className="user-label">
                {t("allGiftCards.chooseAmountBetween")}{" "}
                {giftCardDetails?.minRecipientDenomination}{" "}
                {giftCardDetails?.recipientCurrencyCode} -{" "}
                {giftCardDetails?.maxRecipientDenomination}{" "}
                {giftCardDetails?.recipientCurrencyCode}{" "}
                <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                className="user-input"
                value={selectedAmount}
                onChange={(e) => setSelectedAmount(e.target.value)}
                min={giftCardDetails?.minRecipientDenomination}
                max={giftCardDetails?.maxRecipientDenomination}
              />
            </div>
          )}

          <div className="col-span-12">
            <label className="user-label">
              {t("allGiftCards.email")} <span className="text-red-500">*</span>
            </label>
            <input
              type="email"
              className="user-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="col-span-12">
            <label className="user-label">
              {t("allGiftCards.country")}{" "}
              <span className="text-red-500">*</span>
            </label>
            <Select
              value={selectedCountry}
              onValueChange={(value) => setSelectedCountry(value)}
            >
              <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px] text-user-text">
                <SelectValue placeholder={t("allGiftCards.selectCountry")} />
              </SelectTrigger>
              <SelectContent
                className="rounded-[16px]"
                searchable={true}
                searchPlaceholder={t("allGiftCards.searchCountry")}
                searchValue={countrySearchQuery}
                onSearchChange={setCountrySearchQuery}
              >
                <SelectGroup>
                  <SelectLabel>
                    {t("allGiftCards.availableCountries")}
                  </SelectLabel>
                  {filteredCountries?.length > 0 ? (
                    filteredCountries.map((country, index) => (
                      <SelectItem key={index} value={country?.code}>
                        {country?.name}
                      </SelectItem>
                    ))
                  ) : (
                    <div className="px-3 py-2 text-sm text-muted-foreground">
                      No countries found
                    </div>
                  )}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
          <div className="col-span-12">
            <label className="user-label">
              {t("allGiftCards.phone")} <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <div className="absolute top-1/2 -translate-y-1/2 rtl:right-3 ltr:left-3 z-10">
                <p className="text-user-text text-[14px] font-semibold">
                  {dialCode}
                </p>
              </div>
              <input
                type="text"
                className="user-input rtl:!pr-14 ltr:!pl-14"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="1234567890"
              />
            </div>
          </div>
          <div className="col-span-12 sm:col-span-6">
            <label className="user-label">
              {t("allGiftCards.name")} <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              className="user-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="col-span-12 sm:col-span-6">
            <label className="user-label">
              {t("allGiftCards.quantity")}{" "}
              <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <div className="absolute top-1/2 -translate-y-1/2 rtl:right-1.5 ltr:left-1.5">
                <button
                  onClick={() => setQuantity(Math.max(1, quantity - 1))}
                  className="w-9 h-9 flex items-center justify-center rounded-lg bg-[rgba(45,45,45,0.10)] text-user-paragraph hover:border-user-primary transition-all"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    fill="none"
                  >
                    <path
                      d="M13.0016 7.80078H2.60156"
                      stroke="#596A6E"
                      strokeWidth="1.56"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              </div>
              <input
                type="text"
                value={quantity}
                readOnly
                className="user-input text-center w-20"
              />
              <div className="absolute top-1/2 -translate-y-1/2 rtl:left-1.5 ltr:right-1.5">
                <button
                  onClick={() => setQuantity(quantity + 1)}
                  className="w-9 h-9 flex items-center justify-center rounded-lg bg-user-primary text-white hover:opacity-90 transition-all"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    fill="none"
                  >
                    <path
                      d="M7.80156 2.59961V12.9996M13.0016 7.79961H2.60156"
                      stroke="white"
                      strokeWidth="1.56"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              </div>
            </div>
          </div>
          <div className="col-span-12">
            <button
              className="group primary-button w-full"
              onClick={handleContinue}
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">
                {t("allGiftCards.buyNow")}
              </span>
            </button>
          </div>
        </div>
      </div>
      <CommonModal
        isOpen={inputDetailsModal}
        onClose={() => setInputDetailsModal(false)}
        title={t("allGiftCards.reviewDetails")}
        modalWidth="514px"
      >
        <div className="border border-[rgba(45,45,45,0.16)] rounded-[12px] py-3 sm:py-5 px-5 sm:px-7.5">
          <div>
            <div className="border-b border-[rgba(45,45,45,0.16)] py-2 sm:py-4 flex flex-col sm:flex-row justify-between sm:items-center">
              <p className="text-user-paragraph text-[14px] font-semibold">
                {t("allGiftCards.productName")}
              </p>
              <h6 className="text-user-success text-[14px] font-bold">
                {giftCardDetails?.productName}
              </h6>
            </div>
            <div className="border-b border-[rgba(45,45,45,0.16)] py-2 sm:py-4 flex flex-col sm:flex-row justify-between sm:items-center">
              <p className="text-user-paragraph text-[14px] font-semibold">
                {t("allGiftCards.email")}
              </p>
              <h6 className="text-user-text text-[14px] font-bold">{email}</h6>
            </div>
            <div className="border-b border-[rgba(45,45,45,0.16)] py-2 sm:py-4 flex flex-col sm:flex-row justify-between sm:items-center">
              <p className="text-user-paragraph text-[14px] font-semibold">
                {t("allGiftCards.phone")}
              </p>
              <h6 className="text-user-text text-[14px] font-bold">
                {dialCode}
                {phone}
              </h6>
            </div>
            <div className="border-b border-[rgba(45,45,45,0.16)] py-2 sm:py-4 flex flex-col sm:flex-row justify-between sm:items-center">
              <p className="text-user-paragraph text-[14px] font-semibold">
                {t("allGiftCards.name")}
              </p>
              <h6 className="text-user-text text-[14px] font-bold">{name}</h6>
            </div>
            <div className="border-b border-[rgba(45,45,45,0.16)] py-2 sm:py-4 flex flex-col sm:flex-row justify-between sm:items-center">
              <p className="text-user-paragraph text-[14px] font-semibold">
                {t("allGiftCards.unitPrice")}
              </p>
              <h6 className="text-user-text text-[14px] font-bold">
                {unitPrice.toFixed(2)} {giftCardDetails?.senderCurrencyCode} (
                {selectedAmount} {giftCardDetails?.recipientCurrencyCode})
              </h6>
            </div>
            <div className="border-b border-[rgba(45,45,45,0.16)] py-2 sm:py-4 flex flex-col sm:flex-row justify-between sm:items-center">
              <p className="text-user-paragraph text-[14px] font-semibold">
                {t("allGiftCards.quantity")}
              </p>
              <h6 className="text-user-text text-[14px] font-bold">
                {quantity}
              </h6>
            </div>
            <div className="border-b border-[rgba(45,45,45,0.16)] py-2 sm:py-4 flex flex-col sm:flex-row justify-between sm:items-center">
              <p className="text-user-paragraph text-[14px] font-semibold">
                {t("allGiftCards.subtotal")}
              </p>
              <h6 className="text-user-text text-[14px] font-bold">
                {subtotal.toFixed(2)} {giftCardDetails?.senderCurrencyCode}
              </h6>
            </div>
            <div className="border-b border-[rgba(45,45,45,0.16)] py-2 sm:py-4 flex flex-col sm:flex-row justify-between sm:items-center">
              <p className="text-user-paragraph text-[14px] font-semibold">
                {t("allGiftCards.totalFee")}
              </p>
              <h6 className="text-user-text text-[14px] font-bold">
                {totalFee.toFixed(2)} {giftCardDetails?.senderCurrencyCode}
              </h6>
            </div>
            <div className="py-2 sm:py-4 flex flex-col sm:flex-row justify-between sm:items-center">
              <p className="text-user-paragraph text-[14px] font-semibold">
                {t("allGiftCards.total")}
              </p>
              <h6 className="text-user-text text-[14px] font-bold">
                {total.toFixed(2)} {giftCardDetails?.senderCurrencyCode}
              </h6>
            </div>
            <div className="mt-3">
              <button
                className="group primary-button w-full"
                disabled={loading}
                onClick={payNow}
              >
                <span className="primary-button-hover-effect"></span>
                <span className="primary-button-text">
                  {loading ? (
                    <div className="flex items-center gap-2">
                      <Spinner />
                      {t("allGiftCards.payingNow")}
                    </div>
                  ) : (
                    t("allGiftCards.payNow")
                  )}
                </span>
              </button>
            </div>
          </div>
        </div>
      </CommonModal>
      <CommonModal
        isOpen={successModal}
        onClose={() => setSuccessModal(false)}
        footer={false}
        title={t("allGiftCards.sendGiftSuccess")}
        modalWidth="514px"
      >
        <div>
          <div className="border border-[rgba(45,45,45,0.16)] rounded-[12px] py-3 sm:py-5 px-5 sm:px-7.5">
            <div>
              <div className="border-b border-[rgba(45,45,45,0.16)] py-2 sm:py-4 flex flex-col sm:flex-row justify-between sm:items-center">
                <p className="text-user-paragraph text-[14px] font-semibold">
                  {t("allGiftCards.transactionId")}
                </p>
                <h6 className="text-user-text text-[14px] font-bold">
                  {successResponse?.transaction_id}
                </h6>
              </div>
              <div className="border-b border-[rgba(45,45,45,0.16)] py-2 sm:py-4 flex flex-col sm:flex-row justify-between sm:items-center">
                <p className="text-user-paragraph text-[14px] font-semibold">
                  {t("allGiftCards.productName")}
                </p>
                <h6 className="text-user-text text-[14px] font-bold">
                  {successResponse?.product_name}
                </h6>
              </div>
              <div className="border-b border-[rgba(45,45,45,0.16)] py-2 sm:py-4 flex flex-col sm:flex-row justify-between sm:items-center">
                <p className="text-user-paragraph text-[14px] font-semibold">
                  {t("allGiftCards.senderName")}
                </p>
                <h6 className="text-user-text text-[14px] font-bold">
                  {successResponse?.sender_name}
                </h6>
              </div>
              <div className="border-b border-[rgba(45,45,45,0.16)] py-2 sm:py-4 flex flex-col sm:flex-row justify-between sm:items-center">
                <p className="text-user-paragraph text-[14px] font-semibold">
                  {t("allGiftCards.recipientEmail")}
                </p>
                <h6 className="text-user-text text-[14px] font-bold">
                  {successResponse?.recipient_email}
                </h6>
              </div>
              <div className="border-b border-[rgba(45,45,45,0.16)] py-2 sm:py-4 flex flex-col sm:flex-row justify-between sm:items-center">
                <p className="text-user-paragraph text-[14px] font-semibold">
                  {t("allGiftCards.recipientPhone")}
                </p>
                <h6 className="text-user-text text-[14px] font-bold">
                  {successResponse?.recipient_phone_number}
                </h6>
              </div>
              <div className="border-b border-[rgba(45,45,45,0.16)] py-2 sm:py-4 flex flex-col sm:flex-row justify-between sm:items-center">
                <p className="text-user-paragraph text-[14px] font-semibold">
                  {t("allGiftCards.unitPrice")}
                </p>
                <h6 className="text-user-text text-[14px] font-bold">
                  {successResponse?.unit_price}
                </h6>
              </div>
              <div className="border-b border-[rgba(45,45,45,0.16)] py-2 sm:py-4 flex flex-col sm:flex-row justify-between sm:items-center">
                <p className="text-user-paragraph text-[14px] font-semibold">
                  {t("allGiftCards.quantity")}
                </p>
                <h6 className="text-user-text text-[14px] font-bold">
                  {successResponse?.quantity}
                </h6>
              </div>
              <div className="py-2 sm:py-4 flex flex-col sm:flex-row justify-between sm:items-center">
                <p className="text-user-paragraph text-[14px] font-semibold">
                  {t("allGiftCards.totalAmount")}
                </p>
                <h6 className="text-user-text text-[14px] font-bold">
                  {successResponse?.total_price}
                </h6>
              </div>
            </div>
          </div>
          <div className="mt-3">
            <Link
              href="/dashboard/gift-cards/purchase-history"
              className="group primary-button w-full"
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">
                {t("allGiftCards.viewHistory")}
              </span>
            </Link>
          </div>
        </div>
      </CommonModal>
    </>
  );
};

export default GiftCardForm;
