"use client";
import VerifyPasscodeModal from "@/components/common/VerifyPasscodeModal";
import { Spinner } from "@/components/ui/spinner";
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import { useUser } from "@/context/UserContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { getSettingValue } from "@/utils/utils";
import { Icon } from "@iconify/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";

const EditWithdrawAccount = ({ withdrawId }) => {
  const network = new NetworkService();
  const [withdrawAllAccountData, setWithdrawAllAccountData] = useState([]);
  const [manualFields, setManualFields] = useState({});
  const [methodName, setMethodName] = useState("");
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [accountGetLoading, setAccountGetLoading] = useState(false);
  const [editWithdrawAccountModal, setEditWithdrawAccountModal] =
    useState(false);
  const [passcode, setPasscode] = useState("");
  const [passcodeVerifyLoading, setPasscodeVerifyLoading] = useState(false);
  const { settings } = useSettings();
  const { user } = useUser();
  const siteWithdrawPasscodeStatus = getSettingValue(
    settings,
    "withdraw_passcode_status"
  );
  const t = useT();

  // Fetch withdraw accounts
  const withdrawAllAccountDataGet = async () => {
    setAccountGetLoading(true);
    try {
      const res = await network.get(ApiPath.withdrawAccount);
      if (res.status === "completed") {
        setWithdrawAllAccountData(res.data.data);
      }
    } finally {
      setAccountGetLoading(false);
    }
  };

  const selectedAccount = withdrawAllAccountData?.accounts?.find(
    (a) => a.id === Number(withdrawId)
  );

  // Initialize form fields when data is ready
  useEffect(() => {
    if (selectedAccount?.method?.fields) {
      const initialManualFields = {};

      selectedAccount.method.fields.forEach((field) => {
        if (field.type === "file") {
          if (field.value) {
            const fileUrl = field.value;
            const isImage = /\.(jpg|jpeg|png|gif|webp)$/i.test(fileUrl);
            initialManualFields[field.name] = {
              file: null,
              preview: fileUrl,
              name: fileUrl.split("/").pop(),
              isImage,
            };
          } else {
            initialManualFields[field.name] = null;
          }
        } else {
          initialManualFields[field.name] = field.value || "";
        }
      });

      setManualFields(initialManualFields);
      if (selectedAccount?.method_name) {
        setMethodName(selectedAccount.method_name);
      }
    }
  }, [selectedAccount]);

  // Handle manual normal input or textarea
  const handleChange = (e, field) => {
    setManualFields((prev) => ({
      ...prev,
      [field.name]: e.target.value,
    }));
  };

  // Handle file input
  const handleManualFileChange = (e, fieldName) => {
    const file = e.target.files[0];
    if (file) {
      const isImage = file.type.startsWith("image/");
      const preview = isImage ? URL.createObjectURL(file) : null;
      setManualFields((prev) => ({
        ...prev,
        [fieldName]: { file, preview, name: file.name, isImage },
      }));
    }
  };

  // Handle removing file data
  const handleRemoveFile = (fieldName) => {
    setManualFields((prev) => ({
      ...prev,
      [fieldName]: null,
    }));
  };

  // Submit updated data
  const handleSubmit = async (e) => {
    const data = new FormData();
    data.append("method_name", methodName);
    data.append("_method", "put");

    selectedAccount?.method?.fields?.forEach((field) => {
      const fieldValue = manualFields[field.name];
      data.append(`credentials[${field.name}][type]`, field.type);
      data.append(
        `credentials[${field.name}][validation]`,
        field.validation || ""
      );

      if (field.type === "file") {
        if (fieldValue?.file instanceof File) {
          data.append(`credentials[${field.name}][value]`, fieldValue.file);
        } else if (fieldValue?.preview && !fieldValue?.file) {
          data.append(`credentials[${field.name}][value]`, fieldValue.preview);
        } else {
          data.append(`credentials[${field.name}][value]`, "");
        }
      } else {
        data.append(`credentials[${field.name}][value]`, fieldValue || "");
      }
    });

    try {
      setLoading(true);
      const res = await network.postFormData(
        ApiPath.withdrawAccountID(withdrawId),
        data
      );
      if (res.status === "completed") {
        toast.success("Withdraw account updated successfully!");
        await withdrawAllAccountDataGet();
        router.push("/dashboard/withdraw/withdraw-account");
      }
    } finally {
      setLoading(false);
    }
  };

  // handle passcode verify
  const handlePasscodeVerify = async () => {
    try {
      setPasscodeVerifyLoading(true);
      const res = await network.post(ApiPath.verifyPasscode, {
        passcode: passcode,
      });

      if (res.status === "completed") {
        handleSubmit();
        setEditWithdrawAccountModal(false);
        setPasscode("");
      }
    } finally {
      setPasscodeVerifyLoading(false);
    }
  };

  useEffect(() => {
    withdrawAllAccountDataGet();
  }, []);

  const SkeletonCard = () => {
    return (
      <div className="max-w-[514px] mx-auto">
        <div className="grid grid-cols-12 gap-7 animate-pulse">
          <div className="col-span-12 space-y-2">
            <div className="h-4 bg-gray-200 rounded w-32"></div>
            <div className="h-[46px] bg-gray-200 rounded-md w-full"></div>
          </div>
          {[1, 2, 3].map((n) => (
            <div key={n} className="col-span-12 space-y-2">
              <div className="h-4 bg-gray-200 rounded w-40"></div>
              <div className="h-[46px] bg-gray-200 rounded-md w-full"></div>
            </div>
          ))}
          <div className="col-span-12 space-y-2">
            <div className="h-4 bg-gray-200 rounded w-48"></div>
            <div className="h-[140px] bg-gray-200 rounded-xl w-full"></div>
          </div>
          <div className="col-span-12">
            <div className="h-[46px] bg-gray-300 rounded-lg w-full"></div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div>
      <div>
        <Link
          href="/dashboard/withdraw/withdraw-account"
          className="text-user-text text-[14px] font-bold flex items-center gap-2 hover:underline hover:text-user-primary transition-all duration-300 ease-in-out mb-3"
        >
          <Icon
            icon="lucide:arrow-left"
            width="20"
            height="20"
            className="rtl:rotate-180"
          />
          {t("buttonText.backToWithdrawAccount")}
        </Link>
      </div>

      {accountGetLoading ? (
        <SkeletonCard />
      ) : (
        <div className="max-w-[514px] mx-auto">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (
                siteWithdrawPasscodeStatus === "1" &&
                user?.passcode !== "0"
              ) {
                setEditWithdrawAccountModal(true);
                return;
              }
              handleSubmit(e);
            }}
            className="grid grid-cols-12 gap-7"
          >
            <div className="col-span-12">
              <label className="user-label">
                {t("label.withdrawMethod")}{" "}
                <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                className="user-input"
                value={methodName}
                onChange={(e) => setMethodName(e.target.value)}
              />
            </div>

            {selectedAccount?.method?.fields?.map((field, index) => (
              <div key={field.name} className="col-span-12">
                <label className="user-label">
                  {field.name}{" "}
                  {field.validation === "required" && (
                    <span className="text-red-500">*</span>
                  )}
                </label>

                {field.type === "textarea" ? (
                  <textarea
                    name={field.name}
                    value={manualFields[field.name] || ""}
                    onChange={(e) => handleChange(e, field)}
                    className="user-textarea"
                  />
                ) : field.type === "file" ? (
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
                      onChange={(e) => handleManualFileChange(e, field.name)}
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
                        {manualFields[field.name].isImage ? (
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
                ) : (
                  <input
                    type={field.type}
                    name={field.name}
                    value={manualFields[field.name] || ""}
                    onChange={(e) => handleChange(e, field)}
                    className="user-input"
                  />
                )}
              </div>
            ))}
            <div className="col-span-12">
              <button
                className="group primary-button w-full"
                type="submit"
                disabled={loading}
              >
                <span className="primary-button-hover-effect"></span>
                <span className="primary-button-text">
                  {loading ? (
                    <div className="flex items-center gap-2">
                      <Spinner />
                      {t("buttonText.updating")}
                    </div>
                  ) : (
                    t("buttonText.update")
                  )}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      <VerifyPasscodeModal
        isOpen={editWithdrawAccountModal}
        onClose={() => setEditWithdrawAccountModal(false)}
        title={t("label.passcode")}
        footer={
          <>
            <button
              className="group primary-button w-full"
              type="button"
              onClick={handlePasscodeVerify}
              disabled={passcodeVerifyLoading}
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">
                {passcodeVerifyLoading ? (
                  <div className="flex items-center gap-2">
                    <Spinner />
                    {t("buttonText.verifyingPasscode")}
                  </div>
                ) : (
                  t("buttonText.verifyPasscode")
                )}
              </span>
            </button>
          </>
        }
      >
        <div className="mt-[30px]">
          <div className="grid grid-cols-12 gap-6">
            <div className="col-span-12">
              <label className="user-label">
                {t("label.passcode")} <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                className="user-input"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
              />
            </div>
          </div>
        </div>
      </VerifyPasscodeModal>
    </div>
  );
};

export default EditWithdrawAccount;
