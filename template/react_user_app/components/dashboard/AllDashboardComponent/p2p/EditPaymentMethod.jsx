"use client";

import EditPaymentMethodModal from "@/components/common/EditPaymentMethodModal";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { Icon } from "@iconify/react";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";

const EditPaymentMethod = ({ isOpen, onClose, refreshList, editData }) => {
  const networkService = new NetworkService();
  const [manualFields, setManualFields] = useState({});
  const [loading, setLoading] = useState(false);
  const t = useT();

  const extractStringValue = (value) => {
    if (value === null || value === undefined) return "";
    if (typeof value === "object") {
      return value?.value ?? value?.url ?? value?.text ?? "";
    }
    return String(value);
  };

  const isImageUrl = (url) => {
    if (!url || typeof url !== "string") return false;
    return /\.(jpg|jpeg|png|gif|webp|bmp|svg|ico)(\?.*)?$/i.test(url);
  };

  useEffect(() => {
    if (isOpen && editData) {
      const populated = {};
      editData.fields?.forEach((field) => {
        if (field.type === "file") {
          const fileUrl =
            typeof field.value === "object" && field.value !== null
              ? (field.value?.url ?? field.value?.value ?? null)
              : field.value || null;

          populated[field.name] = fileUrl
            ? {
                preview: fileUrl,
                existingUrl: fileUrl,
                name: fileUrl.split("/").pop() || field.name,
                isImage: isImageUrl(fileUrl),
                file: null,
              }
            : null;
        } else {
          populated[field.name] = extractStringValue(field.value);
        }
      });
      setManualFields(populated);
    }
  }, [isOpen, editData]);

  const handleFieldChange = (fieldName, value) => {
    setManualFields((prev) => ({ ...prev, [fieldName]: value }));
  };

  // File input change
  const handleFileChange = (e, fieldName) => {
    const file = e.target.files[0];
    if (!file) return;

    const isImage = file.type.startsWith("image/");
    const preview = isImage ? URL.createObjectURL(file) : null;

    setManualFields((prev) => ({
      ...prev,
      [fieldName]: {
        file,
        preview,
        existingUrl: null,
        name: file.name,
        isImage,
      },
    }));
  };

  // Remove file
  const handleRemoveFile = (fieldName) => {
    setManualFields((prev) => ({ ...prev, [fieldName]: null }));
  };

  // Submit
  const handleSubmit = async () => {
    try {
      if (!editData?.id) return;

      const formData = new FormData();
      formData.append("_method", "put");

      let hasValidationError = false;

      editData.fields?.forEach((field) => {
        const value = manualFields[field.name];

        if (field.validation === "required" && !value) {
          toast.error(`${field.name} is required`);
          hasValidationError = true;
          return;
        }

        if (field.type === "file") {
          if (value?.file instanceof File) {
            formData.append(`fields[${field.name}]`, value.file);
          } else if (value?.existingUrl) {
            formData.append(`fields[${field.name}]`, value.existingUrl);
          } else {
            formData.append(`fields[${field.name}]`, "");
          }
        } else {
          const safeValue =
            typeof value === "object" && value !== null
              ? extractStringValue(value)
              : (value ?? "");
          formData.append(`fields[${field.name}]`, safeValue);
        }
      });

      if (hasValidationError) return;

      setLoading(true);

      const res = await networkService.postFormData(
        ApiPath.editPaymentMethod(editData.id),
        formData,
      );

      if (res.status === "completed") {
        toast.success("Payment method updated successfully");
        refreshList?.();
        onClose();
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <EditPaymentMethodModal
      isOpen={isOpen}
      onClose={onClose}
      title={t("p2p.editPaymentAccount")}
      footer={
        <button
          onClick={handleSubmit}
          disabled={loading}
          className="group primary-button primary-button-xl w-full"
        >
          <span className="primary-button-hover-effect"></span>
          <span className="primary-button-text flex items-center justify-center gap-2">
            {loading && (
              <Icon
                icon="lucide:loader-2"
                className="animate-spin"
                width="18"
              />
            )}
            {loading ? t("p2p.updating") : t("p2p.editAccount")}
          </span>
        </button>
      }
    >
      <div className="grid grid-cols-12 gap-5">
        {editData?.fields?.map((field, index) => (
          <div key={index} className="col-span-12">
            <label className="user-label">
              {field.name}
              {field.validation === "required" && (
                <span className="text-user-error">*</span>
              )}
            </label>

            {/* textarea */}
            {field.type === "textarea" && (
              <textarea
                className="user-textarea"
                placeholder={field.name}
                value={
                  typeof manualFields[field.name] === "string"
                    ? manualFields[field.name]
                    : ""
                }
                onChange={(e) => handleFieldChange(field.name, e.target.value)}
              />
            )}

            {/* text */}
            {field.type === "text" && (
              <input
                className="user-input"
                placeholder={field.name}
                value={
                  typeof manualFields[field.name] === "string"
                    ? manualFields[field.name]
                    : ""
                }
                onChange={(e) => handleFieldChange(field.name, e.target.value)}
              />
            )}

            {/* file upload with preview */}
            {field.type === "file" && (
              <div
                onClick={() =>
                  document.getElementById(`edit-file-${index}`).click()
                }
                className="h-[140px] relative border-2 border-dashed border-[rgba(45,45,45,0.16)] rounded-2xl bg-white cursor-pointer overflow-hidden"
              >
                <input
                  id={`edit-file-${index}`}
                  type="file"
                  className="hidden"
                  onChange={(e) => handleFileChange(e, field.name)}
                />

                {!manualFields[field.name] ? (
                  <div className="flex flex-col items-center justify-center h-full">
                    <Icon
                      icon="lucide:upload"
                      width="24"
                      height="24"
                      className="text-user-paragraph mb-[7px]"
                    />
                    <p className="text-user-paragraph font-semibold text-[14px]">
                      Upload Your File
                    </p>
                  </div>
                ) : (
                  <>
                    {manualFields[field.name]?.isImage ? (
                      <img
                        src={manualFields[field.name].preview}
                        alt={field.name}
                        className="w-full h-full object-contain p-1.5"
                      />
                    ) : (
                      <div className="flex items-center justify-center h-full p-4">
                        <p className="text-user-paragraph font-semibold text-[14px]">
                          {manualFields[field.name]?.name}
                        </p>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveFile(field.name);
                      }}
                      className="absolute top-2 rtl:left-2 ltr:right-2 bg-user-error rounded-full p-1 shadow"
                    >
                      <Icon
                        icon="lucide:x"
                        width="18"
                        height="18"
                        className="text-white"
                      />
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </EditPaymentMethodModal>
  );
};

export default EditPaymentMethod;
