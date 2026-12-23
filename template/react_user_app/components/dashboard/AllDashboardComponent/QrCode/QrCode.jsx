"use client";

import { useT } from "@/context/TranslationContext";
import { useUser } from "@/context/UserContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { Icon } from "@iconify/react";
import { useEffect, useState } from "react";

const QrCode = () => {
  const network = new NetworkService();
  const [qrCode, setQrCode] = useState("");
  const [copied, setCopied] = useState(false);
  const { user } = useUser();
  const t = useT();

  // fetch qr code
  const fetchQrCode = async () => {
    try {
      const res = await network.get(ApiPath.qrCode);
      if (res.status === "completed") {
        setQrCode(res.data.data);
      }
    } finally {
    }
  };

  // download the qr code
  const downloadSVG = () => {
    const blob = new Blob([qrCode], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "qrcode.svg";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // handle copy
  const handleCopy = async () => {
    if (user?.account_number) {
      await navigator.clipboard.writeText(user?.account_number);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  useEffect(() => {
    fetchQrCode();
  }, []);

  const SkeletonCard = () => (
    <div className="flex flex-col items-center gap-4">
      <div className="w-[256px] flex flex-col items-center gap-[23px]">
        <div className="w-[256px] h-[256px] bg-gray-200 rounded-lg animate-pulse"></div>
        <div className="w-[200px] h-[40px] bg-gray-200 rounded-lg animate-pulse"></div>
        <div className="w-[256px] h-[48px] bg-gray-200 rounded-lg animate-pulse"></div>
      </div>
    </div>
  );

  return (
    <div className="pt-[40px] sm:pt-[100px]">
      {qrCode ? (
        <div className="flex flex-col items-center gap-4">
          <div className="w-[256px] flex flex-col items-center gap-[23px]">
            <div className="border border-user-input-border p-[16px] w-[256px] h-[256px] bg-white rounded-lg">
              <div
                className="w-full h-full svg-container"
                dangerouslySetInnerHTML={{ __html: qrCode }}
              />
            </div>
            <div className="bg-[rgba(116,69,255,0.10)] h-[40px] rounded-[10px] flex gap-[16px] items-center px-[10px]">
              <p className="text-[14px] font-semibold text-user-text">
                {t("user.AID")}: {user?.account_number}
              </p>
              <button
                className="copy-btn relative cursor-pointer"
                onClick={handleCopy}
              >
                <Icon icon="lucide:copy" width="16" height="16" />
                {copied && (
                  <span className="absolute -top-8 left-1/2 -translate-x-1/2 bg-black text-white text-xs px-2 py-1 rounded shadow">
                    {t("user.copy")}!
                  </span>
                )}
              </button>
            </div>

            <button
              onClick={downloadSVG}
              className="group primary-button w-full"
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">
                {t("buttonText.download")}
              </span>
            </button>
          </div>
        </div>
      ) : (
        <>
          <SkeletonCard />
        </>
      )}
    </div>
  );
};

export default QrCode;
