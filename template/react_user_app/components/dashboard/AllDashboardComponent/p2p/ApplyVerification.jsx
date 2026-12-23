"use client";

import infoIcon from "@/assets/dashboard/icon/info-icon.png";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { Icon } from "@iconify/react";
import Image from "next/image";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";

const ApplyVerification = () => {
  const network = new NetworkService();
  const [verifyTraderStatus, setVerifyTraderStatus] = useState(null);
  const [verifyStatusLoading, setVerifyStatusLoading] = useState(true);
  const [fieldValues, setFieldValues] = useState({});
  const [loading, setLoading] = useState(false);
  const t = useT();

  // fetch verify trader status
  const fetchVerifyTraderStatus = async () => {
    setVerifyStatusLoading(true);
    try {
      const res = await network.get(ApiPath.p2pVerifyTraderStatus);
      if (res.status === "completed") {
        const statusData = res.data?.data || null;
        setVerifyTraderStatus(statusData);

        const initialValues = {};
        statusData?.application_form?.fields?.forEach((field) => {
          initialValues[field.name] = "";
        });
        setFieldValues(initialValues);
      }
    } finally {
      setVerifyStatusLoading(false);
    }
  };

  // handle field change
  const handleFieldChange = (fieldName, value) => {
    setFieldValues((prev) => ({
      ...prev,
      [fieldName]: value,
    }));
  };

  // handle file change
  const handleFileChange = (e, field) => {
    const file = e.target.files?.[0];

    if (!file) return;

    const isImage = file.type.startsWith("image/");
    const preview = isImage ? URL.createObjectURL(file) : null;

    handleFieldChange(field.name, {
      file,
      preview,
      name: file.name,
      isImage,
    });
  };

  // remove file
  const removeFile = (fieldName) => {
    const previousValue = fieldValues[fieldName];
    if (previousValue?.preview) {
      URL.revokeObjectURL(previousValue.preview);
    }

    handleFieldChange(fieldName, "");
  };

  // validate form
  const validateForm = () => {
    const fields = verifyTraderStatus?.application_form?.fields || [];

    for (const field of fields) {
      const value = fieldValues[field.name];
      const isRequired = field.validation === "required";
      const isFileField =
        field.type === "file" ||
        field.type === "camera" ||
        field.type === "front_camera";

      if (!isRequired) continue;

      if (isFileField) {
        if (!value?.file) {
          toast.error(`${field.name} is required`);
          return false;
        }
      } else if (!String(value || "").trim()) {
        toast.error(`${field.name} is required`);
        return false;
      }
    }

    return true;
  };

  // submit
  const handleSubmit = async () => {
    if (!validateForm()) {
      return;
    }

    try {
      setLoading(true);
      const formData = new FormData();
      verifyTraderStatus?.application_form?.fields?.forEach((field) => {
        const value = fieldValues[field.name];
        const isFileField =
          field.type === "file" ||
          field.type === "camera" ||
          field.type === "front_camera";

        if (isFileField) {
          if (value?.file instanceof File) {
            formData.append(`fields[${field.name}]`, value.file);
          }
        } else {
          formData.append(`fields[${field.name}]`, value ?? "");
        }
      });

      const res = await network.postFormData(
        ApiPath.p2pVerifyTraderApply,
        formData,
      );

      if (res.status === "completed") {
        toast.success("Verification application submitted successfully");
        await fetchVerifyTraderStatus();
      }
    } finally {
      setLoading(false);
    }
  };

  // effects
  useEffect(() => {
    fetchVerifyTraderStatus();
  }, []);

  const formFields = verifyTraderStatus?.application_form?.fields || [];

  if (verifyStatusLoading) {
    return (
      <div className="flex justify-center items-center min-h-[30vh]">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div>
      {verifyTraderStatus?.is_verified === true ? (
        <div className="max-w-[700px] mx-auto border border-[#0DAA6B] bg-[rgba(13,170,107,0.08)] p-5 rounded-[16px]">
          <h5 className="text-user-text text-[20px] font-semibold">
            {t("p2p.youAreVerifiedTrader")}
          </h5>
          <p className="text-user-paragraph text-[14px] mt-2">
            {t("p2p.verifiedTraderStatusActive")}
          </p>
        </div>
      ) : verifyTraderStatus?.last_application?.status === "pending" ? (
        <div className="max-w-[700px] mx-auto border border-[#FA0] bg-[rgba(255,170,0,0.10)] p-5 rounded-[16px]">
          <h5 className="text-user-text text-[20px] font-semibold">
            {t("p2p.verificationUnderReview")}
          </h5>

          <p className="text-user-paragraph text-[14px] mt-2">
            {t("p2p.verificationRequestReview")}
          </p>

          <p className="text-user-paragraph text-[13px] mt-1">
            {t("p2p.submittedOn")}:{" "}
            {verifyTraderStatus?.last_application?.created_at}
          </p>
        </div>
      ) : verifyTraderStatus?.eligible === true &&
        verifyTraderStatus?.can_apply === true ? (
        <div className="max-w-[700px] mx-auto border border-user-border rounded-[22px] p-5 sm:p-7.5">
          {verifyTraderStatus?.last_application?.status === "rejected" && (
            <div className="mb-5 border border-user-error bg-red-50 p-4 rounded-lg">
              <p className="text-user-error font-semibold">
                {t("p2p.previousVerificationRejected")}
              </p>

              {verifyTraderStatus?.last_application?.message && (
                <p className="text-user-paragraph text-sm mt-1">
                  {t("p2p.reason")}:{" "}
                  {verifyTraderStatus.last_application.message}
                </p>
              )}

              <p className="text-user-paragraph text-sm mt-1">
                {t("p2p.correctInformationApplyAgain")}
              </p>
            </div>
          )}

          <div className="mb-6">
            <p className="text-user-text text-[20px] font-semibold">
              {t("p2p.applyVerification")}
            </p>
            <p className="text-user-paragraph text-[14px] mt-1">
              {t("p2p.fillOutAllRequiredFieldsSubmitVerification")}
            </p>
          </div>

          {formFields.length === 0 ? (
            <p className="text-user-paragraph text-[14px]">
              {t("p2p.noVerificationFormFieldsFound")}
            </p>
          ) : (
            <div className="grid grid-cols-12 gap-5">
              {formFields.map((field, index) => {
                const isRequired = field.validation === "required";
                const isFileField =
                  field.type === "file" ||
                  field.type === "camera" ||
                  field.type === "front_camera";

                const value = fieldValues[field.name];

                return (
                  <div key={`${field.name}-${index}`} className="col-span-12">
                    <label className="user-label">
                      {field.name}
                      {isRequired && <span className="text-user-error">*</span>}
                    </label>

                    {field.type === "text" && (
                      <input
                        className="user-input"
                        placeholder={field.name}
                        value={value || ""}
                        onChange={(e) =>
                          handleFieldChange(field.name, e.target.value)
                        }
                      />
                    )}

                    {field.type === "textarea" && (
                      <textarea
                        className="user-textarea"
                        placeholder={field.name}
                        value={value || ""}
                        onChange={(e) =>
                          handleFieldChange(field.name, e.target.value)
                        }
                      />
                    )}

                    {isFileField && (
                      <div
                        onClick={() =>
                          document
                            .getElementById(`verify-file-${index}`)
                            ?.click()
                        }
                        className="h-[160px] relative border-2 border-dashed border-[rgba(45,45,45,0.16)] rounded-2xl bg-white cursor-pointer overflow-hidden"
                      >
                        <input
                          id={`verify-file-${index}`}
                          type="file"
                          className="hidden"
                          accept="image/*,.pdf"
                          capture={
                            field.type === "front_camera"
                              ? "user"
                              : field.type === "camera"
                                ? "environment"
                                : undefined
                          }
                          onChange={(e) => handleFileChange(e, field)}
                        />

                        {!value ? (
                          <div className="flex flex-col items-center justify-center h-full">
                            <Icon icon="lucide:upload" width="24" />
                            <p className="text-user-paragraph text-[14px]">
                              Upload your file
                            </p>
                          </div>
                        ) : (
                          <>
                            {value?.isImage ? (
                              <img
                                src={value.preview}
                                className="w-full h-full object-contain p-2"
                              />
                            ) : (
                              <div className="flex items-center justify-center h-full">
                                {value.name}
                              </div>
                            )}

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                removeFile(field.name);
                              }}
                              className="absolute top-2 right-2 bg-red-500 p-1 rounded-full"
                            >
                              <Icon
                                icon="lucide:x"
                                width="16"
                                className="text-white"
                              />
                            </button>
                          </>
                        )}
                      </div>
                    )}

                    {field.instructions && (
                      <p className="text-user-paragraph text-[12px] mt-1">
                        {field.instructions}
                      </p>
                    )}
                  </div>
                );
              })}

              <div className="col-span-12">
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={loading}
                  className="primary-button primary-button-xl w-full"
                >
                  <span className="flex items-center justify-center gap-2">
                    {loading && (
                      <Icon
                        icon="lucide:loader-2"
                        className="animate-spin"
                        width="18"
                      />
                    )}
                    {loading ? t("p2p.submitting") : t("p2p.submitForm")}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      ) : verifyTraderStatus?.eligible === false ? (
        <div className="max-w-[514px] mx-auto border border-[#FA0] bg-[rgba(255,170,0,0.10)] p-4 rounded-[16px]">
          <div className="flex gap-3 items-center mb-5">
            <Image src={infoIcon} alt="alert" width={40} height={40} />

            <div>
              <h5 className="text-user-text text-[20px] font-semibold">
                {t("p2p.youAreNotEligibleToApply")}
              </h5>

              <p className="text-user-error text-[14px] font-bold">
                {t("p2p.pleaseFulfillRequirements")}:
              </p>
            </div>
          </div>

          <ul className="!list-disc !list-inside">
            {verifyTraderStatus?.reasons?.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
};

export default ApplyVerification;
