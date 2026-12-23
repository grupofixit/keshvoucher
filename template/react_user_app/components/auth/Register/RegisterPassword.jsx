"use client";

import authImage from "@/assets/auth/auth-img.png";
import authElement from "@/assets/auth/auth-left-footer.png";
import authElement2 from "@/assets/auth/auth-title-blur.png";
import LanguageDropdown from "@/components/dashboard/UserDropdown/LanguageDropdown";
import { Spinner } from "@/components/ui/spinner";
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import TokenService from "@/network/service/tokenService";
import { getSettingValue } from "@/utils/utils";
import { Icon } from "@iconify/react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

const RegisterPassword = () => {
  const network = new NetworkService();
  const tokenService = new TokenService();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const email = searchParams.get("email");
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const { settings } = useSettings();
  const siteLogo = getSettingValue(settings, "site_logo");
  const siteLogoHeight = getSettingValue(settings, "site_logo_height");
  const t = useT();

  // handle password submit
  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    try {
      const requestBody = {
        email: email,
        password: password,
        password_confirmation: confirmPassword,
        i_agree: "1",
        is_email_verified: "1",
      };
      setLoading(true);
      const res = await network.post(ApiPath.register, requestBody);
      if (res.status === "completed") {
        const token = res.data.data.token;
        await network.tokenService.saveAccessToken(token);
        // toast.success(res.data.message);
        router.push("/auth/register/register-password-success");
      }
    } finally {
      setLoading(false);
    }
  };

  // effects
  useEffect(() => {
    if (!email) {
      router.push("/auth/register");
    }
  }, [email, router]);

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
                      {t("authPages.setupPasswordTitle")}
                    </h2>
                    <p className="text-[14px] text-user-paragraph font-semibold text-center">
                      {t("authPages.setupPasswordSubTitle")}
                    </p>
                    <div className="inline-flex justify-center bg-[#F1EDFF] rounded-[16px] p-1 mt-[30px]">
                      <Link
                        href="/auth/login"
                        className={`${
                          pathname.startsWith("/auth/login")
                            ? "bg-white text-user-text"
                            : "bg-transparent text-user-paragraph"
                        } inline-flex items-center justify-center px-[24px] h-[40px] rounded-[12px] text-[14px] font-bold`}
                      >
                        {t("authPages.signIn")}
                      </Link>
                      <Link
                        href="/auth/register"
                        className={`${
                          pathname.startsWith("/auth/register")
                            ? "bg-white text-user-text"
                            : "bg-transparent text-user-paragraph"
                        } inline-flex items-center justify-center px-[24px] h-[40px] rounded-[12px] text-[14px] font-bold`}
                      >
                        {t("authPages.signUp")}
                      </Link>
                    </div>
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
                  <form onSubmit={handlePasswordSubmit}>
                    <div className="grid grid-cols-12 gap-3.5 sm:gap-5">
                      <div className="col-span-12">
                        <label htmlFor="password" className="user-label">
                          {t("authPages.password")}{" "}
                          <span className="text-user-error">*</span>
                        </label>
                        <div>
                          <div className="relative">
                            <input
                              type={showPassword ? "text" : "password"}
                              id="password"
                              name="password"
                              className={`user-input user-input-right peer`}
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword(!showPassword)}
                              className="icon absolute rtl:left-4 ltr:right-4 top-1/2 -translate-y-1/2 text-[rgba(45,45,45,0.44)] peer-focus:text-[rgba(116,69,255,0.60)]"
                            >
                              <Icon
                                icon={
                                  showPassword
                                    ? "basil:eye-solid"
                                    : "basil:eye-closed-solid"
                                }
                                width="20"
                                height="20"
                              />
                            </button>
                          </div>
                        </div>
                      </div>
                      <div className="col-span-12">
                        <label htmlFor="password" className="user-label">
                          {t("authPages.confirmPassword")}{" "}
                          <span className="text-user-error">*</span>
                        </label>
                        <div>
                          <div className="relative">
                            <input
                              type={showConfirmPassword ? "text" : "password"}
                              id="password2"
                              name="password2"
                              className={`user-input user-input-right peer`}
                              value={confirmPassword}
                              onChange={(e) =>
                                setConfirmPassword(e.target.value)
                              }
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setShowConfirmPassword(!showConfirmPassword)
                              }
                              className="icon absolute rtl:left-4 ltr:right-4 top-1/2 -translate-y-1/2 text-[rgba(45,45,45,0.44)] peer-focus:text-[rgba(116,69,255,0.60)]"
                            >
                              <Icon
                                icon={
                                  showConfirmPassword
                                    ? "basil:eye-solid"
                                    : "basil:eye-closed-solid"
                                }
                                width="20"
                                height="20"
                              />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                    <button
                      type="submit"
                      className="group primary-button w-full mt-5 sm:mt-[30px] lg:mt-[40px]"
                      disabled={loading}
                    >
                      <span className="primary-button-hover-effect"></span>
                      <span className="primary-button-text">
                        {loading ? (
                          <div className="flex items-center gap-2">
                            <Spinner /> {t("authPages.continuing")}
                          </div>
                        ) : (
                          t("authPages.continue")
                        )}
                      </span>
                    </button>
                  </form>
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

export default RegisterPassword;
