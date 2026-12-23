"use client";

import authImage from "@/assets/auth/auth-img.png";
import authElement from "@/assets/auth/auth-left-footer.png";
import authElement2 from "@/assets/auth/auth-title-blur.png";
import fileIcon from "@/assets/dashboard/icon/file.png";
import LanguageDropdown from "@/components/dashboard/UserDropdown/LanguageDropdown";
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import { useUser } from "@/context/UserContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { compressAndResizeFile } from "@/utils/fileCompressor";
import { getSettingValue } from "@/utils/utils";
import Cookies from "js-cookie";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const IdVerificationFilesShow = () => {
  const network = new NetworkService();
  const [allImages, setAllImages] = useState([]);
  const [allFiles, setAllFiles] = useState([]);
  const [isLastField, setIsLastField] = useState(false);
  const fileInputRefs = useRef({});
  const router = useRouter();
  const { user, refreshUser } = useUser();
  const { settings } = useSettings();
  const siteLogo = getSettingValue(settings, "site_logo");
  const siteLogoHeight = getSettingValue(settings, "site_logo_height");
  const t = useT();

  // Fetch all images from local storage
  useEffect(() => {
    const storedImages = localStorage.getItem("allCapturedImages");
    const storedFiles = localStorage.getItem("allCapturedFiles");
    if (storedImages) {
      try {
        const parsed = JSON.parse(storedImages);
        setAllImages(parsed);
      } catch {
        console.error("Invalid stored images data");
      }
    }
    if (storedFiles) {
      try {
        setAllFiles(JSON.parse(storedFiles));
      } catch {
        console.error("Invalid file data");
      }
    }
  }, []);

  // Retake specific image
  const handleRetake = (index) => {
    const ref = fileInputRefs.current[index];
    if (ref) {
      ref.value = "";
      ref.click();
    }
  };

  // Handle capture/retake for specific image
  const handleCapture = async (e, index) => {
    const file = e.target.files[0];
    if (!file) return;

    const base64Image = await compressAndResizeFile(file);

    const updatedImages = [...allImages];
    updatedImages[index] = {
      ...updatedImages[index],
      image: base64Image,
      timestamp: new Date().toISOString(),
    };

    localStorage.setItem("allCapturedImages", JSON.stringify(updatedImages));
    setAllImages(updatedImages);
  };

  // Retake specific file
  const handleFileRetake = (index) => {
    const ref = fileInputRefs.current[`file-${index}`];
    if (ref) {
      ref.value = "";
      ref.click();
    }
  };

  // Handle file capture/retake
  const handleFileCapture = async (e, index) => {
    const file = e.target.files[0];
    if (!file) return;

    const base64Data = await compressAndResizeFile(file);

    const updatedFiles = [...allFiles];
    updatedFiles[index] = {
      ...updatedFiles[index],
      fileName: file.name,
      fileType: file.type,
      fileSize: file.size,
      fileData: base64Data,
      timestamp: new Date().toISOString(),
    };

    localStorage.setItem("allCapturedFiles", JSON.stringify(updatedFiles));
    setAllFiles(updatedFiles);
  };

  // Go to next step
  const handleNext = async () => {
    const selectedDoc = JSON.parse(
      localStorage.getItem("selectedDocumentType")
    );
    const currentField = JSON.parse(localStorage.getItem("currentFieldData"));
    if (!selectedDoc || !currentField) return;

    const fields = selectedDoc.fields || [];
    const currentFieldIndex = fields.findIndex(
      (f) => f.name === currentField.name
    );

    const nextField = fields[currentFieldIndex + 1];

    if (nextField) {
      localStorage.setItem("currentFieldData", JSON.stringify(nextField));

      switch (nextField.type) {
        case "camera":
          router.push("/auth/step-verification/id-verification-files/camera");
          break;
        case "front_camera":
          router.push(
            "/auth/step-verification/id-verification-files/front-camera"
          );
          break;
        case "file":
          router.push("/auth/step-verification/id-verification-files/file");
          break;
        default:
          console.warn("Unknown field type:", nextField.type);
      }
    } else {
      await handleFormSubmit();
    }
  };

  // helper to convert base64 to File
  const base64ToFile = (base64String, fileName, mimeType) => {
    const byteString = atob(base64String.split(",")[1]);
    const ab = new ArrayBuffer(byteString.length);
    const ia = new Uint8Array(ab);
    for (let i = 0; i < byteString.length; i++) {
      ia[i] = byteString.charCodeAt(i);
    }
    return new File([ab], fileName, { type: mimeType });
  };

  const handleFormSubmit = async () => {
    try {
      const selectedDoc = JSON.parse(
        localStorage.getItem("selectedDocumentType")
      );

      const formData = new FormData();
      formData.append("kyc_id", selectedDoc.id);

      // Convert images base64 back to File
      allImages.forEach((img) => {
        if (img.image) {
          const file = base64ToFile(
            img.image,
            `${img.fieldName}.jpg`,
            "image/jpeg"
          );
          formData.append(`fields[${img.fieldName}]`, file);
        }
      });

      // Convert uploaded files base64 back to File
      allFiles.forEach((fileObj) => {
        if (fileObj.fileData) {
          const file = base64ToFile(
            fileObj.fileData,
            fileObj.fileName,
            fileObj.fileType
          );
          formData.append(`fields[${fileObj.fieldName}]`, file);
        }
      });

      const res = await network.postFormData(ApiPath.idVerification, formData);
      if (res.status === "completed") {
        localStorage.removeItem("allCapturedImages");
        localStorage.removeItem("allCapturedFiles");
        localStorage.removeItem("selectedDocumentType");
        localStorage.removeItem("currentFieldData");
        Cookies.set("kycVerify", "false");
        router.push("/auth/step-verification/success-status");
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    const selectedDoc = JSON.parse(
      localStorage.getItem("selectedDocumentType")
    );
    const currentField = JSON.parse(localStorage.getItem("currentFieldData"));
    if (selectedDoc && currentField) {
      const fields = selectedDoc.fields || [];
      const currentFieldIndex = fields.findIndex(
        (f) => f.name === currentField.name
      );
      setIsLastField(currentFieldIndex === fields.length - 1);
    }
  }, []);

  return (
    <div className="auth-full-page h-screen overflow-hidden">
      <div className="auth-page flex lg:flex-row flex-col h-full">
        <div className="left w-full lg:w-1/2">
          <div className="auth-left-content h-full overflow-y-auto flex flex-col items-center relative">
            <div className="max-w-full sm:max-w-[460px] xl:max-w-[560px] 2xl:max-w-[640px] 3xl:max-w-[721px] border-l-0 sm:border-l border-r-0 sm:border-r border-user-input-border h-screen flex flex-col relative">
              <div className="absolute top-3 right-3">
                <LanguageDropdown authpage={true} />
              </div>
              <div className="overflow-y-auto flex-1 px-5 xl:px-[80px] py-8">
                <div className="flex justify-center items-center">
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
                </div>

                <div className="title-and-button px-0 2xl:px-[75px] relative mb-8 sm:mb-[40px]">
                  <div className="text-center">
                    <h2 className="text-[24px] sm:text-[30px] font-bold text-user-text mb-3 text-center">
                      {t("authPages.reviewDocumentsTitle")}
                    </h2>
                    <p className="text-[14px] text-user-paragraph font-semibold text-center">
                      {t("authPages.reviewDocumentsSubTitle")}
                    </p>
                  </div>
                  <div className="bg-blur top-[-110px] absolute left-1/2 -translate-x-1/2 z-[-1] hidden lg:block">
                    <div className="w-[200px] xl:w-[541px] h-[282px]">
                      <Image
                        src={authElement2}
                        width={1000}
                        height={1000}
                        alt="Background Blur"
                        className="w-[200px] xl:w-[541px] h-[282px]"
                      />
                    </div>
                  </div>
                </div>

                <div className="w-full">
                  {allImages.length || allFiles.length > 0 ? (
                    <>
                      <div className="flex flex-wrap gap-5 items-center justify-center">
                        <>
                          {allImages.map((img, idx) => (
                            <div
                              key={idx}
                              className="w-full max-w-[250px] sm:max-w-[320px] bg-gray-50 rounded-[10px] border border-user-input-border"
                            >
                              <h3 className="text-user-text font-bold text-[14px] mb-1 p-2 border-b border-user-border pb-2">
                                {img.fieldName}
                              </h3>
                              <div className="p-2">
                                <div className="image w-full h-[200px] sm:h-[220px] mb-3">
                                  <Image
                                    src={img.image}
                                    height={500}
                                    width={500}
                                    alt="image"
                                    className="w-full h-full object-contain rounded-[10px]"
                                  />
                                </div>
                                <button
                                  onClick={() => handleRetake(idx)}
                                  className="group primary-button primary-border primary-button-md w-full"
                                >
                                  <span className="primary-button-hover-effect"></span>
                                  <span className="primary-button-text">
                                    {t("authPages.retake")}
                                  </span>
                                </button>
                                <input
                                  ref={(el) =>
                                    (fileInputRefs.current[idx] = el)
                                  }
                                  type="file"
                                  accept="image/*"
                                  capture={
                                    img.fieldType === "front_camera"
                                      ? "user"
                                      : img.fieldType === "camera"
                                      ? "environment"
                                      : undefined
                                  }
                                  onChange={(e) => handleCapture(e, idx)}
                                  className="hidden"
                                />
                              </div>
                            </div>
                          ))}
                        </>
                        <>
                          {allFiles.map((img, idx) => (
                            <div
                              key={idx}
                              className="w-full max-w-[250px] sm:max-w-[320px] bg-gray-50 rounded-[10px] border border-user-input-border"
                            >
                              <h3 className="text-user-text font-bold text-[13px] mb-1 p-2 border-b border-user-border pb-2">
                                {img.fieldName}
                              </h3>
                              <div className="p-2">
                                <div className="image w-full h-[100px] sm:h-[220px] mb-3">
                                  <Image
                                    src={fileIcon}
                                    height={500}
                                    width={500}
                                    alt="image"
                                    className="w-full h-full object-contain rounded-[10px]"
                                  />
                                </div>
                                <button
                                  onClick={() => handleFileRetake(idx)}
                                  className="group primary-button primary-border primary-button-md w-full"
                                >
                                  <span className="primary-button-hover-effect"></span>
                                  <span className="primary-button-text">
                                    {t("authPages.retake")}
                                  </span>
                                </button>
                                <input
                                  ref={(el) =>
                                    (fileInputRefs.current[`file-${idx}`] = el)
                                  }
                                  type="file"
                                  accept=".pdf,.jpg,.jpeg,.png"
                                  onChange={(e) => handleFileCapture(e, idx)}
                                  className="hidden"
                                />
                              </div>
                            </div>
                          ))}
                        </>
                      </div>

                      <div className="flex justify-between gap-3.5 mt-8">
                        <button
                          type="button"
                          className="group primary-button w-full"
                          onClick={isLastField ? handleFormSubmit : handleNext}
                        >
                          <span className="primary-button-hover-effect"></span>
                          <span className="primary-button-text">
                            {isLastField
                              ? t("authPages.submit")
                              : t("authPages.next")}
                          </span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="text-center py-10">
                      <p className="text-gray-500 mb-4">
                        No files captured yet.
                      </p>
                    </div>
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

export default IdVerificationFilesShow;
