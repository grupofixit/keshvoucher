"use client";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { getSettingValue } from "@/utils/utils";
import { Icon } from "@iconify/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";

const EducationBillPayment = () => {
  const network = new NetworkService();
  const [countries, setCountries] = useState([]);
  const [selectedCountry, setSelectedCountry] = useState("");
  const [countriesLoading, setCountriesLoading] = useState(false);
  const [services, setServices] = useState([]);
  const [selectedService, setSelectedService] = useState("");
  const [servicesLoading, setServicesLoading] = useState(false);
  const [amount, setAmount] = useState("");
  const [calculatedCharge, setCalculatedCharge] = useState(0);
  const [conversionRate, setConversionRate] = useState(0);
  const [payableAmount, setPayableAmount] = useState(0);
  const [dynamicFields, setDynamicFields] = useState({});
  const [loading, setLoading] = useState(false);
  const { settings } = useSettings();
  const siteCurrencyCode = getSettingValue(settings, "site_currency");
  const siteCurrencyDecimals = getSettingValue(
    settings,
    "site_currency_decimals"
  );
  const router = useRouter();
  const t = useT();

  //fetch all country
  const fetchAllCountry = async () => {
    try {
      setCountriesLoading(true);
      const res = await network.get(
        ApiPath.billPaymentCountry("education-fee")
      );
      if (res.status === "completed") {
        setCountries(res.data.data);
      }
    } finally {
      setCountriesLoading(false);
    }
  };

  //fetch all service
  const fetchAllService = async () => {
    if (!selectedCountry) return;

    try {
      setServicesLoading(true);
      const res = await network.get(
        ApiPath.billPaymentServiceByCountry(selectedCountry, "education-fee")
      );

      if (res.status === "completed") {
        setServices(res.data.data);
      }
    } finally {
      setServicesLoading(false);
    }
  };

  //selected service data
  const selectedServiceData = services.find(
    (item) => item.id === Number(selectedService)
  );

  //handle dynamic field change
  const handleDynamicFieldChange = (field, value) => {
    setDynamicFields((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  //review calculate
  const reviewCalculate = () => {
    const decimals = Number(siteCurrencyDecimals) || 2;
    const mainAmount = Number(amount);
    if (!mainAmount || !selectedServiceData) return;

    // charge calculation
    let charge = 0;
    if (selectedServiceData.charge_type?.toLowerCase() === "fixed") {
      charge = Number(selectedServiceData.charge);
    } else {
      charge = (mainAmount * selectedServiceData.charge) / 100;
    }
    setCalculatedCharge(charge.toFixed(decimals));

    // conversion rate calculation
    const rate = Number(selectedServiceData.rate);
    if (rate > 0) {
      setConversionRate(
        `1 ${siteCurrencyCode} = ${rate} ${selectedServiceData.currency}`
      );
    } else {
      setConversionRate("");
    }

    // payable amount calculation
    const payable = rate > 0 ? mainAmount / rate + charge : 0;
    setPayableAmount(payable.toFixed(decimals));
  };

  //validate dynamic fields
  const validateDynamicFields = () => {
    if (!selectedCountry) {
      toast.error("Please select country");
      return false;
    }
    if (!selectedServiceData?.fields?.length) {
      toast.error("Please select service");
      return false;
    }
    if (amount === "") {
      toast.error("Please enter amount");
      return false;
    }
    if (selectedServiceData?.fields?.some((f) => !dynamicFields[f])) {
      toast.error("Please fill all required fields");
      return false;
    }
    return true;
  };

  //handle payment
  const handlePayment = async () => {
    if (!validateDynamicFields()) return;
    try {
      setLoading(true);
      const dataArray = [dynamicFields];
      const payload = {
        service_id: selectedService,
        amount: amount,
        data: dataArray,
      };
      const res = await network.post(ApiPath.billPayment, payload);
      if (res.status === "completed") {
        toast.success(res.data.message);
        router.push("/dashboard/bill-payments");
      }
    } finally {
      setLoading(false);
    }
  };

  //effects
  useEffect(() => {
    fetchAllCountry();
  }, []);

  useEffect(() => {
    if (selectedCountry) {
      fetchAllService();
    }
  }, [selectedCountry]);

  useEffect(() => {
    if (selectedServiceData?.fields?.length) {
      const initial = {};
      selectedServiceData.fields.forEach((f) => {
        initial[f] = "";
      });
      setDynamicFields(initial);
    } else {
      setDynamicFields({});
    }
  }, [selectedServiceData]);

  useEffect(() => {
    if (selectedServiceData) {
      if (selectedServiceData.amount > 0) {
        setAmount(selectedServiceData.amount.toString());
      } else {
        setAmount("");
      }
    }
  }, [selectedServiceData]);

  useEffect(() => {
    if (selectedServiceData && amount) {
      reviewCalculate();
    }
  }, [amount, selectedServiceData]);

  return (
    <div>
      <div>
        <Link
          href="/dashboard/bill-payments"
          className="text-user-text text-[14px] font-bold flex items-center gap-2 hover:underline hover:text-user-primary transition-all duration-300 ease-in-out mb-3"
        >
          <Icon icon="lucide:arrow-left" width="20" height="20" />
          {t("buttonText.backButton")}
        </Link>
      </div>
      <div className="max-w-[514px] mx-auto mt-[30px] sm:mt-[60px]">
        <div className="step-1-content">
          <div className="add-money-content">
            <div className="grid grid-cols-12 gap-7">
              <div className="col-span-12">
                <label className="user-label">
                  {t("label.country")} <span className="text-red-500">*</span>
                </label>
                <Select
                  value={selectedCountry}
                  onValueChange={(value) => setSelectedCountry(value)}
                  disabled={countriesLoading}
                >
                  <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px] text-user-text focus:outline-none focus:shadow-outline">
                    <SelectValue
                      placeholder={
                        countriesLoading
                          ? t("placeholder.loadingCountry")
                          : t("placeholder.selectCountry")
                      }
                    />
                  </SelectTrigger>

                  <SelectContent className="rounded-[16px]">
                    <SelectGroup>
                      {countries.map((country, index) => (
                        <SelectItem key={index} value={country}>
                          {country}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
              <div className="col-span-12">
                <label className="user-label">
                  {t("label.service")} <span className="text-red-500">*</span>
                </label>
                <Select
                  value={selectedService}
                  onValueChange={(value) => setSelectedService(value)}
                  disabled={servicesLoading}
                >
                  <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px] text-user-text focus:outline-none focus:shadow-outline">
                    <SelectValue
                      placeholder={
                        servicesLoading
                          ? t("placeholder.loadingService")
                          : t("placeholder.selectService")
                      }
                    />
                  </SelectTrigger>

                  <SelectContent className="rounded-[16px]">
                    <SelectGroup>
                      {services.map((service, index) => (
                        <SelectItem key={service.id} value={service.id}>
                          {service.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
              <div className="col-span-12">
                <label className="user-label">
                  {t("title.amount")} <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    className="user-input user-input-right2 disabled:bg-gray-100"
                    value={amount}
                    onChange={(e) => {
                      if (selectedServiceData?.amount <= 0) {
                        setAmount(e.target.value);
                      }
                    }}
                    disabled={selectedServiceData?.amount > 0}
                  />

                  <div className="absolute top-1/2 rtl:left-4 ltr:right-4 transform -translate-y-1/2">
                    <div className="flex items-center gap-[6px]">
                      <p className="text-[16px] font-semibold text-user-text">
                        {selectedServiceData?.currency}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
              {selectedServiceData?.fields?.length > 0 &&
                selectedServiceData.fields.map((field, index) => (
                  <div className="col-span-12" key={index}>
                    <label className="user-label">
                      {field} <span className="text-red-500">*</span>
                    </label>

                    <input
                      type="text"
                      className="user-input"
                      value={dynamicFields[field] || ""}
                      onChange={(e) =>
                        handleDynamicFieldChange(field, e.target.value)
                      }
                    />
                  </div>
                ))}
              {selectedService && selectedCountry && amount && (
                <div className="col-span-12">
                  <div className="review p-[16px] border border-[rgba(45,45,45,0.16)] rounded-[16px]">
                    <div className="space-y-[10px]">
                      <div className="flex justify-between items-center">
                        <h6 className="text-user-text text-[14px] font-medium underline">
                          {t("title.amount")}
                        </h6>
                        <p className="text-user-text text-[14px] font-bold">
                          {amount} {selectedServiceData?.currency}
                        </p>
                      </div>
                      <div className="flex justify-between items-center">
                        <h6 className="text-user-paragraph text-[14px] font-medium">
                          {t("title.charge")}
                        </h6>
                        <p className="text-user-error text-[14px] font-bold">
                          {calculatedCharge} {siteCurrencyCode}
                        </p>
                      </div>
                      <div className="flex justify-between items-center">
                        <h6 className="text-user-paragraph text-[14px] font-medium">
                          {t("title.conversionRate")}
                        </h6>
                        <p className="text-user-text text-[14px] font-bold">
                          {conversionRate}
                        </p>
                      </div>
                      <div className="flex justify-between items-center">
                        <h6 className="text-user-paragraph text-[14px] font-medium">
                          {t("title.payableAmount")}
                        </h6>
                        <p className="text-user-text text-[14px] font-bold">
                          {payableAmount} {siteCurrencyCode}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
          <button
            onClick={handlePayment}
            className="group primary-button w-full mt-[30px]"
            disabled={loading}
          >
            <span className="primary-button-hover-effect"></span>
            <span className="primary-button-text">
              {loading ? (
                <div className="flex items-center gap-2">
                  <Spinner />
                  {t("buttonText.confirming")}
                </div>
              ) : (
                t("buttonText.confirm")
              )}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default EducationBillPayment;
