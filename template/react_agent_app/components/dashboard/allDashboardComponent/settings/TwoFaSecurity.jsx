"use client";

import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";

const TwoFaSecurity = () => {
  const network = new NetworkService();
  const [pin, setPin] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(true);
  const [userData, setUserData] = useState(null);
  const [qrCode, setQrCode] = useState(null);
  // console.log("user data", userData);
  const t = useT();

  const fetchTwoFAStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await network.get(ApiPath.user, { google2fa_secret: 1 });
      if (res.status === "completed") {
        setUserData(res.data.data.user);
      }
    } catch (error) {
      toast.error("Failed to fetch 2FA status.");
    } finally {
      setLoading(false);
    }
  }, [network]);

  useEffect(() => {
    const loadData = async () => {
      await fetchTwoFAStatus();
    };
    loadData();
  }, []);

  useEffect(() => {
    if (userData?.google2fa_secret) {
      // console.log("2FA secret exists:", userData.google2fa_secret);
      handleGenerateQrCode();
    }
  }, [userData]);

  const handleGenerateQrCode = async () => {
    setLoading(true);
    try {
      const res = await network.post(ApiPath.qrCodeGenerate, {});
      if (res.status === "completed") {
        setQrCode(res.data.data.qr_code);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleEnable2FA = async () => {
    if (!pin) return toast.error("Please enter the PIN.");
    if (pin.length !== 6) return toast.error("PIN must be 6 digits.");
    setLoading(true);
    try {
      const res = await network.post(ApiPath.enable2FA, {
        one_time_password: pin,
      });
      if (res.status === "completed") {
        toast.success("2FA enabled successfully!");
        setPin("");
        setQrCode(null);
        await fetchTwoFAStatus();
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDisable2FA = async () => {
    if (!password) return toast.error("Please enter your password.");
    setLoading(true);
    try {
      const res = await network.post(ApiPath.disable2FA, {
        one_time_password: password,
      });
      if (res.status === "completed") {
        toast.success("2FA disabled successfully!");
        setPassword("");
        await fetchTwoFAStatus();
      }
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-b-[8px] p-[20px]">
        <div className="animate-pulse space-y-4 max-w-md">
          <div className="h-6 bg-gray-300 rounded"></div>
          <div className="h-4 bg-gray-200 rounded w-2/3"></div>
          <div className="h-40 bg-gray-200 rounded-xl"></div>
          <div className="h-10 bg-gray-300 rounded"></div>
        </div>
      </div>
    );
  }

  if (userData?.two_fa === true) {
    return (
      <div className="bg-white rounded-b-[8px] p-[20px]">
        <h3 className="text-agent-text font-semibold text-xl mb-3">
          {t("title.twoFaEnabled")}
        </h3>
        <div className="mb-8 max-w-md">
          <label className="user-label">
            {t("label.disable2FA")} <span className="text-agent-error">*</span>
          </label>
          <input
            type="password"
            placeholder={t("placeholder.enterPassword")}
            className="user-input user-input-right"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <button
          onClick={handleDisable2FA}
          className="group primary-button primary-error-btn"
        >
          <span className="primary-button-hover-effect primary-button-hover-effect-error"></span>
          <span className="primary-button-text">
            {t("buttonText.disable2FA")}
          </span>
        </button>
      </div>
    );
  }

  if (!userData?.google2fa_secret && !qrCode) {
    return (
      <div className="bg-white rounded-b-[8px] p-[20px]">
        <p className="text-agent-text font-semibold text-xl mb-3">
          {t("title.twoFaAuthentication")}
        </p>
        <p className="text-agent-paragraph font-medium text-base mb-8 max-w-4xl">
          {t("title.info2fa")}
        </p>
        <button className="group primary-button" onClick={handleGenerateQrCode}>
          <span className="primary-button-hover-effect"></span>
          <span className="primary-button-text">
            {t("buttonText.generateQrCode")}
          </span>
        </button>
      </div>
    );
  }
  return (
    <div className="bg-white rounded-b-[8px] p-[20px]">
      <p className="text-agent-text font-semibold text-xl mb-3">
        {t("title.twoFaAuthentication")}
      </p>
      <p className="text-agent-paragraph font-medium text-base mb-8 max-w-4xl">
        {t("title.scanText")}
      </p>
      {qrCode && (
        <div
          className="inline-block mb-8 border border-agent-input-border rounded-xl overflow-hidden"
          dangerouslySetInnerHTML={{ __html: qrCode }}
        />
      )}
      <div className="mb-8 max-w-md">
        <label className="user-label">
          {t("label.pin")} <span className="text-agent-error">*</span>
        </label>
        <input
          type="text"
          placeholder={t("placeholder.enter6DigitPin")}
          className="user-input user-input-right"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
        />
      </div>
      <button
        type="button"
        className="group primary-button"
        onClick={handleEnable2FA}
      >
        <span className="primary-button-hover-effect"></span>
        <span className="primary-button-text">{t("buttonText.enable2FA")}</span>
      </button>
    </div>
  );
};

export default TwoFaSecurity;
