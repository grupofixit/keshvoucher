"use client";

import authImage from "@/assets/auth/auth-img.png";
import authElement from "@/assets/auth/auth-left-footer.png";
import authElement2 from "@/assets/auth/auth-title-blur.png";
import LanguageDropdown from "@/components/dashboard/UserDropdown/LanguageDropdown";
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { getSettingValue } from "@/utils/utils";
import { Icon } from "@iconify/react";
import Cookies from "js-cookie";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { isMobile } from "react-device-detect";

const SuccessStatus = () => {
  const network = new NetworkService();
  const router = useRouter();
  const [user, setUser] = useState(null);
  const { settings } = useSettings();
  const siteLogo = getSettingValue(settings, "site_logo");
  const siteLogoHeight = getSettingValue(settings, "site_logo_height");
  const t = useT();

  const userData = async () => {
    try {
      const res = await network.get(ApiPath.user);
      if (res.status === "completed") {
        setUser(res.data.data);
      }
    } finally {
    }
  };

  useEffect(() => {
    userData();
  }, []);

  const steps = [
    { step: 1, title: t("authPages.emailVerification"), completed: true },
    { step: 2, title: t("authPages.setupPasswordTitle"), completed: true },
    {
      step: 3,
      title: t("authPages.personalInfo"),
      completed: user?.boarding_steps?.personal_info || false,
    },
    {
      step: 4,
      title: t("authPages.idVerification"),
      completed: user?.boarding_steps?.completed || false,
    },
  ];

  //pick icons dynamically
  const getIcon = (stepObj) => {
    if (stepObj.completed) return "basil:check-outline";
    if (stepObj.step === 2) return "basil:lock-solid";
    if (stepObj.step === 4) return "basil:document-solid";
    return "basil:user-solid";
  };
  const getBgClass = (completed) =>
    completed ? "bg-user-success" : "bg-gray-200";
  const getIconColorClass = (completed) =>
    completed ? "text-white" : "text-[#A3A3A3]";

  const renderNextButton = () => {
    if (user?.is_rejected) {
      return (
        <Link
          href="/auth/step-verification/id-verification-choose"
          className="group primary-button w-full"
        >
          <span className="primary-button-hover-effect"></span>
          <span className="primary-button-text">
            {t("authPages.submitAgain")}
          </span>
        </Link>
      );
    } else if (user?.boarding_steps?.completed) {
      return (
        <button
          className="group primary-button w-full"
          onClick={() => {
            Cookies.set("kycVerify", "true");
            router.push("/dashboard");
          }}
        >
          <span className="primary-button-hover-effect"></span>
          <span className="primary-button-text">Dashboard</span>
        </button>
      );
    } else if (user?.kyc == "0" || user?.kyc == "4") {
      const link = !isMobile
        ? "/auth/step-verification/scan-qrcode"
        : "/auth/step-verification/id-verification-choose";
      return (
        <Link href={link} className="group primary-button w-full">
          <span className="primary-button-hover-effect"></span>
          <span className="primary-button-text">{t("authPages.nextStep")}</span>
        </Link>
      );
    }
    return null;
  };

  useEffect(() => {
    if (user?.boarding_steps?.completed) {
      localStorage.removeItem("register_personal_info");
      localStorage.removeItem("register_additional_info");
      if (user?.boarding_steps?.completed === true) {
        Cookies.set("kycVerify", "true");
      }
    }
  }, [user?.boarding_steps?.completed]);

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
                  className={`block logo h-[${siteLogoHeight}px] w-auto mb-[20px] sm:mb-[40px] lg:mb-[60px]`}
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
                      {t("authPages.currentStatusTitle")}
                    </h2>
                    <p className="text-[14px] text-user-paragraph font-semibold text-center">
                      {t("authPages.currentStatusSubTitle")}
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

                {/* Steps Section */}
                <div className="w-full">
                  <div className="w-full max-w-[540px] mx-auto border border-user-input-border rounded-[20px] p-[20px] sm:p-[30px]">
                    {steps.map((item, index) => (
                      <div
                        key={index}
                        className="flex items-start gap-4 mb-[8px] last:mb-0"
                      >
                        <div className="flex flex-col items-center">
                          <div
                            className={`w-[33px] h-[33px] rounded-full flex items-center justify-center flex-shrink-0 ${
                              item.completed ? "bg-user-success" : "bg-gray-200"
                            }`}
                          >
                            <Icon
                              icon={getIcon(item)}
                              width="24"
                              height="24"
                              className={`${getIconColorClass(
                                item.completed
                              )} h-[20px] w-[20px]`}
                            />
                          </div>
                          {index !== steps.length - 1 && (
                            <div
                              className={`w-0.5 h-[36px] ${
                                item.completed
                                  ? "bg-user-success"
                                  : "bg-gray-200"
                              } mt-2`}
                            ></div>
                          )}
                        </div>
                        <div className="mt-[-7px] flex-1 flex items-center justify-between">
                          <div>
                            <div className="text-sm text-user-paragraph font-semibold mb-1">
                              {t("authPages.step")} {item.step}
                            </div>
                            <div
                              className={`text-[16px] font-bold ${
                                item.completed
                                  ? "text-user-text"
                                  : "text-user-paragraph"
                              }`}
                            >
                              {item.title}
                            </div>
                          </div>

                          {item.step === 4 && (
                            <>
                              {user?.kyc == "3" ? (
                                <span className="text-red-500 font-medium text-sm mt-1">
                                  Rejected
                                </span>
                              ) : user?.kyc == "1" ? (
                                <span className="text-user-success font-medium text-sm mt-1">
                                  Completed
                                </span>
                              ) : user?.kyc == "2" ? (
                                <span className="text-[#FFAA00] font-medium text-sm mt-1">
                                  In Review
                                </span>
                              ) : (
                                <span className="text-[#FFAA00] font-medium text-sm mt-1"></span>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Rejection Reason */}
                {user?.is_rejected && (
                  <div className="mt-[20px] w-full">
                    <p className="text-user-text text-center">
                      {user?.rejection_reason}
                    </p>
                  </div>
                )}

                {/* Buttons */}
                <div className="mt-[20px] sm:mt-[40px] w-full">
                  {renderNextButton()}
                </div>

                {user?.kyc == "0" ||
                user?.kyc == "3" ||
                user?.kyc == "2" ? null : (
                  <>
                    {user?.boarding_steps?.personal_info &&
                      !user?.boarding_steps?.completed && (
                        <div className="mt-[20px] w-full">
                          <Link
                            href="/auth/step-verification/setup-personal-info"
                            className="group primary-button primary-border w-full"
                          >
                            <span className="primary-button-hover-effect"></span>
                            <span className="primary-button-text">
                              {t("authPages.back")}
                            </span>
                          </Link>
                        </div>
                      )}
                  </>
                )}

                {/* Refresh Button */}
                {user?.kyc == "2" && (
                  <div className="mt-[20px] w-full">
                    <button
                      className="group primary-button primary-border w-full"
                      onClick={() => window.location.reload()}
                    >
                      <span className="primary-button-hover-effect"></span>
                      <span className="primary-button-text">Refresh</span>
                    </button>
                  </div>
                )}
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

export default SuccessStatus;
