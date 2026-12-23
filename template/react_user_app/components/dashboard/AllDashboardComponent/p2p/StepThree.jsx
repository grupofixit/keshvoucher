"use client";
import { useT } from "@/context/TranslationContext";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";

const StepThree = ({
  setStep,
  tradeType,
  description,
  setDescription,
  autoResponse,
  setAutoResponse,
  handleCreateAdd,
  loading,
  setLoading,
}) => {
  const router = useRouter();
  const t = useT();

  // validate step three
  const validateStepThree = () => {
    if (!description || description.trim() === "") {
      toast.error("Please enter terms");
      return false;
    }
    return true;
  };

  return (
    <div>
      <div className="mt-6">
        <div className="buy-content max-w-[621px] border border-user-border rounded-[22px] p-5 sm:p-7.5">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-7.5">
            <div className="col-span-1 sm:col-span-12">
              <label className="user-label">
                {t("p2p.terms")} <span className="text-user-error">*</span>
              </label>
              <textarea
                className="user-textarea"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              ></textarea>
            </div>
            <div className="col-span-1 sm:col-span-12">
              <label className="user-label">{t("p2p.automaticReply")}</label>
              <textarea
                className="user-textarea"
                rows={4}
                value={autoResponse}
                onChange={(e) => setAutoResponse(e.target.value)}
              ></textarea>
            </div>
          </div>
          <div className="flex justify-between gap-3.5 mt-10">
            <button
              onClick={() => setStep(2)}
              className="primary-button primary-border group w-full"
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">{t("p2p.back")}</span>
            </button>
            <button
              onClick={() => {
                if (validateStepThree()) {
                  handleCreateAdd();
                }
              }}
              href="/dashboard/p2p/add-success"
              className="primary-button group w-full"
              disabled={loading}
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">
                {loading ? t("p2p.loading") : t("p2p.submit")}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StepThree;
