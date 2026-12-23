"use client";

import { Spinner } from "@/components/ui/spinner";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { Icon } from "@iconify/react";
import { useState } from "react";
import { toast } from "react-toastify";

const PasswordSettings = () => {
  const network = new NetworkService();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const t = useT();

  const handleValidated = () => {
    if (currentPassword === "") {
      toast.error("Current password is required.");
      return false;
    }
    if (newPassword === "") {
      toast.error("New password is required.");
      return false;
    }
    if (confirmPassword === "") {
      toast.error("Confirm password is required.");
      return false;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match.");
      return false;
    }
    if (newPassword === currentPassword) {
      toast.error("New password cannot be same as current password.");
      return false;
    }
    if (newPassword.length < 8) {
      toast.error("New password must be at least 8 characters.");
      return false;
    }

    return true;
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (!handleValidated()) return;

    setLoading(true);
    try {
      const requestBody = {
        current_password: currentPassword,
        password: newPassword,
        password_confirmation: confirmPassword,
      };
      const res = await network.post(ApiPath.changePassword, requestBody);
      if (res.status === "completed") {
        toast.success("Password changed successfully!");
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-b-[8px] p-[20px]">
      <div className="max-w-[514px] mx-auto pt-[10px] pb-[30px]">
        <form onSubmit={handlePasswordChange}>
          <div className="space-y-6">
            <div className="relative">
              <input
                type="password"
                className="user-input user-input-left"
                placeholder={t("label.currentPassword")}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
              <div className="icon absolute top-[50%] -translate-y-1/2 rtl:right-4 ltr:left-4">
                <Icon
                  icon="hugeicons:circle-lock-01"
                  width="24"
                  height="24"
                  className="w-[18px] h-[18px] text-[#9E9A9F]"
                />
              </div>
              <div className="absolute top-[50%] -translate-y-1/2 rtl:right-[43px] ltr:left-[43px]">
                <span className="block w-[2px] h-[16px] bg-[rgba(12,3,16,0.20)]"></span>
              </div>
            </div>

            <div className="relative">
              <input
                type="password"
                className="user-input user-input-left"
                placeholder={t("label.newPassword")}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <div className="icon absolute top-[50%] -translate-y-1/2 rtl:right-4 ltr:left-4">
                <Icon
                  icon="hugeicons:circle-lock-01"
                  width="24"
                  height="24"
                  className="w-[18px] h-[18px] text-[#9E9A9F]"
                />
              </div>
              <div className="absolute top-[50%] -translate-y-1/2 rtl:right-[43px] ltr:left-[43px]">
                <span className="block w-[2px] h-[16px] bg-[rgba(12,3,16,0.20)]"></span>
              </div>
            </div>
            <div className="relative">
              <input
                type="password"
                className="user-input user-input-left"
                placeholder={t("label.confirmPassword")}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
              <div className="icon absolute top-[50%] -translate-y-1/2 rtl:right-4 ltr:left-4">
                <Icon
                  icon="hugeicons:circle-lock-01"
                  width="24"
                  height="24"
                  className="w-[18px] h-[18px] text-[#9E9A9F]"
                />
              </div>
              <div className="absolute top-[50%] -translate-y-1/2 rtl:right-[43px] ltr:left-[43px]">
                <span className="block w-[2px] h-[16px] bg-[rgba(12,3,16,0.20)]"></span>
              </div>
            </div>

            <div className="mt-[30px]">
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
                      {t("buttonText.updatingPassword")}
                    </div>
                  ) : (
                    t("buttonText.updatePassword")
                  )}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default PasswordSettings;
