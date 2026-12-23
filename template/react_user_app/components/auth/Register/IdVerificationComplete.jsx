"use client";

import authImage from "@/assets/auth/auth-img.png";
import authElement from "@/assets/auth/auth-left-footer.png";
import authElement2 from "@/assets/auth/auth-title-blur.png";
import LanguageDropdown from "@/components/dashboard/UserDropdown/LanguageDropdown";
import { useSettings } from "@/context/settingsContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { getSettingValue } from "@/utils/utils";
import { Icon } from "@iconify/react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

const IdVerificationComplete = () => {
  const network = new NetworkService();
  const [user, setUser] = useState(null);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const email = searchParams.get("email");
  const router = useRouter();
  const { settings } = useSettings();
  const siteLogo = getSettingValue(settings, "site_logo");
  const siteLogoHeight = getSettingValue(settings, "site_logo_height");

  // console.log("user", user);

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
                      Your Current Status
                    </h2>
                    <p className="text-[14px] text-user-paragraph font-semibold text-center">
                      A Quick 4-Step Process to Keep Your Qunzo Account Secure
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
                  <div className="">
                    <div className="w-full max-w-[540px] mx-auto border border-user-input-border rounded-[20px] p-[20px] sm:p-[30px]">
                      {/* Step 1 - Completed */}
                      <div className="flex items-start gap-4 mb-[8px]">
                        <div className="flex flex-col items-center">
                          <div className="w-[33px] h-[33px] rounded-full bg-user-success flex items-center justify-center flex-shrink-0">
                            <Icon
                              icon="basil:check-outline"
                              width="24"
                              height="24"
                              className="text-white"
                            />
                          </div>
                          <div className="w-0.5 h-[36px] bg-user-success mt-2"></div>
                        </div>
                        <div className="mt-[-7px]">
                          <div className="text-sm text-user-paragraph font-semibold mb-1">
                            Step 1
                          </div>
                          <div className="text-[16px] font-bold text-user-text">
                            Email Verification
                          </div>
                        </div>
                      </div>

                      {/* Step 2 - Locked */}
                      <div className="flex items-start gap-4 mb-[8px]">
                        <div className="flex flex-col items-center">
                          <div className="w-[33px] h-[33px] rounded-full bg-user-success flex items-center justify-center flex-shrink-0">
                            <Icon
                              icon="basil:check-outline"
                              width="24"
                              height="24"
                              className="text-white"
                            />
                          </div>
                          <div className="w-0.5 h-[36px] bg-user-success mt-2"></div>
                        </div>
                        <div className="mt-[-7px]">
                          <div className="text-sm text-user-paragraph font-semibold mb-1">
                            Step 2
                          </div>
                          <div className="text-[16px] font-bold text-user-text">
                            Setup Password
                          </div>
                        </div>
                      </div>

                      {/* Step 3 - Locked */}
                      <div className="flex items-start gap-4 mb-[8px]">
                        <div className="flex flex-col items-center">
                          <div className="w-[33px] h-[33px] rounded-full bg-user-success flex items-center justify-center flex-shrink-0">
                            <Icon
                              icon="basil:check-outline"
                              width="24"
                              height="24"
                              className="text-white"
                            />
                          </div>
                          <div className="w-0.5 h-[36px] bg-user-success mt-2"></div>
                        </div>
                        <div className="mt-[-7px]">
                          <div className="text-sm text-user-paragraph font-semibold mb-1">
                            Step 3
                          </div>
                          <div className="text-[16px] font-bold text-user-text">
                            Personal Info
                          </div>
                        </div>
                      </div>

                      {/* Step 4 - Pending */}
                      <div className="flex items-start gap-4">
                        <div className="flex flex-col items-center">
                          <div
                            className={`w-[33px] h-[33px] rounded-full flex items-center justify-center flex-shrink-0 ${
                              user?.boarding_steps?.completed
                                ? "bg-user-success"
                                : "bg-gray-200"
                            }`}
                          >
                            {user?.boarding_steps?.completed ? (
                              <Icon
                                icon="basil:check-outline"
                                width="24"
                                height="24"
                                className="text-white"
                              />
                            ) : (
                              <Icon
                                icon="basil:document-solid"
                                width="24"
                                height="24"
                                className="text-[#A3A3A3] h-[20px] w-[20px]"
                              />
                            )}
                          </div>
                        </div>
                        <div className="mt-[-7px] flex-1 flex items-center justify-between">
                          <div>
                            <div className="text-sm text-user-paragraph font-semibold mb-1">
                              Step 4
                            </div>
                            <div
                              className={`text-[16px] font-bold ${
                                user?.boarding_steps?.completed
                                  ? "text-user-text"
                                  : "text-user-paragraph"
                              }`}
                            >
                              ID Verification
                            </div>
                          </div>
                          {user?.is_rejected ? (
                            <span className="text-red-500 font-medium text-sm mt-1">
                              Rejected
                            </span>
                          ) : user?.boarding_steps?.completed ? (
                            <span className="text-user-success font-medium text-sm mt-1">
                              Completed
                            </span>
                          ) : (
                            <span className="text-[#FFAA00] font-medium text-sm mt-1">
                              In Review
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="mt-[20px] w-full">
                  {user?.is_rejected && (
                    <p className="text-user-text text-center">
                      {user?.rejection_reason}
                    </p>
                  )}
                </div>
                {(user?.boarding_steps?.completed || user?.is_rejected) && (
                  <div className="mt-[20px] w-full">
                    {user?.is_rejected ? (
                      <Link
                        href="/auth/register/id-verification-choose"
                        className="group primary-button w-full"
                      >
                        <span className="primary-button-hover-effect"></span>
                        <span className="primary-button-text">
                          Submit Again
                        </span>
                      </Link>
                    ) : (
                      <Link
                        href="/dashboard"
                        className="group primary-button w-full"
                      >
                        <span className="primary-button-hover-effect"></span>
                        <span className="primary-button-text">Dashboard</span>
                      </Link>
                    )}
                  </div>
                )}
                <div className="mt-[20px] w-full">
                  <button
                    className="group primary-button primary-border w-full"
                    onClick={() => window.location.reload()}
                  >
                    <span className="primary-button-hover-effect"></span>
                    <span className="primary-button-text">Refresh</span>
                  </button>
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

export default IdVerificationComplete;
