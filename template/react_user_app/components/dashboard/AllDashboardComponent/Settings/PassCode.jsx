"use client";
import AddBillingModal from "@/components/common/AddBillingModal";
import { Spinner } from "@/components/ui/spinner";
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import { useUser } from "@/context/UserContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { getSettingValue } from "@/utils/utils";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";

const PassCode = () => {
  const network = new NetworkService();
  const [showAddBalanceModal, setAddBalanceModal] = useState(false);
  const [passcode, setPasscode] = useState("");
  const [oldPasscode, setOldPasscode] = useState("");
  const [newPasscode, setNewPasscode] = useState("");
  const [confirmPasscode, setConfirmPasscode] = useState("");
  const [password, setPassword] = useState("");
  const [generatePasscodeLoading, setGeneratePasscodeLoading] = useState(false);
  const [disablePasscodeLoading, setDisablePasscodeLoading] = useState(false);
  const [changePasscodeLoading, setChangePasscodeLoading] = useState(false);
  const [hasPasscode, setHasPasscode] = useState(null);
  const { settings } = useSettings();
  const { user, refreshUser } = useUser();
  const isLoading = !settings || !user || hasPasscode === null;
  const sitePasscodeVerification = getSettingValue(
    settings,
    "passcode_verification"
  );
  const t = useT();

  // Update hasPasscode when user changes
  useEffect(() => {
    if (user?.passcode !== undefined) {
      setHasPasscode(user.passcode !== "0");
    }
  }, [user?.passcode]);

  const handleGeneratePasscode = async () => {
    if (passcode !== confirmPasscode) {
      toast.error("Passcode does not match.");
      return;
    }
    if (passcode.length !== 6) {
      toast.error("Passcode must be 6 digits.");
      return;
    }

    try {
      setGeneratePasscodeLoading(true);
      const res = await network.post(ApiPath.generatePasscode, {
        passcode: passcode,
        passcode_confirmation: confirmPasscode,
      });
      if (res.status === "completed") {
        toast.success("Passcode generated successfully!");
        setPasscode("");
        setConfirmPasscode("");
        setAddBalanceModal(false);
        setHasPasscode(true);
        if (refreshUser) {
          await refreshUser();
        }
      }
    } finally {
      setGeneratePasscodeLoading(false);
    }
  };

  const handleDisablePasscode = async () => {
    if (!password) return toast.error("Please enter your password.");
    try {
      setDisablePasscodeLoading(true);
      const res = await network.post(ApiPath.disablePasscode, {
        password: password,
      });
      if (res.status === "completed") {
        toast.success("Passcode disabled successfully!");
        setPassword("");
        setHasPasscode(false);
        if (refreshUser) {
          await refreshUser();
        }
      }
    } finally {
      setDisablePasscodeLoading(false);
    }
  };

  const handlePasscodeChange = async () => {
    if (!oldPasscode) return toast.error("Please enter your old passcode.");
    if (!newPasscode) return toast.error("Please enter your new passcode.");
    if (!confirmPasscode)
      return toast.error("Please confirm your new passcode.");
    if (newPasscode !== confirmPasscode) {
      toast.error("Passcode does not match.");
      return;
    }
    if (newPasscode.length !== 6) {
      toast.error("Passcode must be 6 digits.");
      return;
    }

    try {
      setChangePasscodeLoading(true);
      const res = await network.post(ApiPath.changePasscode, {
        old_passcode: oldPasscode,
        passcode: newPasscode,
        passcode_confirmation: confirmPasscode,
      });
      if (res.status === "completed") {
        toast.success("Passcode changed successfully!");
        setOldPasscode("");
        setNewPasscode("");
        setConfirmPasscode("");
      }
    } finally {
      setChangePasscodeLoading(false);
    }
  };

  return (
    <>
      {isLoading && (
        <div className="animate-pulse space-y-4">
          <div className="h-6 w-32 bg-gray-300 rounded"></div>
          <div className="h-4 w-80 bg-gray-300 rounded"></div>
          <div className="h-10 w-40 bg-gray-300 rounded mt-6"></div>
        </div>
      )}

      {!isLoading &&
        sitePasscodeVerification === "1" &&
        (!hasPasscode ? (
          <div>
            <p className="text-user-text font-semibold text-xl mb-3">
              {t("label.passcode")}
            </p>
            <p className="text-user-paragraph font-medium text-base mb-8 max-w-4xl">
              {t("title.createPasscodeText")}
            </p>

            <button
              className="group primary-button"
              onClick={() => setAddBalanceModal(true)}
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">
                {t("buttonText.generatePasscode")}
              </span>
            </button>

            <AddBillingModal
              isOpen={showAddBalanceModal}
              onClose={() => setAddBalanceModal(false)}
              title={t("label.passcode")}
              footer={
                <>
                  <button
                    className="group primary-button w-full"
                    type="button"
                    onClick={handleGeneratePasscode}
                    disabled={generatePasscodeLoading}
                  >
                    <span className="primary-button-hover-effect"></span>
                    <span className="primary-button-text">
                      {generatePasscodeLoading ? (
                        <div className="flex items-center gap-2">
                          <Spinner />
                          {t("buttonText.generating")}
                        </div>
                      ) : (
                        t("buttonText.generatePasscode")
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
                      {t("label.passcode")}{" "}
                      <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="password"
                      className="user-input"
                      value={passcode}
                      onChange={(e) => setPasscode(e.target.value)}
                    />
                  </div>

                  <div className="col-span-12">
                    <label className="user-label">
                      {t("label.confirmPasscode")}{" "}
                      <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="password"
                      className="user-input"
                      value={confirmPasscode}
                      onChange={(e) => setConfirmPasscode(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </AddBillingModal>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 2xl:gap-30 max-w-6xl">
            <div>
              <p className="text-user-text font-semibold text-xl mb-3">
                {t("title.disablePasscode")}
              </p>
              <div>
                <div className="grid grid-cols-12 gap-6">
                  <div className="col-span-12">
                    <label className="user-label">
                      {t("label.password")}{" "}
                      <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="password"
                      className="user-input"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>
                  <div className="col-span-12">
                    <button
                      className="group primary-button w-full"
                      type="button"
                      onClick={handleDisablePasscode}
                      disabled={disablePasscodeLoading}
                    >
                      <span className="primary-button-hover-effect"></span>
                      <span className="primary-button-text">
                        {disablePasscodeLoading ? (
                          <div className="flex items-center gap-2">
                            <Spinner />
                            {t("buttonText.disabling")}
                          </div>
                        ) : (
                          t("buttonText.disable")
                        )}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
            <div>
              <p className="text-user-text font-semibold text-xl mb-3">
                {t("title.changePasscode")}
              </p>
              <div>
                <div className="grid grid-cols-12 gap-6">
                  <div className="col-span-12">
                    <label className="user-label">
                      {t("label.oldPasscode")}{" "}
                      <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="password"
                      className="user-input"
                      value={oldPasscode}
                      onChange={(e) => setOldPasscode(e.target.value)}
                    />
                  </div>
                  <div className="col-span-12">
                    <label className="user-label">
                      {t("label.newPasscode")}{" "}
                      <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="password"
                      className="user-input"
                      value={newPasscode}
                      onChange={(e) => setNewPasscode(e.target.value)}
                    />
                  </div>
                  <div className="col-span-12">
                    <label className="user-label">
                      {t("label.confirmPasscode")}{" "}
                      <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="password"
                      className="user-input"
                      value={confirmPasscode}
                      onChange={(e) => setConfirmPasscode(e.target.value)}
                    />
                  </div>
                  <div className="col-span-12">
                    <button
                      className="group primary-button w-full"
                      type="button"
                      onClick={handlePasscodeChange}
                      disabled={changePasscodeLoading}
                    >
                      <span className="primary-button-hover-effect"></span>
                      <span className="primary-button-text">
                        {changePasscodeLoading ? (
                          <div className="flex items-center gap-2">
                            <Spinner />
                            {t("buttonText.changingPasscode")}
                          </div>
                        ) : (
                          t("buttonText.changePasscode")
                        )}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ))}
    </>
  );
};

export default PassCode;
