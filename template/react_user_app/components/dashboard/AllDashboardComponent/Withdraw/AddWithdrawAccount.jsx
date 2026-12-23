"use client";

import defaultWalletIcon from "@/assets/dashboard/icon/wallet-default.jpg";
import VerifyPasscodeModal from "@/components/common/VerifyPasscodeModal";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import { useUser } from "@/context/UserContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { getSettingValue } from "@/utils/utils";
import { Icon } from "@iconify/react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";

const AddWithdrawAccount = () => {
  const network = new NetworkService();
  const router = useRouter();
  const [wallets, setWallets] = useState([]);
  const [walletsLoading, setWalletsLoading] = useState(false);
  const [selectWallet, setSelectWallet] = useState("");
  const [withdrawMethod, setWithdrawMethod] = useState([]);
  const [methodsLoading, setMethodsLoading] = useState(false);
  const [selectMethodId, setSelectMethodId] = useState("");
  const [selectMethod, setSelectMethod] = useState(null);
  const [manualFields, setManualFields] = useState({});
  const [loading, setLoading] = useState(false);
  const [addWithdrawAccountModal, setAddWithdrawAccountModal] = useState(false);
  const [passcode, setPasscode] = useState("");
  const [passcodeVerifyLoading, setPasscodeVerifyLoading] = useState(false);
  const { settings } = useSettings();
  const { user } = useUser();
  const siteWithdrawPasscodeStatus = getSettingValue(
    settings,
    "withdraw_passcode_status"
  );
  const currencySymbol = getSettingValue(settings, "currency_symbol");
  const t = useT();

  // fetch wallets
  const walletsData = async () => {
    try {
      setWalletsLoading(true);
      const res = await network.get(ApiPath.wallets);
      if (res.status === "completed") {
        setWallets(res.data.data.wallets);
      }
    } finally {
      setWalletsLoading(false);
    }
  };

  // fetch withdraw methods for selected wallet
  const withdrawMethodData = async () => {
    if (!selectWallet) return;
    try {
      setMethodsLoading(true);
      const res = await network.get(ApiPath.withdrawMethods, {
        currency: selectWallet,
      });
      if (res.status === "completed") {
        setWithdrawMethod(res.data.data);
      }
    } finally {
      setMethodsLoading(false);
    }
  };

  // handle withdraw method select
  const handleMethodChange = (value) => {
    setSelectMethodId(value);
    const selected = withdrawMethod.find((m) => m.id === parseInt(value));
    setSelectMethod(selected || null);
    setManualFields({});
  };

  // handle manual text/textarea fields
  const handleManualFieldChange = (fieldName, value) => {
    setManualFields((prev) => ({
      ...prev,
      [fieldName]: value,
    }));
  };

  // handle file input for manual field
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

  // delete uploaded file
  const handleRemoveFile = (fieldName) => {
    setManualFields((prev) => ({
      ...prev,
      [fieldName]: null,
    }));
  };

  // create withdraw account
  const handleCreateWithdrawAccount = async () => {
    setLoading(true);
    try {
      if (!selectWallet) {
        toast.error("Please select wallet");
        return;
      }

      if (!selectMethod) {
        toast.error("Please select method");
        return;
      }

      const missingRequired = selectMethod?.fields?.some(
        (f) => f.validation === "required" && !manualFields[f.name]
      );

      if (missingRequired) {
        toast.error("Please fill all required fields");
        return;
      }

      const formData = new FormData();
      formData.append(
        "wallet_id",
        selectWallet === "default" ? "default" : selectWallet
      );
      formData.append("withdraw_method_id", selectMethod.id);
      formData.append("method_name", selectMethod.name);

      selectMethod?.fields?.forEach((field) => {
        const fieldValue = manualFields[field.name];

        formData.append(`credentials[${field.name}][type]`, field.type);
        formData.append(
          `credentials[${field.name}][validation]`,
          field.validation
        );

        if (field.type === "file" && fieldValue?.file instanceof File) {
          formData.append(`credentials[${field.name}][value]`, fieldValue.file);
        } else {
          formData.append(
            `credentials[${field.name}][value]`,
            fieldValue || ""
          );
        }
      });

      const res = await network.postFormData(ApiPath.withdrawAccount, formData);

      if (res.status === "completed") {
        toast.success("Withdraw account created successfully!");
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
        handleCreateWithdrawAccount();
        setAddWithdrawAccountModal(false);
        setPasscode("");
      }
    } finally {
      setPasscodeVerifyLoading(false);
    }
  };

  // effects
  useEffect(() => {
    walletsData();
  }, []);

  useEffect(() => {
    if (selectWallet) {
      withdrawMethodData();
      setSelectMethodId("");
      setSelectMethod(null);
      setManualFields({});
    }
  }, [selectWallet]);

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

      <div className="max-w-[514px] mx-auto">
        <div className="grid grid-cols-12 gap-7">
          <div className="col-span-12">
            <label className="user-label">
              {t("label.wallet")} <span className="text-red-500">*</span>
            </label>
            <Select
              value={selectWallet}
              onValueChange={(value) => setSelectWallet(value)}
              disabled={walletsLoading}
            >
              <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px] text-user-text">
                <SelectValue
                  placeholder={
                    walletsLoading
                      ? t("placeholder.loadingWallets")
                      : t("placeholder.selectWallet")
                  }
                />
              </SelectTrigger>
              <SelectContent className="rounded-[16px]">
                <SelectGroup>
                  <SelectLabel>{t("placeholder.availableWallets")}</SelectLabel>
                  {wallets.map((wallet) => (
                    <SelectItem
                      key={wallet.code}
                      value={wallet.is_default ? "default" : wallet.id}
                    >
                      <div className="flex items-center gap-2">
                        <div className="image-or-icon">
                          {wallet.is_default ? (
                            <div className="symbol h-[20px] w-[20px] border border-[#9E9A9F] rounded-full flex items-center justify-center bg-white">
                              <p className="text-[#9E9A9F] text-[12px] font-bold">
                                {currencySymbol}
                              </p>
                            </div>
                          ) : (
                            <Image
                              src={wallet.icon || defaultWalletIcon}
                              alt="wallet"
                              width={24}
                              height={24}
                              unoptimized
                              className="w-[18px] h-[18px] rounded-full"
                            />
                          )}
                        </div>
                        {wallet.name} ({wallet.formatted_balance} {wallet.code})
                      </div>
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          <div className="col-span-12">
            <label className="user-label">
              {t("label.withdrawMethod")}{" "}
              <span className="text-red-500">*</span>
            </label>
            <Select
              value={selectMethodId}
              onValueChange={handleMethodChange}
              disabled={methodsLoading}
            >
              <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px] text-user-text">
                <SelectValue
                  placeholder={
                    methodsLoading
                      ? t("placeholder.loadingMethods")
                      : t("placeholder.selectMethod")
                  }
                />
              </SelectTrigger>
              <SelectContent className="rounded-[16px]">
                <SelectGroup>
                  <SelectLabel>Available Methods</SelectLabel>
                  {withdrawMethod.map((method) => (
                    <SelectItem key={method.id} value={method.id.toString()}>
                      {method.name}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          {selectMethod?.fields?.map((field, index) => (
            <div className="col-span-12" key={index}>
              <label className="user-label">
                {field.name}{" "}
                {field.validation === "required" && (
                  <span className="text-red-500">*</span>
                )}
              </label>

              {field.type === "textarea" ? (
                <textarea
                  className="user-textarea"
                  placeholder={field.name}
                  value={manualFields[field.name] || ""}
                  onChange={(e) =>
                    handleManualFieldChange(field.name, e.target.value)
                  }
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
                  className="user-input"
                  placeholder={field.name}
                  value={manualFields[field.name] || ""}
                  onChange={(e) =>
                    handleManualFieldChange(field.name, e.target.value)
                  }
                />
              )}
            </div>
          ))}

          <div className="col-span-12">
            <button
              className="group primary-button w-full"
              type="button"
              onClick={() => {
                if (
                  siteWithdrawPasscodeStatus === "1" &&
                  user?.passcode !== "0"
                ) {
                  setAddWithdrawAccountModal(true);
                  return;
                }
                handleCreateWithdrawAccount();
              }}
              disabled={loading}
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">
                {loading ? (
                  <div className="flex items-center gap-2">
                    <Spinner />
                    {t("buttonText.creating")}
                  </div>
                ) : (
                  t("buttonText.create")
                )}
              </span>
            </button>
          </div>
        </div>
      </div>

      <VerifyPasscodeModal
        isOpen={addWithdrawAccountModal}
        onClose={() => setAddWithdrawAccountModal(false)}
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

export default AddWithdrawAccount;
