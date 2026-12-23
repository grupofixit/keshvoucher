"use client";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";

const ApiAccessKey = () => {
  const networkService = new NetworkService();
  const [publicAPIKey, setPublicAPIKey] = useState("");
  const [secretAPIKey, setSecretAPIKey] = useState("");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [mode, setMode] = useState("live");
  const t = useT();

  // Fetch API keys from server
  const fetchApiKeys = async () => {
    setLoading(true);
    try {
      const res = await networkService.get(ApiPath.apiKeys);
      if (res.status === "completed") {
        const data = res.data.data;
        setPublicAPIKey(data.public_key || "");
        setSecretAPIKey(data.secret_key || "");
      }
    } finally {
      setLoading(false);
    }
  };

  // Generate new API keys
  const generateNewKey = async () => {
    setGenerating(true);
    try {
      const res = await networkService.post(ApiPath.generateApiKey);
      if (res.status === "completed") {
        const data = res.data.data;
        setPublicAPIKey(data.public_key);
        setSecretAPIKey(data.secret_key);
        toast.success("New API keys generated successfully!");
      } else {
        toast.error("Failed to generate new API keys.");
      }
    } finally {
      setGenerating(false);
    }
  };

  useEffect(() => {
    fetchApiKeys();
  }, []);

  const SkeletonCard = () => (
    <div className="flex flex-col gap-[30px]">
      <div className="w-full h-[48px] bg-gray-200 rounded-[8px] animate-pulse"></div>
      <div className="w-full h-[48px] bg-gray-200 rounded-[8px] animate-pulse"></div>
      <div className="w-full h-[48px] bg-gray-200 rounded-[8px] animate-pulse"></div>
    </div>
  );

  const liveModeUrl =
    process.env.NEXT_PUBLIC_API_BASE_URL + "/merchant/access-token";
  const sandboxModeUrl =
    process.env.NEXT_PUBLIC_API_BASE_URL + "/merchant/sandbox/access-token";
  const liveModeUrlMakePayment =
    process.env.NEXT_PUBLIC_API_BASE_URL + "/merchant/make-payment";
  const sandboxModeUrlMakePayment =
    process.env.NEXT_PUBLIC_API_BASE_URL + "/sandbox/make-payment";

  return (
    <div>
      <h2 className="text-[20px] font-bold text-merchant-text mb-[32px]">
        {t("sidebarNav.apiAccessKey")}
      </h2>
      <div className="bg-white rounded-[8px] px-[20px] py-[20px] sm:py-[80px] border border-[rgba(26,32,44,0.16)] overflow-x-auto">
        <div className="max-w-[514px] mx-auto w-full">
          {loading ? (
            <SkeletonCard />
          ) : (
            <>
              <div className="mb-7">
                <div className="mb-5">
                  <div className="inline-flex rounded-lg border border-gray-300 bg-gray-100 p-1">
                    <button
                      onClick={() => setMode("live")}
                      className={`px-4 py-2 rounded-md text-sm font-semibold transition-all ${
                        mode === "live"
                          ? "bg-merchant-primary text-white"
                          : "text-gray-600 hover:text-gray-900"
                      }`}
                    >
                      {t("buttonText.liveMode")}
                    </button>
                    <button
                      onClick={() => setMode("sandbox")}
                      className={`px-4 py-2 rounded-md text-sm font-semibold transition-all ${
                        mode === "sandbox"
                          ? "bg-merchant-primary text-white"
                          : "text-gray-600 hover:text-gray-900"
                      }`}
                    >
                      {t("buttonText.sandbox")}
                    </button>
                  </div>
                </div>

                {/* Content based on mode */}
                <div className="">
                  {mode === "sandbox" ? (
                    <div>
                      <div className="grid grid-cols-1 gap-[30px]">
                        <div className="col-span-12">
                          <div className="relative w-full">
                            <input
                              type="text"
                              id="publicKey"
                              className={`user-input peer w-full`}
                              placeholder=" "
                              value={sandboxModeUrl}
                              readOnly
                            />
                            <label
                              htmlFor="publicKey"
                              className="user-label absolute -translate-y-4 scale-75 top-2 z-10 origin-[0] px-[10px] peer-focus:px-2 peer-focus:text-fg-brand peer-placeholder-shown:scale-100 peer-placeholder-shown:-translate-y-1/2 peer-placeholder-shown:top-1/2 peer-focus:top-2 peer-focus:scale-[90%] peer-focus:-translate-y-4  start-[16px]"
                            >
                              {t("title.accessToken")} {t("label.sandboxUrl")}
                              <span className="text-merchant-error">*</span>
                            </label>
                          </div>
                        </div>
                        <div className="col-span-12">
                          <div className="relative w-full">
                            <input
                              type="text"
                              id="publicKey"
                              className={`user-input peer w-full`}
                              placeholder=" "
                              value={sandboxModeUrlMakePayment}
                              readOnly
                            />
                            <label
                              htmlFor="publicKey"
                              className="user-label absolute -translate-y-4 scale-75 top-2 z-10 origin-[0] px-[10px] peer-focus:px-2 peer-focus:text-fg-brand peer-placeholder-shown:scale-100 peer-placeholder-shown:-translate-y-1/2 peer-placeholder-shown:top-1/2 peer-focus:top-2 peer-focus:scale-[90%] peer-focus:-translate-y-4  start-[16px]"
                            >
                              {t("title.makePayment")} {t("label.sandboxUrl")}
                              <span className="text-merchant-error">*</span>
                            </label>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <div className="grid grid-cols-1 gap-[30px]">
                        <div className="col-span-12">
                          <div className="relative w-full">
                            <input
                              type="text"
                              id="publicKey"
                              className={`user-input peer w-full`}
                              placeholder=" "
                              value={liveModeUrl}
                              readOnly
                            />
                            <label
                              htmlFor="publicKey"
                              className="user-label absolute -translate-y-4 scale-75 top-2 z-10 origin-[0] px-[10px] peer-focus:px-2 peer-focus:text-fg-brand peer-placeholder-shown:scale-100 peer-placeholder-shown:-translate-y-1/2 peer-placeholder-shown:top-1/2 peer-focus:top-2 peer-focus:scale-[90%] peer-focus:-translate-y-4  start-[16px]"
                            >
                              {t("title.accessToken")} {t("label.liveUrl")}
                              <span className="text-merchant-error">*</span>
                            </label>
                          </div>
                        </div>
                        <div className="col-span-12">
                          <div className="relative w-full">
                            <input
                              type="text"
                              id="publicKey"
                              className={`user-input peer w-full`}
                              placeholder=" "
                              value={liveModeUrlMakePayment}
                              readOnly
                            />
                            <label
                              htmlFor="publicKey"
                              className="user-label absolute -translate-y-4 scale-75 top-2 z-10 origin-[0] px-[10px] peer-focus:px-2 peer-focus:text-fg-brand peer-placeholder-shown:scale-100 peer-placeholder-shown:-translate-y-1/2 peer-placeholder-shown:top-1/2 peer-focus:top-2 peer-focus:scale-[90%] peer-focus:-translate-y-4  start-[16px]"
                            >
                              {t("title.makePayment")} {t("label.liveUrl")}
                              <span className="text-merchant-error">*</span>
                            </label>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-1 gap-[30px]">
                <div className="col-span-12">
                  <div className="relative w-full">
                    <input
                      type="text"
                      id="publicKey"
                      className={`user-input peer w-full`}
                      placeholder=" "
                      value={publicAPIKey}
                      readOnly
                    />
                    <label
                      htmlFor="publicKey"
                      className="user-label absolute -translate-y-4 scale-75 top-2 z-10 origin-[0] px-[10px] peer-focus:px-2 peer-focus:text-fg-brand peer-placeholder-shown:scale-100 peer-placeholder-shown:-translate-y-1/2 peer-placeholder-shown:top-1/2 peer-focus:top-2 peer-focus:scale-[90%] peer-focus:-translate-y-4  start-[16px]"
                    >
                      {t("label.publicKey")}{" "}
                      <span className="text-merchant-error">*</span>
                    </label>
                  </div>
                </div>
                <div className="col-span-12">
                  <div className="relative w-full">
                    <input
                      type="text"
                      id="secretKey"
                      className={`user-input peer w-full`}
                      placeholder=" "
                      value={secretAPIKey}
                      readOnly
                    />
                    <label
                      htmlFor="secretKey"
                      className="user-label absolute -translate-y-4 scale-75 top-2 z-10 origin-[0] px-[10px] peer-focus:px-2 peer-focus:text-fg-brand peer-placeholder-shown:scale-100 peer-placeholder-shown:-translate-y-1/2 peer-placeholder-shown:top-1/2 peer-focus:top-2 peer-focus:scale-[90%] peer-focus:-translate-y-4  start-[16px]"
                    >
                      {t("label.secretKey")}{" "}
                      <span className="text-merchant-error">*</span>
                    </label>
                  </div>
                </div>
                <div className="col-span-12 w-full">
                  <button
                    className="group primary-button w-full"
                    onClick={generateNewKey}
                    disabled={generating}
                  >
                    <span className="primary-button-hover-effect"></span>
                    <span className="primary-button-text">
                      {generating
                        ? t("buttonText.generating")
                        : t("buttonText.regenerate")}
                    </span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default ApiAccessKey;
