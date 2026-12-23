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
import { useRegisterInfo } from "@/context/RegisterInfoContext";
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { getFieldStatus, getSettingValue } from "@/utils/utils";
import { Icon } from "@iconify/react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";

const RegisterPersonalInfo = () => {
  const network = new NetworkService();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [userName, setUserName] = useState("");
  const [gender, setGender] = useState("");
  const [registerFieldsValidation, setRegisterFieldsValidation] = useState([]);
  const [loading, setLoading] = useState(true);
  const { personalInfo, setPersonalInfo } = useRegisterInfo();
  const router = useRouter();
  const { settings } = useSettings();
  const siteLogo = getSettingValue(settings, "site_logo");
  const siteLogoHeight = getSettingValue(settings, "site_logo_height");
  const t = useT();

  // Get register fields validation data
  const getRegisterFieldsValidation = async () => {
    try {
      const res = await network.globalGet(ApiPath.registerFieldsValidation);
      if (res.status === "completed") {
        setRegisterFieldsValidation(res.data.data);
      }
    } finally {
      setLoading(false);
    }
  };

  // Field visibility and validation settings
  const fieldSettings = {
    username: {
      show: getFieldStatus(registerFieldsValidation, "username_show"),
      required: getFieldStatus(registerFieldsValidation, "username_validation"),
    },
    gender: {
      show: getFieldStatus(registerFieldsValidation, "gender_show"),
      required: getFieldStatus(registerFieldsValidation, "gender_validation"),
    },
  };

  // Validate form based on dynamic rules
  const validateForm = () => {
    if (!firstName.trim()) {
      toast.error("Please enter your first name");
      return false;
    } else if (!lastName.trim()) {
      toast.error("Please enter your last name");
      return false;
    } else if (fieldSettings.username.required && !userName) {
      toast.error("Please enter your username");
      return false;
    } else if (fieldSettings.gender.required && !gender) {
      toast.error("Please select your gender");
      return false;
    }
    return true;
  };

  // Handle step one submission
  const handlePersonalInfoStepOne = (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setPersonalInfo({
      first_name: firstName,
      last_name: lastName,
      username: userName,
      gender,
    });

    router.push("/auth/step-verification/setup-personal-info-two");
  };

  useEffect(() => {
    getRegisterFieldsValidation();
  }, []);

  useEffect(() => {
    if (personalInfo.first_name) setFirstName(personalInfo.first_name);
    if (personalInfo.last_name) setLastName(personalInfo.last_name);
    if (personalInfo.username) setUserName(personalInfo.username);
    if (personalInfo.gender) setGender(personalInfo.gender);
  }, [personalInfo]);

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
                  className={`block logo h-[${siteLogoHeight}px] w-auto mb-8 sm:mb-[40px] lg:mb-[60px]`}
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
                      {t("authPages.personalInfo")}
                    </h2>
                    <p className="text-[14px] text-user-paragraph font-semibold text-center">
                      {t("authPages.setupPasswordSubTitle")}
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
                    <form onSubmit={handlePersonalInfoStepOne}>
                      <div className="grid grid-cols-12 gap-3.5 sm:gap-5">
                        <div className="col-span-12">
                          <label htmlFor="firstName" className="user-label">
                            {t("label.firstName")}{" "}
                            <span className="text-red-500">*</span>
                          </label>
                          <div className="relative">
                            <input
                              type="text"
                              id="firstName"
                              name="firstName"
                              className="user-input user-input-right peer"
                              value={firstName}
                              onChange={(e) => setFirstName(e.target.value)}
                            />
                            <div className="icon absolute rtl:left-4 ltr:right-4 top-1/2 -translate-y-1/2 text-[rgba(45,45,45,0.44)] peer-focus:text-[rgba(116,69,255,0.60)]">
                              <Icon
                                icon="basil:user-solid"
                                width="20"
                                height="20"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="col-span-12">
                          <label htmlFor="lastName" className="user-label">
                            {t("label.lastName")}{" "}
                            <span className="text-red-500">*</span>
                          </label>
                          <div className="relative">
                            <input
                              type="text"
                              id="lastName"
                              name="lastName"
                              className="user-input user-input-right peer"
                              value={lastName}
                              onChange={(e) => setLastName(e.target.value)}
                            />
                            <div className="icon absolute rtl:left-4 ltr:right-4 top-1/2 -translate-y-1/2 text-[rgba(45,45,45,0.44)] peer-focus:text-[rgba(116,69,255,0.60)]">
                              <Icon
                                icon="basil:user-solid"
                                width="20"
                                height="20"
                              />
                            </div>
                          </div>
                        </div>

                        {fieldSettings.username.show && (
                          <div className="col-span-12">
                            <label htmlFor="userName" className="user-label">
                              {t("label.userName")}{" "}
                              {fieldSettings.username.required && (
                                <span className="text-red-500">*</span>
                              )}
                            </label>
                            <div className="relative">
                              <input
                                type="text"
                                id="userName"
                                name="userName"
                                className="user-input user-input-right peer"
                                value={userName}
                                onChange={(e) => setUserName(e.target.value)}
                              />
                              <div className="icon absolute rtl:left-4 ltr:right-4 top-1/2 -translate-y-1/2 text-[rgba(45,45,45,0.44)] peer-focus:text-[rgba(116,69,255,0.60)]">
                                <Icon
                                  icon="basil:user-solid"
                                  width="20"
                                  height="20"
                                />
                              </div>
                            </div>
                          </div>
                        )}

                        {fieldSettings.gender.show && (
                          <div className="col-span-12">
                            <label className="user-label">
                              {t("label.gender")}{" "}
                              {fieldSettings.gender.required && (
                                <span className="text-red-500">*</span>
                              )}
                            </label>
                            <Select
                              value={gender}
                              onValueChange={(value) => setGender(value)}
                            >
                              <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px] text-user-text">
                                <SelectValue
                                  placeholder={t("placeholder.selectGender")}
                                />
                              </SelectTrigger>
                              <SelectContent className="rounded-[16px]">
                                <SelectGroup>
                                  <SelectLabel>
                                    {t("placeholder.selectGender")}
                                  </SelectLabel>
                                  <SelectItem value="male">Male</SelectItem>
                                  <SelectItem value="female">Female</SelectItem>
                                  <SelectItem value="other">Other</SelectItem>
                                </SelectGroup>
                              </SelectContent>
                            </Select>
                          </div>
                        )}
                      </div>

                      <button
                        type="submit"
                        className="group primary-button w-full mt-5 sm:mt-[30px] lg:mt-[40px]"
                      >
                        <span className="primary-button-hover-effect"></span>
                        <span className="primary-button-text">
                          {t("authPages.continue")}
                        </span>
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </div>
            <div className="absolute bottom-0 rtl:right-0 ltr:left-0 z-[-1] w-full">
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

export default RegisterPersonalInfo;
