"use client";

import { Spinner } from "@/components/ui/spinner";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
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
    <div>
      <div className="max-w-[515px] mx-auto">
        <form onSubmit={handlePasswordChange}>
          <div className="space-y-4 sm:space-y-6">
            <div>
              <label className="user-label">
                {t("label.currentPassword")}{" "}
                <span className="text-red-500">*</span>
              </label>
              <input
                type="password"
                className="user-input"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>

            <div>
              <label className="user-label">
                {t("label.newPassword")} <span className="text-red-500">*</span>
              </label>
              <input
                type="password"
                className="user-input"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <div>
              <label className="user-label">
                {t("label.confirmPassword")}{" "}
                <span className="text-red-500">*</span>
              </label>
              <input
                type="password"
                className="user-input"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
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
                      {t("buttonText.updating")}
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
