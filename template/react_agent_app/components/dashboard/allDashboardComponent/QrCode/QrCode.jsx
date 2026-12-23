"use client";
import line from "@/assets/dashboard/user/user-line.png";
import { useT } from "@/context/TranslationContext";
import { useUser } from "@/context/UserContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { Icon } from "@iconify/react";
import Image from "next/image";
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
    if (user?.user?.account_number) {
      await navigator.clipboard.writeText(user?.user?.account_number);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  useEffect(() => {
    fetchQrCode();
  }, []);

  const SkeletonCard = () => (
    <div className="flex flex-col items-center">
      <div className="w-[150px] h-[24px] bg-gray-200 rounded-lg animate-pulse mb-2"></div>
      <div className="w-full h-[2px] bg-gray-200 rounded mb-[30px] mt-[14px] animate-pulse"></div>
      <div className="w-[200px] h-[200px] bg-gray-200 rounded-lg mb-[30px] animate-pulse"></div>
      <div className="h-[52px] rounded-[40px] border border-gray-200 flex justify-center gap-[16px] items-center px-[16px] w-full mb-[40px] relative">
        <div className="w-[120px] h-[20px] bg-gray-200 rounded animate-pulse"></div>
        <div className="w-[16px] h-[16px] bg-gray-200 rounded animate-pulse"></div>
      </div>
      <div className="w-full h-[48px] bg-gray-200 rounded-full animate-pulse"></div>
    </div>
  );

  return (
    <div>
      <div className="flex justify-between items-center mb-[35px]">
        <h4 className="text-[24px] font-semibold text-agent-text">
          {t("title.myQrCode")}
        </h4>
      </div>
      <div className="bg-white rounded-[8px] p-[30px]">
        <div className="max-w-[514px] mx-auto py-[20px]">
          {qrCode ? (
            <div className="flex flex-col items-center">
              <h4 className="text-[20px] font-bold text-agent-text">
                {t("title.scanQrCode")}
              </h4>
              <div className="line w-full mb-[30px] mt-[14px]">
                <Image
                  src={line}
                  alt="line"
                  width={100}
                  height={100}
                  className="w-full h-[2px]"
                />
              </div>
              <div className="w-[200px] h-[200px] bg-white rounded-lg mb-[30px]">
                <div
                  className="w-full h-full svg-container"
                  dangerouslySetInnerHTML={{ __html: qrCode }}
                />
              </div>
              <div className="h-[52px] rounded-[40px] border border-[rgba(12,3,16,0.16)] flex justify-center gap-[16px] items-center px-[16px] w-full mb-[40px] relative">
                <p className="text-[16px] font-semibold text-agent-text">
                  {t("user.AID")}: {user?.user?.account_number}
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
          ) : (
            <>
              <SkeletonCard />
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default QrCode;
