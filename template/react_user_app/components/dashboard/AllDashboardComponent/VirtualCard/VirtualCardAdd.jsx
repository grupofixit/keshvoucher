"use client";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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

const VirtualCardAdd = () => {
  const network = new NetworkService();
  const [cardholderType, setCardholderType] = useState("existing_one");
  const [cardProviders, setCardProviders] = useState([]);
  const [cardProvidersLoading, setCardProvidersLoading] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState("");
  const [cardHolders, setCardHolders] = useState([]);
  const [cardHoldersLoading, setCardHoldersLoading] = useState(false);
  const [selectedCardholder, setSelectedCardholder] = useState("");
  const [loading, setLoading] = useState(false);
  const [countries, setCountries] = useState([]);
  const [countriesLoading, setCountriesLoading] = useState(false);
  const [selectedCountry, setSelectedCountry] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const { settings } = useSettings();
  const cardCreationCharge = getSettingValue(settings, "card_creation_charge");
  const siteCurrency = getSettingValue(settings, "site_currency");
  const router = useRouter();
  const t = useT();

  // fetch card providers
  const fetchCardProviders = async () => {
    setCardProvidersLoading(true);
    try {
      const res = await network.globalGet(ApiPath.virtualCardProviders);
      setCardProviders(res.data.data);
    } finally {
      setCardProvidersLoading(false);
    }
  };

  // fetch cardholders
  const fetchCardHolders = async (providerCode) => {
    if (!providerCode) {
      setCardHolders([]);
      setSelectedCardholder("");
      return;
    }
    setCardHoldersLoading(true);
    try {
      const res = await network.get(ApiPath.virtualCardHolders, {
        provider: providerCode,
      });
      setCardHolders(res.data.data);
    } finally {
      setCardHoldersLoading(false);
    }
  };

  //fetch countries
  const fetchCountries = async () => {
    setCountriesLoading(true);
    try {
      const res = await network.globalGet(ApiPath.allCountry);
      setCountries(res.data.data);
    } finally {
      setCountriesLoading(false);
    }
  };

  // handle validation
  const handleValidation = () => {
    if (!selectedProvider) {
      toast.error("Please select card provider");
      return false;
    }

    if (cardholderType === "existing_one" && !selectedCardholder) {
      toast.error("Please select cardholder");
      return false;
    }

    if (cardholderType === "new_one") {
      if (!name) {
        toast.error("Please enter name");
        return false;
      }
      if (!email) {
        toast.error("Please enter email");
        return false;
      }
      if (!phoneNumber) {
        toast.error("Please enter phone number");
        return false;
      }
      if (!address) {
        toast.error("Please enter address");
        return false;
      }
      if (!city) {
        toast.error("Please enter city");
        return false;
      }
      if (!state) {
        toast.error("Please enter state");
        return false;
      }
      if (!postalCode) {
        toast.error("Please enter postal code");
        return false;
      }
      if (!selectedCountry) {
        toast.error("Please select country");
        return false;
      }
    }

    return true;
  };

  //reset states
  const resetStates = () => {
    setCardholderType("existing_one");
    setSelectedProvider("");
    setSelectedCardholder("");
    setName("");
    setEmail("");
    setPhoneNumber("");
    setAddress("");
    setCity("");
    setState("");
    setPostalCode("");
    setSelectedCountry("");
  };

  // handle create card
  const handleCreateCard = async (e) => {
    e.preventDefault();
    if (!handleValidation()) return;
    setLoading(true);
    try {
      const requestBody = {
        type: cardholderType,
        provider_code: selectedProvider,
        cardholder_id: selectedCardholder,
        name: name,
        email: email,
        phone_number: phoneNumber,
        address: address,
        city: city,
        state: state,
        postal_code: postalCode,
        country: selectedCountry,
      };

      const res = await network.post(ApiPath.virtualCards, requestBody);
      if (res.status === "completed") {
        toast.success("Card created successfully!");
        resetStates();
        router.push("/dashboard/virtual-card");
      }
    } finally {
      setLoading(false);
    }
  };

  // effects
  useEffect(() => {
    fetchCardProviders();
    fetchCountries();
  }, []);

  useEffect(() => {
    setSelectedCardholder("");
    setCardHolders([]);
    fetchCardHolders(selectedProvider);
  }, [selectedProvider]);

  return (
    <div>
      <Link
        href="/dashboard/virtual-card/virtual-card-add-instruction"
        className="text-user-text text-[14px] font-bold flex items-center gap-2 hover:underline hover:text-user-primary transition-all duration-300 ease-in-out mb-3"
      >
        <Icon icon="lucide:arrow-left" width="20" height="20" />
        {t("allVirtualCard.back")}
      </Link>

      <div className="max-w-[514px] mx-auto">
        <h4 className="text-user-text text-[20px] font-bold mb-[30px]">
          {t("allVirtualCard.CreateANewCard")}
        </h4>

        <form onSubmit={handleCreateCard}>
          <div className="grid grid-cols-12 gap-6">
            <div className="col-span-12">
              <label className="user-label">
                {t("allVirtualCard.chooseCardProvider")}{" "}
                <span className="text-red-500">*</span>
              </label>

              <Select
                disabled={cardProvidersLoading}
                value={selectedProvider}
                onValueChange={(value) => setSelectedProvider(value)}
              >
                <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px] text-user-text bg-white cursor-pointer">
                  <SelectValue
                    placeholder={
                      cardProvidersLoading
                        ? t("allVirtualCard.loadingCardProviders")
                        : t("allVirtualCard.selectCardProvider")
                    }
                  />
                </SelectTrigger>

                <SelectContent className="rounded-[16px]">
                  <SelectGroup>
                    {cardProviders.map((provider) => (
                      <SelectItem
                        key={provider?.id}
                        value={String(provider?.code)}
                      >
                        {provider.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-12">
              <div className="flex gap-4">
                <div className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="cardholder"
                    id="existing_one"
                    className="checkbox-colored"
                    checked={cardholderType === "existing_one"}
                    onChange={() => setCardholderType("existing_one")}
                  />
                  <label
                    htmlFor="existing_one"
                    className="text-[14px] font-medium text-user-text"
                  >
                    {t("allVirtualCard.existingCardholder")}
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="cardholder"
                    id="new_one"
                    className="checkbox-colored"
                    checked={cardholderType === "new_one"}
                    onChange={() => setCardholderType("new_one")}
                  />
                  <label
                    htmlFor="new_one"
                    className="text-[14px] font-medium text-user-text"
                  >
                    {t("allVirtualCard.createNewCardholder")}
                  </label>
                </div>
              </div>
            </div>
            {cardholderType === "existing_one" && (
              <div className="col-span-12">
                <label className="user-label">
                  {t("allVirtualCard.cardholder")}{" "}
                  <span className="text-red-500">*</span>
                </label>

                <Select
                  disabled={cardHoldersLoading}
                  value={selectedCardholder}
                  onValueChange={(value) => setSelectedCardholder(value)}
                >
                  <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px] text-user-text bg-white cursor-pointer">
                    <SelectValue
                      placeholder={
                        cardHoldersLoading
                          ? t("allVirtualCard.loadingCardholders")
                          : t("allVirtualCard.selectCardholder")
                      }
                    />
                  </SelectTrigger>

                  <SelectContent className="rounded-[16px]">
                    <SelectGroup>
                      {cardHolders.map((cardholder) => (
                        <SelectItem
                          key={cardholder.id}
                          value={String(cardholder.id)}
                        >
                          {`${cardholder.name} - ${cardholder.email}`}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
                <p className="text-user-error text-[14px] font-medium mt-1">
                  <span className="font-bold">
                    {t("allVirtualCard.issueFee")}:
                  </span>{" "}
                  {cardCreationCharge} {siteCurrency}
                </p>
              </div>
            )}
            {cardholderType === "new_one" && (
              <>
                <div className="col-span-12">
                  <label className="user-label">
                    {t("allVirtualCard.name")}{" "}
                    <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    className="user-input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>

                <div className="col-span-12">
                  <label className="user-label">
                    {t("allVirtualCard.email")}{" "}
                    <span className="text-red-500">*</span>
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
                    {t("allVirtualCard.phoneNumber")}{" "}
                    <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    className="user-input"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                  />
                </div>

                <div className="col-span-12">
                  <label className="user-label">
                    {t("allVirtualCard.address")}{" "}
                    <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    className="user-input"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                  />
                </div>

                <div className="col-span-12">
                  <label className="user-label">
                    {t("allVirtualCard.city")}{" "}
                    <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    className="user-input"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                  />
                </div>

                <div className="col-span-12">
                  <label className="user-label">
                    {t("allVirtualCard.state")}{" "}
                    <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    className="user-input"
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                  />
                </div>

                <div className="col-span-12">
                  <label className="user-label">
                    {t("allVirtualCard.postalCode")}{" "}
                    <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    className="user-input"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                  />
                </div>

                <div className="col-span-12">
                  <label className="user-label">
                    {t("allVirtualCard.country")}{" "}
                    <span className="text-red-500">*</span>
                  </label>

                  <Select
                    value={selectedCountry}
                    onValueChange={(value) => setSelectedCountry(value)}
                  >
                    <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px] text-user-text bg-white cursor-pointer">
                      <SelectValue
                        placeholder={
                          countriesLoading
                            ? t("allVirtualCard.loadingCountry")
                            : t("allVirtualCard.selectCountry")
                        }
                      />
                    </SelectTrigger>

                    <SelectContent className="rounded-[16px]">
                      <SelectGroup>
                        {countries.map((country) => (
                          <SelectItem key={country.code} value={country.code}>
                            {country.name}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}

            <div className="col-span-12">
              <button
                className="group primary-button w-full mt-[20px]"
                type="submit"
                disabled={loading}
              >
                <span className="primary-button-hover-effect"></span>
                <span className="primary-button-text">
                  {loading
                    ? t("allVirtualCard.creating")
                    : t("allVirtualCard.createCard")}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default VirtualCardAdd;
