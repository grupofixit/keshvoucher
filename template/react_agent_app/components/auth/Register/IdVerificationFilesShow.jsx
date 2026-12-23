"use client";
import element1 from "@/assets/auth/auth-element-1.png";
import element2 from "@/assets/auth/auth-element-2.svg";
import element3 from "@/assets/auth/auth-element-3.svg";
import authImage from "@/assets/auth/auth-image.png";
import line from "@/assets/auth/auth-line.svg";
import fileIcon from "@/assets/dashboard/icon/file.png";
import LanguageDropdown from "@/components/dashboard/UserDropdown/LanguageDropdown";
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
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
  const [loading, setLoading] = useState(false);
  const fileInputRefs = useRef({});
  const router = useRouter();
  const landingUrl = process.env.NEXT_PUBLIC_LANDING_PAGE || "/";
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

      setLoading(true);
      const res = await network.postFormData(ApiPath.idVerification, formData);
      if (res.status === "completed") {
        localStorage.removeItem("allCapturedImages");
        localStorage.removeItem("allCapturedFiles");
        localStorage.removeItem("selectedDocumentType");
        localStorage.removeItem("currentFieldData");
        Cookies.set("kycVerify", "false");
        router.push("/auth/step-verification/success-status");
      }
    } finally {
      setLoading(false);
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
                  {t("authPages.reviewDocumentsTitle")}
                </p>
              </div>
              <div className="w-full">
                {allImages.length || allFiles.length > 0 ? (
                  <>
                    <div className="flex flex-col flex-wrap gap-5 items-center justify-center">
                      <>
                        {allImages.map((img, idx) => (
                          <div
                            key={idx}
                            className="w-full max-w-[250px] sm:max-w-[320px] bg-gray-50 rounded-[10px] border border-agent-input-border"
                          >
                            <h3 className="text-agent-text font-bold text-[14px] mb-1 p-2 border-b border-agent-border pb-2">
                              {img.fieldName}
                            </h3>
                            <div className="p-2">
                              <div className="image w-full h-[150px] sm:h-[220px] mb-3">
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
                                ref={(el) => (fileInputRefs.current[idx] = el)}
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
                            className="w-full max-w-[250px] sm:max-w-[320px] bg-gray-50 rounded-[10px] border border-agent-input-border"
                          >
                            <h3 className="text-agent-text font-bold text-[13px] mb-1 p-2 border-b border-agent-border pb-2">
                              {img.fieldName}
                            </h3>
                            <div className="p-2">
                              <div className="image w-full h-[150px] sm:h-[220px] mb-3">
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
                        disabled={loading}
                      >
                        <span className="primary-button-hover-effect"></span>
                        <span className="primary-button-text">
                          {loading
                            ? isLastField
                              ? t("authPages.submitting")
                              : "Loading..."
                            : isLastField
                            ? t("authPages.submit")
                            : t("authPages.next")}
                        </span>
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="text-center py-10">
                    <p className="text-gray-500 mb-4">No files captured yet.</p>
                  </div>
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

export default IdVerificationFilesShow;
