"use client";

import authImage from "@/assets/auth/auth-img.png";
import authElement from "@/assets/auth/auth-left-footer.png";
import authElement2 from "@/assets/auth/auth-title-blur.png";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import LanguageDropdown from "@/components/dashboard/UserDropdown/LanguageDropdown";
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
import { useRegisterInfo } from "@/context/RegisterInfoContext";
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { getFieldStatus, getSettingValue } from "@/utils/utils";
import { Icon } from "@iconify/react";
import Cookies from "js-cookie";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";

const RegisterPersonalInfoTwo = () => {
  const network = new NetworkService();
  const [allCountry, setAllCountry] = useState([]);
  const [countryLoading, setCountryLoading] = useState(false);
  const [country, setCountry] = useState("");
  const [phone, setPhone] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [termsAndConditions, setTermsAndConditions] = useState(false);
  const [registerFieldsValidation, setRegisterFieldsValidation] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitLoading, setSubmitLoading] = useState(false);
  const {
    personalInfo,
    additionalInfo,
    setAdditionalInfo,
    clearRegistrationData,
  } = useRegisterInfo();
  const router = useRouter();
  const { settings } = useSettings();
  const siteLogo = getSettingValue(settings, "site_logo");
  const siteLogoHeight = getSettingValue(settings, "site_logo_height");
  const t = useT();

  // Fetch all countries
  const fetchAllCountry = async () => {
    try {
      setCountryLoading(true);
      const res = await network.globalGet(ApiPath.allCountry);
      if (res.status === "completed") {
        setAllCountry(res.data.data);
      }
    } finally {
      setCountryLoading(false);
    }
  };

  // Fetch field validation settings
  const getRegisterFieldsValidation = async () => {
    setLoading(true);
    try {
      const res = await network.globalGet(ApiPath.registerFieldsValidation);
      if (res.status === "completed") {
        setRegisterFieldsValidation(res.data.data);
      }
    } finally {
      setLoading(false);
    }
  };

  // Field visibility and validation configuration
  const fieldSettings = {
    username: {
      show: getFieldStatus(registerFieldsValidation, "username_show"),
      required: getFieldStatus(registerFieldsValidation, "username_validation"),
    },
    country: {
      show: getFieldStatus(registerFieldsValidation, "country_show"),
      required: getFieldStatus(registerFieldsValidation, "country_validation"),
    },
    phone: {
      show: getFieldStatus(registerFieldsValidation, "phone_show"),
      required: getFieldStatus(registerFieldsValidation, "phone_validation"),
    },
    referralCode: {
      show: getFieldStatus(registerFieldsValidation, "referral_code_show"),
      required: getFieldStatus(
        registerFieldsValidation,
        "referral_code_validation"
      ),
    },
    gender: {
      show: getFieldStatus(registerFieldsValidation, "gender_show"),
      required: getFieldStatus(registerFieldsValidation, "gender_validation"),
    },
  };

  // Load saved values
  useEffect(() => {
    if (additionalInfo.country) setCountry(additionalInfo.country);
    if (additionalInfo.phone) setPhone(additionalInfo.phone);
    if (additionalInfo.referralCode)
      setReferralCode(additionalInfo.referralCode);
  }, [additionalInfo]);

  // Dynamic form validation
  const validateForm = () => {
    if (fieldSettings.country.required && !country) {
      toast.error("Please select your country");
      return false;
    } else if (fieldSettings.phone.required && !phone) {
      toast.error("Please enter your phone number");
      return false;
    } else if (!termsAndConditions) {
      toast.error("Please check the terms and conditions");
      return false;
    }
    return true;
  };

  // Handle final submit
  const handlePersonalInfoSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setAdditionalInfo({ country, phone, referralCode });

    try {
      const requestBody = {
        first_name: personalInfo.first_name,
        last_name: personalInfo.last_name,
      };

      if (fieldSettings.username.required || personalInfo.username) {
        requestBody.username = personalInfo.username.trim();
      }

      if (fieldSettings.gender.required || personalInfo.gender) {
        requestBody.gender = personalInfo.gender.trim();
      }

      if (fieldSettings.country.required || country) {
        requestBody.country = country.trim();
      }

      if (fieldSettings.phone.required || phone) {
        requestBody.phone = phone.trim();
      }

      if (fieldSettings.referralCode.required || referralCode) {
        requestBody.invite = referralCode.trim();
      }

      setSubmitLoading(true);
      const res = await network.post(ApiPath.updatePersonalInfo, requestBody);
      if (res.status === "completed") {
        toast.success(res.data.message);
        // Save cookie
        Cookies.set("personalInfo", "true");
        router.push("/auth/step-verification/success-status");
      }
    } finally {
      setSubmitLoading(false);
    }
  };

  // Effects
  useEffect(() => {
    fetchAllCountry();
    getRegisterFieldsValidation();
  }, []);

  return (
    <div className="auth-full-page h-screen overflow-hidden">
      <div className="auth-page flex lg:flex-row flex-col h-full">
        <div className="left w-full lg:w-1/2">
          <div className="auth-left-content h-full flex flex-col items-center relative">
            <div className="max-w-full sm:max-w-[460px] xl:max-w-[560px] 2xl:max-w-[640px] 3xl:max-w-[721px] h-screen border-l-0 sm:border-l border-r-0 sm:border-r border-user-input-border relative">
              <div className="absolute top-3 right-3">
                <LanguageDropdown authpage={true} />
              </div>
              <div className="auth-left-content-inner">
                <Link
                  href="/"
                  className={`block logo h-[${siteLogoHeight}px] w-auto mb-8 sm:mb-[40px] lg:mb-[60px] 2xl:mb-[90px]`}
                >
                  {siteLogo ? (
                    <Image
                      src={siteLogo}
                      height={40}
                      width={100}
                      alt="Logo"
                      unoptimized
                      className="h-full w-auto"
                    />
                  ) : (
                    <div className="h-[30px] w-[100px] bg-gray-100 animate-pulse rounded"></div>
                  )}
                </Link>
                <div className="title-and-button px-0 2xl:px-[75px] relative mb-8 sm:mb-[40px] lg:mb-[50px]">
                  <div className="text-center">
                    <h2 className="text-[24px] sm:text-[30px] font-bold text-user-text mb-3 text-center">
                      {t("authPages.moreInformation")}
                    </h2>
                    <p className="text-[14px] text-user-paragraph font-semibold text-center">
                      {t("authPages.yourInformationSubTitle")}
                    </p>
                  </div>
                  <div className="bg-blur top-[-110px] absolute left-1/2 -translate-x-1/2 z-[-1]">
                    <div className="w-[541px] h-[282px]">
                      <Image
                        src={authElement2}
                        width={1000}
                        height={1000}
                        alt="Background Blur"
                        className="w-[541px] h-[282px]"
                      />
                    </div>
                  </div>
                </div>
                <div className="w-full">
                  {loading ? (
                    <div className="flex items-center justify-center min-h-[300px]">
                      <LoadingSpinner />
                    </div>
                  ) : (
                    <form onSubmit={handlePersonalInfoSubmit}>
                      <div className="grid grid-cols-12 gap-3.5 sm:gap-5">
                        {fieldSettings.country.show && (
                          <div className="col-span-12">
                            <label className="user-label">
                              {t("label.country")}{" "}
                              {fieldSettings.country.required && (
                                <span className="text-red-500">*</span>
                              )}
                            </label>
                            <Select
                              disabled={countryLoading}
                              value={country}
                              onValueChange={(value) => setCountry(value)}
                            >
                              <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px] text-user-text">
                                <SelectValue
                                  placeholder={
                                    countryLoading
                                      ? t("placeholder.loadingCountry")
                                      : t("placeholder.selectCountry")
                                  }
                                />
                              </SelectTrigger>
                              <SelectContent className="rounded-[16px]">
                                <SelectGroup>
                                  <SelectLabel>
                                    {t("placeholder.selectCountry")}
                                  </SelectLabel>
                                  {allCountry.map((countryItem) => (
                                    <SelectItem
                                      key={countryItem.code}
                                      value={`${countryItem.dial_code}:${countryItem.code}`}
                                    >
                                      {countryItem.name}
                                    </SelectItem>
                                  ))}
                                </SelectGroup>
                              </SelectContent>
                            </Select>
                          </div>
                        )}

                        {fieldSettings.phone.show && (
                          <div className="col-span-12">
                            <label htmlFor="phone" className="user-label">
                              {t("label.phone")}{" "}
                              {fieldSettings.phone.required && (
                                <span className="text-red-500">*</span>
                              )}
                            </label>
                            <div className="relative">
                              <input
                                type="text"
                                id="phone"
                                name="phone"
                                className="user-input user-input-right peer"
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                              />
                              <div className="icon absolute rtl:left-4 ltr:right-4 top-1/2 -translate-y-1/2 text-[rgba(45,45,45,0.44)] peer-focus:text-[rgba(116,69,255,0.60)]">
                                <Icon
                                  icon="basil:phone-solid"
                                  width="20"
                                  height="20"
                                />
                              </div>
                            </div>
                          </div>
                        )}

                        {fieldSettings.referralCode.show && (
                          <div className="col-span-12">
                            <label
                              htmlFor="referralCode"
                              className="user-label"
                            >
                              {t("authPages.referralCode")}{" "}
                              {fieldSettings.referralCode.required && (
                                <span className="text-red-500">*</span>
                              )}
                            </label>
                            <div className="relative">
                              <input
                                type="text"
                                id="referralCode"
                                name="referralCode"
                                className="user-input user-input-right peer"
                                value={referralCode}
                                onChange={(e) =>
                                  setReferralCode(e.target.value)
                                }
                              />
                              <div className="icon absolute rtl:left-4 ltr:right-4 top-1/2 -translate-y-1/2 text-[rgba(45,45,45,0.44)] peer-focus:text-[rgba(116,69,255,0.60)]">
                                <Icon
                                  icon="basil:invoice-solid"
                                  width="20"
                                  height="20"
                                />
                              </div>
                            </div>
                          </div>
                        )}
                        <div className="col-span-12">
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              className="checkbox-colored"
                              id="colored-checkbox"
                              checked={termsAndConditions}
                              onChange={(e) =>
                                setTermsAndConditions(e.target.checked)
                              }
                            />
                            <label
                              htmlFor="colored-checkbox"
                              className="text-[14px] text-user-paragraph font-semibold cursor-pointer"
                            >
                              {t("authPages.iAgree")}{" "}
                              <Link
                                href="/terms-and-conditions"
                                className="text-user-primary"
                              >
                                {t("authPages.termsAndConditions")}
                              </Link>
                            </label>
                          </div>
                        </div>
                      </div>
                      <div className="flex justify-between gap-3.5 mt-5 sm:mt-[30px] lg:mt-[40px]">
                        <Link
                          href="/auth/step-verification/setup-personal-info"
                          className="group primary-button primary-border w-full"
                        >
                          <span className="primary-button-hover-effect"></span>
                          <span className="primary-button-text">
                            {t("authPages.back")}
                          </span>
                        </Link>
                        <button
                          type="submit"
                          className="group primary-button w-full"
                          disabled={submitLoading}
                        >
                          <span className="primary-button-hover-effect"></span>
                          <span className="primary-button-text">
                            {submitLoading ? (
                              <div className="flex items-center gap-2">
                                <Spinner /> {t("authPages.submitting")}
                              </div>
                            ) : (
                              t("authPages.submit")
                            )}
                          </span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            </div>
            <div className="absolute bottom-0 left-0 z-[-1] w-full">
              <Image
                src={authElement}
                width={1000}
                height={1000}
                alt="Auth Element"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
        <div className="right w-1/2 h-screen fixed rtl:left-0 ltr:right-0 top-0 lg:block hidden">
          <div className="auth-image w-full h-full">
            <Image
              src={authImage}
              width={1000}
              height={1000}
              alt="Auth Image"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default RegisterPersonalInfoTwo;
