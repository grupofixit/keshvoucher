"use client";

import authImage from "@/assets/auth/auth-img.png";
import authElement from "@/assets/auth/auth-left-footer.png";
import authElement2 from "@/assets/auth/auth-title-blur.png";
import LanguageDropdown from "@/components/dashboard/UserDropdown/LanguageDropdown";
import { useSettings } from "@/context/settingsContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { getSettingValue } from "@/utils/utils";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";

const RegisterVerifyEmail = () => {
  const network = new NetworkService();
  const [timeLeft, setTimeLeft] = useState(30);
  const pathname = usePathname();
  const inputRefs = useRef([]);
  const [otp, setOtp] = useState(new Array(6).fill(""));
  const searchParams = useSearchParams();
  const email = searchParams.get("email");
  const router = useRouter();
  const { settings } = useSettings();
  const siteLogo = getSettingValue(settings, "site_logo");
  const siteLogoHeight = getSettingValue(settings, "site_logo_height");

  // handle otp input
  const handleChange = (e, index) => {
    const value = e.target.value.replace(/\D/g, "");
    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);

    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  // handle backspace
  const handleKeyDown = (e, index) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      const newOtp = [...otp];

      if (newOtp[index]) {
        newOtp[index] = "";
        setOtp(newOtp);
      } else if (index > 0) {
        inputRefs.current[index - 1]?.focus();
        newOtp[index - 1] = "";
        setOtp(newOtp);
      }
    }
  };

  // handle paste
  const handlePaste = (e) => {
    e.preventDefault();
    const pasteData = e.clipboardData.getData("text").replace(/\D/g, "");
    if (!pasteData) return;

    const newOtp = [...otp];
    for (let i = 0; i < 6; i++) {
      newOtp[i] = pasteData[i] || "";
    }
    setOtp(newOtp);
    t;
    const lastFilledIndex = Math.min(pasteData.length, 6) - 1;
    if (lastFilledIndex >= 0) {
      inputRefs.current[lastFilledIndex]?.focus();
    }
  };

  // resend otp
  const handleResendOTP = async () => {
    try {
      const requestBody = { email: email };
      const res = await network.post(ApiPath.emailVerify, requestBody);
      if (res.status === "completed") {
        toast.success(res.data.message);
        setTimeLeft(30);
      }
    } finally {
    }
  };

  // validate otp
  const validateOtp = () => {
    const isFilled = otp.every((digit) => digit !== "");
    if (!isFilled) {
      toast.error("Please enter all 6 digits of the OTP.");
      return false;
    }
    return true;
  };

  // handle otp submit
  const handleOtpSubmit = async () => {
    if (!validateOtp()) return;
    const fullOtp = otp.join("");
    try {
      const requestBody = { email: email, otp: fullOtp };
      const res = await network.post(ApiPath.verificationValidate, requestBody);
      if (res.status === "completed") {
        toast.success(res.data.message);
        router.push(
          `/auth/register/email-verification-success?email=${encodeURIComponent(
            email
          )}`
        );
      }
    } finally {
    }
  };

  // effects
  useEffect(() => {
    if (timeLeft <= 0) return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [timeLeft]);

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
                      Verify Email
                    </h2>
                    <p className="text-[14px] text-user-paragraph font-semibold text-center">
                      OTP sent to{" "}
                      <span className="text-user-primary">{email}</span>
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
                        Log In
                      </Link>
                      <Link
                        href="/auth/register"
                        className={`${
                          pathname.startsWith("/auth/register")
                            ? "bg-white text-user-text"
                            : "bg-transparent text-user-paragraph"
                        } inline-flex items-center justify-center px-[24px] h-[40px] rounded-[12px] text-[14px] font-bold`}
                      >
                        Sign Up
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

                {/* OTP Form */}
                <div className="w-full">
                  <form>
                    <div className="grid grid-cols-12 gap-5 sm:gap-8">
                      <div className="col-span-12">
                        <p className="text-sm text-user-paragraph font-semibold text-center">
                          OTP in 00:{timeLeft.toString().padStart(2, "0")}
                        </p>
                      </div>

                      <div className="col-span-12">
                        <div
                          className="flex flex-wrap items-center justify-between gap-3"
                          onPaste={handlePaste}
                        >
                          {otp.map((value, index) => (
                            <input
                              key={index}
                              type="text"
                              maxLength={1}
                              value={value}
                              ref={(el) => (inputRefs.current[index] = el)}
                              onChange={(e) => handleChange(e, index)}
                              onKeyDown={(e) => handleKeyDown(e, index)}
                              className={`user-input user-input-3 text-center ${
                                value ? "user-focus" : ""
                              }`}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="col-span-12">
                        <div className="flex justify-center items-center gap-2">
                          <p className="text-sm text-user-paragraph font-semibold">
                            Didn’t receive the code?
                          </p>
                          <button
                            type="button"
                            className="text-sm text-user-primary font-semibold"
                            onClick={handleResendOTP}
                          >
                            Resend
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-between gap-3.5 mt-5 sm:mt-[30px] lg:mt-[40px]">
                      <Link
                        href="/auth/register"
                        className="group primary-button primary-border w-full"
                      >
                        <span className="primary-button-hover-effect"></span>
                        <span className="primary-button-text">Back</span>
                      </Link>
                      <button
                        type="button"
                        className="group primary-button w-full"
                        onClick={handleOtpSubmit}
                      >
                        <span className="primary-button-hover-effect"></span>
                        <span className="primary-button-text">Continue</span>
                      </button>
                    </div>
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

export default RegisterVerifyEmail;
