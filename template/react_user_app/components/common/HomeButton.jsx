"use client";
import { useT } from "@/context/TranslationContext";
import Link from "next/link";

const HomeButton = (isFullWidth = false) => {
  const t = useT();
  return (
    <Link
      href="/dashboard"
      className={`h-[48px] sm:h-[52px] px-[18px] relative rounded-[18px] bg-[#f0edfa] border border-user-input-border text-user-text text-[14px] font-bold inline-flex justify-center items-center ${
        isFullWidth ? "w-full" : "w-auto"
      }`}
    >
      {t("buttonText.dashboard")}
    </Link>
  );
};

export default HomeButton;
