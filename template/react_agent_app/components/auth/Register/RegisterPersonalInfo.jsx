"use client";
import element1 from "@/assets/auth/auth-element-1.png";
import element2 from "@/assets/auth/auth-element-2.svg";
import element3 from "@/assets/auth/auth-element-3.svg";
import authImage from "@/assets/auth/auth-image.png";
import line from "@/assets/auth/auth-line.svg";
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
  const landingUrl = process.env.NEXT_PUBLIC_LANDING_PAGE || "/";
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
      show: getFieldStatus(registerFieldsValidation, "agent_username_show"),
      required: getFieldStatus(
        registerFieldsValidation,
        "agent_username_validation"
      ),
    },
    gender: {
      show: getFieldStatus(registerFieldsValidation, "agent_gender_show"),
      required: getFieldStatus(
        registerFieldsValidation,
        "agent_gender_validation"
      ),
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
    <div className="flex">
      <div className="left w-[40%] xl:w-[35%] 3xl:w-[30%] bg-agent-primary min-h-screen fixed hidden lg:block">
        <div className="left-content">
          <div className="content-part px-[70px] pt-[130px]">
            <div className="ps-[10px] xl:ps-[45px] 2xl:ps-[75px]">
              <h2 className="text-[26px] 2xl:text-[30px] font-bold text-white mb-[10px]">
                {t("authPages.welcomeText")}
              </h2>
              <p className="text-[14px] 2xl:text-[16px] font-medium text-[rgba(255,255,255,0.80)]">
                {t("authPages.welcomeSubText2")}
              </p>
            </div>
            <div className="mt-[80px] xl:mt-[123px]">
              <div className="w-full h-auto">
                <Image
                  src={authImage}
                  height={400}
                  width={400}
                  alt="auth image"
                  className="w-full h-auto"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="right w-full lg:w-[60%] xl:w-[65%] 3xl:w-[70%] lg:rtl:mr-[40%] xl:rtl:mr-[35%] 3xl:rtl:mr-[30%] lg:ltr:ml-[40%] xl:ltr:ml-[35%] 3xl:ltr:ml-[30%] min-h-screen relative">
        <div className="absolute top-4 rtl:left-4 ltr:right-4 z-50">
          <LanguageDropdown />
        </div>
        <div className="right-content flex justify-center items-center min-h-screen pt-8 xl:pt-24 pb-8 xl:pb-24">
          <div className="min-w-full sm:min-w-[535px] mx-auto px-4 xl:px-0">
            <div>
              <Link
                href={landingUrl}
                className={`logo block h-[${siteLogoHeight}px] w-auto mb-[40px]`}
              >
                {siteLogo ? (
                  <Image
                    src={siteLogo}
                    unoptimized
                    alt="logo"
                    width={205}
                    height={50}
                    style={{ height: `${siteLogoHeight}px`, width: "auto" }}
                    className="h-full"
                  />
                ) : (
                  <div className="h-[30px] w-[100px] bg-gray-100 animate-pulse rounded"></div>
                )}
              </Link>
              <h3 className="text-[22px] sm:text-[24px] md:text-[30px] font-bold text-agent-text mb-[30px] md:mb-[50px]">
                {t("authPages.agentRegister")}
              </h3>
              <div className="mb-[30px] md:mb-[50px]">
                <Image
                  src={line}
                  height={100}
                  width={100}
                  alt="element"
                  className="w-full h-auto"
                />
              </div>
              <div className="auth-gradient-color p-[10px] mb-[30px] md:mb-[50px]">
                <p className="text-[16px] md:text-[18px] font-bold text-agent-text text-center">
                  {t("authPages.personalInfo")}
                </p>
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
                        <div>
                          <div className="relative">
                            <input
                              type="text"
                              id="first_name"
                              name="first_name"
                              placeholder={t("label.firstName")}
                              className={`user-input user-input-left peer`}
                              value={firstName}
                              onChange={(e) => setFirstName(e.target.value)}
                            />
                            <div className="icon absolute top-[50%] -translate-y-1/2 rtl:right-4 ltr:left-4">
                              <Icon
                                icon="hugeicons:user-02"
                                width="24"
                                height="24"
                                className="w-[18px] h-[18px] text-[#9E9A9F]"
                              />
                            </div>
                            <div className="absolute top-[50%] -translate-y-1/2 rtl:right-[42px] ltr:left-[42px]">
                              <span className="block w-[2px] h-[16px] bg-[rgba(12,3,16,0.20)]"></span>
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="col-span-12">
                        <div>
                          <div className="relative">
                            <input
                              type="text"
                              id="last_name"
                              name="last_name"
                              placeholder={t("label.lastName")}
                              className={`user-input user-input-left peer`}
                              value={lastName}
                              onChange={(e) => setLastName(e.target.value)}
                            />
                            <div className="icon absolute top-[50%] -translate-y-1/2 rtl:right-4 ltr:left-4">
                              <Icon
                                icon="hugeicons:user-02"
                                width="24"
                                height="24"
                                className="w-[18px] h-[18px] text-[#9E9A9F]"
                              />
                            </div>
                            <div className="absolute top-[50%] -translate-y-1/2 rtl:right-[42px] ltr:left-[42px]">
                              <span className="block w-[2px] h-[16px] bg-[rgba(12,3,16,0.20)]"></span>
                            </div>
                          </div>
                        </div>
                      </div>
                      {fieldSettings.username.show && (
                        <div className="col-span-12">
                          <div>
                            <div className="relative">
                              <input
                                type="text"
                                id="username"
                                name="username"
                                placeholder={t("label.userName")}
                                className={`user-input user-input-left peer`}
                                value={userName}
                                onChange={(e) => setUserName(e.target.value)}
                              />
                              <div className="icon absolute top-[50%] -translate-y-1/2 rtl:right-4 ltr:left-4">
                                <Icon
                                  icon="hugeicons:user-02"
                                  width="24"
                                  height="24"
                                  className="w-[18px] h-[18px] text-[#9E9A9F]"
                                />
                              </div>
                              <div className="absolute top-[50%] -translate-y-1/2 rtl:right-[42px] ltr:left-[42px]">
                                <span className="block w-[2px] h-[16px] bg-[rgba(12,3,16,0.20)]"></span>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                      {fieldSettings.gender.show && (
                        <div className="col-span-12">
                          <div className="relative">
                            <Select
                              value={gender}
                              onValueChange={(value) => setGender(value)}
                            >
                              <div className="absolute rtl:right-[16px] ltr:left-[16px] top-[50%] -translate-y-1/2">
                                <Icon
                                  icon="hugeicons:user-full-view"
                                  width="24"
                                  height="24"
                                  className="w-[18px] h-[18px] text-[#9E9A9F]"
                                />
                              </div>

                              <div className="absolute rtl:right-[42px] ltr:left-[42px] top-[50%] -translate-y-1/2">
                                <span className="block w-[2px] h-[14px] bg-[rgba(12,3,16,0.20)]"></span>
                              </div>

                              <SelectTrigger className="w-full !h-[52px] border border-[rgba(12,3,16,0.2)] rounded-[30px] text-agent-text ps-[52px]">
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
                        </div>
                      )}
                    </div>
                    <button
                      type="submit"
                      className="group primary-button w-full mt-5 sm:mt-[30px] lg:mt-[40px]"
                    >
                      <span className="primary-button-hover-effect"></span>
                      <span className="primary-button-text">continue</span>
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
        <div className="auth-elements">
          <div className="elem1 absolute top-0 rtl:right-0 ltr:left-0 z-[-1]">
            <Image
              src={element1}
              height={100}
              width={100}
              alt="element"
              className="w-[500px] 3xl:w-[610px] h-auto rtl:rotate-180 rtl:scale-y-[-1]"
            />
          </div>
          <div className="elem2 absolute top-0 rtl:left-0 ltr:right-0 hidden sm:block">
            <Image
              src={element2}
              height={100}
              width={100}
              alt="element"
              className="w-[170px] 3xl:w-[223px] h-auto rtl:rotate-180"
            />
          </div>
          <div className="elem3 absolute bottom-0 rtl:right-0 ltr:left-0 hidden lg:block">
            <Image
              src={element3}
              height={100}
              width={100}
              alt="element"
              className="w-[170px] 3xl:w-[223px] h-auto rtl:rotate-180"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default RegisterPersonalInfo;
