"use client";

import authImage from "@/assets/auth/auth-img.png";
import authElement from "@/assets/auth/auth-left-footer.png";
import authElement2 from "@/assets/auth/auth-title-blur.png";
import logo from "@/assets/logo/logo.png";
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
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import TokenService from "@/network/service/tokenService";
import { decrypt } from "@/utils/crypto";
import { getSettingValue } from "@/utils/utils";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";

const IdVerificationChoose = () => {
  const network = new NetworkService();
  const tokenService = new TokenService();
  const router = useRouter();
  const [documentType, setDocumentType] = useState("");
  const [documentTypeLoading, setDocumentTypeLoading] = useState(false);
  const [documentTypes, setDocumentTypes] = useState([]);
  const searchParams = useSearchParams();
  const encryptedToken = searchParams.get("token");
  const token = encryptedToken ? decrypt(encryptedToken) : null;
  const { settings } = useSettings();
  const siteLogo = getSettingValue(settings, "site_logo");
  const siteLogoHeight = getSettingValue(settings, "site_logo_height");
  const t = useT();

  const handleToken = async () => {
    if (!token) return;
    try {
      await tokenService.saveAccessToken(token);
    } catch (error) {
      console.error(error);
    }
  };

  // Fetch document types
  const fetchDocumentTypes = async () => {
    try {
      setDocumentTypeLoading(true);
      const res = await network.get(ApiPath.documentTypes, {
        for: "user",
      });
      if (res.status === "completed") {
        setDocumentTypes(res.data.data);
      }
    } finally {
      setDocumentTypeLoading(false);
    }
  };

  // Handle form submission
  const handleSubmit = (e) => {
    e.preventDefault();
    if (!documentType) {
      toast.error("Please select a document type");
      return;
    }

    const selectedType = documentTypes.find(
      (type) => type.id === Number(documentType)
    );
    localStorage.setItem("selectedDocumentType", JSON.stringify(selectedType));

    router.push("/auth/step-verification/id-verification-files");
  };

  useEffect(() => {
    handleToken();
    fetchDocumentTypes();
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
                  className={`block logo h-[${siteLogoHeight}px] w-auto mb-8 sm:mb-[40px] lg:mb-[60px] xl:mb-[100px]`}
                >
                  <Image
                    src={logo}
                    height={40}
                    width={100}
                    alt="Logo"
                    className="h-full w-auto"
                  />
                </Link>
                <div className="title-and-button px-0 2xl:px-[75px] relative mb-8 sm:mb-[40px] lg:mb-[50px]">
                  <div className="text-center">
                    <h2 className="text-[24px] sm:text-[30px] font-bold text-user-text mb-3 text-center">
                      {t("authPages.chooseIdTypeTitle")}
                    </h2>
                    <p className="text-[14px] text-user-paragraph font-semibold text-center">
                      {t("authPages.chooseIdTypeSubTitle")}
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

                <form className="w-full" onSubmit={handleSubmit}>
                  <div className="grid grid-cols-12 gap-3.5 sm:gap-5">
                    <div className="col-span-12">
                      <label className="user-label">
                        {t("authPages.documentType")}{" "}
                        <span className="text-red-500">*</span>
                      </label>
                      <Select
                        value={documentType}
                        onValueChange={(value) => setDocumentType(value)}
                        disabled={documentTypeLoading}
                      >
                        <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px] text-user-text">
                          <SelectValue
                            placeholder={
                              documentTypeLoading
                                ? t("placeholder.selectType")
                                : t("placeholder.selectType")
                            }
                          />
                        </SelectTrigger>
                        <SelectContent className="rounded-[16px]">
                          <SelectGroup>
                            <SelectLabel>
                              {t("placeholder.selectType")}
                            </SelectLabel>
                            {documentTypes.map((type) => (
                              <SelectItem key={type.id} value={String(type.id)}>
                                {type.name}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="flex justify-between gap-3.5 mt-5 sm:mt-[30px] lg:mt-[40px]">
                    <button
                      type="submit"
                      className="group primary-button w-full"
                    >
                      <span className="primary-button-hover-effect"></span>
                      <span className="primary-button-text">
                        {t("authPages.next")}
                      </span>
                    </button>
                  </div>
                </form>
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

export default IdVerificationChoose;
