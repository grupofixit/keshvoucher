"use client";

import authImage from "@/assets/auth/auth-img.png";
import authElement from "@/assets/auth/auth-left-footer.png";
import authElement2 from "@/assets/auth/auth-title-blur.png";
import LanguageDropdown from "@/components/dashboard/UserDropdown/LanguageDropdown";
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import { useUser } from "@/context/UserContext";
import { encrypt } from "@/utils/crypto";
import { getSettingValue } from "@/utils/utils";
import Cookies from "js-cookie";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import QRCode from "react-qr-code";

const ScanQrCode = () => {
  const rawToken = Cookies.get("token");
  const encryptedToken = rawToken ? encrypt(rawToken) : "";
  const [qrCodeValue, setQrCodeValue] = useState("");
  const { user } = useUser();
  const router = useRouter();
  const { settings } = useSettings();
  const siteLogo = getSettingValue(settings, "site_logo");
  const siteLogoHeight = getSettingValue(settings, "site_logo_height");
  const t = useT();
  // console.log("user", user?.id);

  // const qrCodeValue = `${window.location.origin}/auth/step-verification/id-verification-choose`;
  // console.log("saas", qrCodeValue);
  // console.log("token is", tokenId);

  useEffect(() => {
    if (!encryptedToken) return;

    const qrCodeValue = `${
      window.location.origin
    }/auth/step-verification/id-verification-choose?token=${encodeURIComponent(
      encryptedToken
    )}`;

    setQrCodeValue(qrCodeValue);
  }, []);

  // useEffect(() => {
  //   if (!user?.id) return;
  //   const channel = pusherClient.subscribe(`register.${user?.id}`);
  //   channel.bind("pusher:subscription_succeeded", () => {
  //     console.log("Subscribed successfully!");
  //   });
  //   channel.bind("register.process.completed", function (data) {
  //     console.log("data", data);
  //     router.push("/auth/step-verification/success-status");
  //   });
  //   return () => {
  //     channel.unbind_all();
  //     channel.unsubscribe();
  //   };
  // }, [user?.id]);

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
                <div className="title-and-button relative mb-8 sm:mb-[40px] lg:mb-[50px]">
                  <div className="text-center">
                    <h2 className="text-[24px] sm:text-[30px] font-bold text-user-text mb-3 text-center">
                      {t("authPages.scanQRcodeTitle")}
                    </h2>
                    <p className="text-[14px] text-user-paragraph font-semibold text-center">
                      {t("authPages.scanQRcodeSubTitle")}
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
                  <div
                    style={{
                      height: "auto",
                      margin: "0 auto",
                      maxWidth: 200,
                      width: "100%",
                    }}
                  >
                    <QRCode
                      size={200}
                      style={{
                        height: "auto",
                        maxWidth: "100%",
                        width: "100%",
                      }}
                      value={qrCodeValue}
                      viewBox={`0 0 256 256`}
                    />
                  </div>
                </div>
                <div className="mt-5 sm:mt-[30px] lg:mt-[40px] w-full">
                  <Link
                    href="/auth/login"
                    className="group primary-button w-full"
                  >
                    <span className="primary-button-hover-effect"></span>
                    <span className="primary-button-text">
                      {t("authPages.backToLogin")}
                    </span>
                  </Link>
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

export default ScanQrCode;
