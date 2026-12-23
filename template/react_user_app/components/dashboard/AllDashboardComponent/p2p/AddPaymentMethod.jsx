"use client";

import AddPaymentMethodModal from "@/components/common/AddPaymentMethodModal";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { Icon } from "@iconify/react";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";

const AddPaymentMethod = ({
  isOpen,
  onClose,
  refreshList,
  isP2PDetails = false,
  fiatCurrencyID,
}) => {
  const networkService = new NetworkService();
  const [paymentMethods, setPaymentMethods] = useState([]);
  const [selectedMethodId, setSelectedMethodId] = useState("");
  const [selectedMethod, setSelectedMethod] = useState(null);
  const [manualFields, setManualFields] = useState({});
  const [loading, setLoading] = useState(false);
  const t = useT();

  // fetch payment methods
  const fetchPaymentMethods = async () => {
    try {
      let res;
      if (isP2PDetails) {
        res = await networkService.get(ApiPath.paymentMethods, {
          currency_id: fiatCurrencyID,
        });
      } else {
        res = await networkService.get(ApiPath.paymentMethods);
      }

      if (res.status === "completed") {
        setPaymentMethods(res.data.data.payment_methods);
        setSelectedMethod(null);
        setSelectedMethodId("");
        setManualFields({});
      }
    } catch (error) {
      toast.error("Failed to fetch payment methods");
      console.error("fetchPaymentMethods error:", error);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchPaymentMethods();
    }
  }, [isOpen, isP2PDetails, fiatCurrencyID]);

  // handle method change
  const handleMethodChange = (value) => {
    setSelectedMethodId(value);

    const method = paymentMethods.find((m) => String(m.id) === String(value));

    setSelectedMethod(method || null);
    setManualFields({});
  };

  // handle text / textarea change
  const handleFieldChange = (fieldName, value) => {
    setManualFields((prev) => ({
      ...prev,
      [fieldName]: value,
    }));
  };

  // handle file change with preview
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
        name: file.name,
        isImage,
      },
    }));
  };

  // remove file
  const handleRemoveFile = (fieldName) => {
    setManualFields((prev) => ({
      ...prev,
      [fieldName]: null,
    }));
  };

  // submit
  const handleSubmit = async () => {
    try {
      if (!selectedMethodId) {
        toast.error("Please select payment method");
        return;
      }

      const formData = new FormData();
      formData.append("payment_method_id", selectedMethodId);

      for (const field of selectedMethod.fields) {
        const value = manualFields[field.name];

        if (field.validation === "required" && !value) {
          toast.error(`${field.name} is required`);
          return;
        }

        if (field.type === "file" && value?.file instanceof File) {
          formData.append(`fields[${field.name}]`, value.file);
        } else {
          formData.append(`fields[${field.name}]`, value ?? "");
        }
      }

      setLoading(true);

      const res = await networkService.postFormData(
        ApiPath.paymentMethodStore,
        formData,
      );

      if (res.status === "completed") {
        toast.success("Payment method added successfully");

        refreshList?.();

        onClose();

        setSelectedMethod(null);
        setSelectedMethodId("");
        setManualFields({});
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to add payment method");
      console.error("handleSubmit error:", error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AddPaymentMethodModal
      isOpen={isOpen}
      onClose={onClose}
      title={t("p2p.addPaymentMethod")}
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
            {loading ? t("p2p.adding") : t("p2p.addMethod")}
          </span>
        </button>
      }
    >
      <div className="grid grid-cols-12 gap-5">
        {/* Select Method */}
        <div className="col-span-12">
          <label className="user-label">
            {t("p2p.selectPaymentMethod")}
            <span className="text-user-error">*</span>
          </label>

          <Select value={selectedMethodId} onValueChange={handleMethodChange}>
            <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px] text-user-text focus:outline-none focus:shadow-outline">
              <SelectValue placeholder={t("p2p.selectPaymentMethod")} />
            </SelectTrigger>

            <SelectContent>
              <SelectGroup>
                <SelectLabel>{t("p2p.availablePaymentMethods")}</SelectLabel>

                {paymentMethods.map((method) => (
                  <SelectItem key={method.id} value={String(method.id)}>
                    {method.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>

        {/* Dynamic Fields */}
        {selectedMethod &&
          selectedMethod.fields?.map((field, index) => (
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
                  value={manualFields[field.name] || ""}
                  onChange={(e) =>
                    handleFieldChange(field.name, e.target.value)
                  }
                />
              )}

              {/* text */}
              {field.type === "text" && (
                <input
                  className="user-input"
                  placeholder={field.name}
                  value={manualFields[field.name] || ""}
                  onChange={(e) =>
                    handleFieldChange(field.name, e.target.value)
                  }
                />
              )}

              {/* file upload with preview */}
              {field.type === "file" && (
                <div
                  onClick={() =>
                    document.getElementById(`manual-file-${index}`).click()
                  }
                  className="h-[140px] relative border-2 border-dashed border-[rgba(45,45,45,0.16)] rounded-2xl bg-white cursor-pointer overflow-hidden"
                >
                  <input
                    id={`manual-file-${index}`}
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
                            {manualFields[field.name].name}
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
    </AddPaymentMethodModal>
  );
};

export default AddPaymentMethod;
