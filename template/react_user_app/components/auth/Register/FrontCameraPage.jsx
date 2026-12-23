"use client";

import authImage from "@/assets/auth/auth-img.png";
import authElement from "@/assets/auth/auth-left-footer.png";
import authElement2 from "@/assets/auth/auth-title-blur.png";
import cameraImage from "@/assets/dashboard/id-verification/back-image.png";
import LanguageDropdown from "@/components/dashboard/UserDropdown/LanguageDropdown";
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import { compressAndResizeFile } from "@/utils/fileCompressor";
import { getSettingValue } from "@/utils/utils";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const FrontCameraPage = () => {
  const [fieldData, setFieldData] = useState(null);
  const fileInputRef = useRef(null);
  const router = useRouter();
  const { settings } = useSettings();
  const siteLogo = getSettingValue(settings, "site_logo");
  const siteLogoHeight = getSettingValue(settings, "site_logo_height");
  const t = useT();

  // Fetch field data from local storage
  useEffect(() => {
    const stored = localStorage.getItem("currentFieldData");
    if (stored) {
      try {
        setFieldData(JSON.parse(stored));
      } catch {
        console.error("Invalid field data in storage");
      }
    }
  }, []);

  const handleCameraClick = () => {
    fileInputRef.current?.click();
  };

  // Handle the captured image
  const handleCapture = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const base64Image = await compressAndResizeFile(file);

    const existingImages = JSON.parse(
      localStorage.getItem("allCapturedImages") || "[]"
    );

    const newImageData = {
      fieldName: fieldData?.name || "Unknown",
      fieldType: fieldData?.type || "front_camera",
      image: base64Image,
      timestamp: new Date().toISOString(),
    };

    existingImages.push(newImageData);
    localStorage.setItem("allCapturedImages", JSON.stringify(existingImages));

    setTimeout(() => {
      try {
        router.push("/auth/step-verification/id-verification-files-show");
      } catch {
        window.location.href =
          "/auth/step-verification/id-verification-files-show";
      }
    }, 300);
  };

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
                  className={`block logo h-[${siteLogoHeight}px] w-auto mb-8 sm:mb-[40px] lg:mb-[60px] xl:mb-[100px]`}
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
                      {fieldData?.name}
                    </h2>
                    <p className="text-[14px] text-user-paragraph font-semibold text-center">
                      {fieldData?.instructions}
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
                  <div className="image w-[200px] h-auto mx-auto">
                    <Image
                      src={cameraImage}
                      width={1000}
                      height={1000}
                      alt="Camera Icon"
                      className="w-full h-auto object-cover"
                    />
                  </div>
                  <div className="mt-5 sm:mt-[30px] lg:mt-[40px]">
                    <input
                      type="file"
                      accept="image/*;capture=camera"
                      capture="user"
                      ref={fileInputRef}
                      style={{ display: "none" }}
                      onChange={handleCapture}
                    />
                    <button
                      type="button"
                      className="group primary-button w-full"
                      onClick={handleCameraClick}
                    >
                      <span className="primary-button-hover-effect"></span>
                      <span className="primary-button-text">
                        {t("authPages.frontCamera")}
                      </span>
                    </button>
                  </div>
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

export default FrontCameraPage;
