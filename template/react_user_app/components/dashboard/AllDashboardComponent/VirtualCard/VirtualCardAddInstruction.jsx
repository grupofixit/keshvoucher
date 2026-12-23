"use client";
import cardChip from "@/assets/dashboard/virtual-card/chip-image.svg";
import fastIcon from "@/assets/dashboard/virtual-card/fast-and-secure-icon.svg";
import shoppingIcon from "@/assets/dashboard/virtual-card/online-shopping-icon.svg";
import securityIcon from "@/assets/dashboard/virtual-card/security-icon.svg";
import visaLogo from "@/assets/dashboard/virtual-card/visa-logo.svg";
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import { getSettingValue } from "@/utils/utils";
import { Icon } from "@iconify/react";
import Image from "next/image";
import Link from "next/link";

const VirtualCardAddInstruction = () => {
  const t = useT();
  const { settings } = useSettings();
  const cardBgImage = getSettingValue(settings, "card_bg_image");

  return (
    <div>
      <Link
        href="/dashboard/virtual-card"
        className="text-user-text text-[14px] font-bold flex items-center gap-2 hover:underline hover:text-user-primary transition-all duration-300 ease-in-out mb-3"
      >
        <Icon icon="lucide:arrow-left" width="20" height="20" />
        {t("allVirtualCard.back")}
      </Link>
      <div className="max-w-[514px] mx-auto">
        <h4 className="text-user-text text-[20px] font-bold mb-[30px]">
          {t("allVirtualCard.virtualCardAddInstruction")}
        </h4>
        <div>
          <div
            className="rounded-2xl min-h-[215px] md:min-h-[260px] bg-no-repeat w-full h-full bg-cover"
            style={{
              backgroundImage: `url(${cardBgImage})`,
            }}
          >
            <div className="relative z-[2] p-[16px]">
              <div className="flex justify-between items-center mb-[30px]">
                <div className="w-[48px] h-auto">
                  <Image
                    src={cardChip}
                    alt="card-chip"
                    width={100}
                    height={100}
                    className="w-full h-auto"
                  />
                </div>
                <div className="w-[58px] h-auto">
                  <Image
                    src={visaLogo}
                    alt="visa-logo"
                    width={200}
                    height={200}
                    className="w-full h-auto"
                  />
                </div>
              </div>
            </div>
          </div>
          <div className="mt-[30px] bg-[rgba(241,241,241,0.5)] rounded-2xl">
            <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center p-[16px] border-b border-[rgba(104,104,104,0.2)]">
              <div className="w-[40px] h-[40px]">
                <Image
                  src={securityIcon}
                  alt="icon"
                  width={1000}
                  height={1000}
                  className="w-full h-full"
                />
              </div>
              <div>
                <h4 className="text-user-text text-[18px] font-bold mb-1">
                  {t("allVirtualCard.instruction1")}
                </h4>
                <p className="text-user-paragraph text-[14px] font-medium">
                  {t("allVirtualCard.instruction1Details")}
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center p-[16px] border-b border-[rgba(104,104,104,0.2)]">
              <div className="w-[40px] h-[40px]">
                <Image
                  src={shoppingIcon}
                  alt="icon"
                  width={1000}
                  height={1000}
                  className="w-full h-full"
                />
              </div>
              <div>
                <h4 className="text-user-text text-[18px] font-bold mb-1">
                  {t("allVirtualCard.instruction2")}
                </h4>
                <p className="text-user-paragraph text-[14px] font-medium">
                  {t("allVirtualCard.instruction2Details")}
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center p-[16px]">
              <div className="w-[40px] h-[40px]">
                <Image
                  src={fastIcon}
                  alt="icon"
                  width={1000}
                  height={1000}
                  className="w-full h-full"
                />
              </div>
              <div>
                <h4 className="text-user-text text-[18px] font-bold mb-1">
                  {t("allVirtualCard.instruction3")}
                </h4>
                <p className="text-user-paragraph text-[14px] font-medium">
                  {t("allVirtualCard.instruction3Details")}
                </p>
              </div>
            </div>
          </div>
          <div className="mt-[30px]">
            <Link
              href="/dashboard/virtual-card/virtual-card-add"
              className="group primary-button w-full"
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">
                {t("allVirtualCard.continue")}
              </span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default VirtualCardAddInstruction;
