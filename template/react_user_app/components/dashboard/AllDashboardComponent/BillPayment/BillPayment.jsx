"use client";
import airtimeIcon from "@/assets/dashboard/payments/air-time-icon.png";
import airtimeBlur from "@/assets/dashboard/payments/airtime-blur.svg";
import cablesBlur from "@/assets/dashboard/payments/cable-blur.svg";
import cableIcon from "@/assets/dashboard/payments/cables-icon.png";
import dataBundleIcon from "@/assets/dashboard/payments/data-bundle-icon.png";
import educationBlur from "@/assets/dashboard/payments/education-blur.svg";
import electricityBlur from "@/assets/dashboard/payments/electricity-blur.svg";
import electricityIcon from "@/assets/dashboard/payments/electricity-icon.png";
import internetBlur from "@/assets/dashboard/payments/internet-blur.svg";
import internetIcon from "@/assets/dashboard/payments/internet-icon.png";
import tollIcon from "@/assets/dashboard/payments/toll-icon.png";
import waterBlur from "@/assets/dashboard/payments/water-bill-blur.svg";
import { useT } from "@/context/TranslationContext";
import Image from "next/image";
import Link from "next/link";

const BillPayment = () => {
  const t = useT();

  const services = [
    {
      title: t("services.airtime"),
      href: "/dashboard/bill-payments/airtime",
      icon: airtimeIcon,
      blur: airtimeBlur,
    },
    {
      title: t("services.electricity"),
      href: "/dashboard/bill-payments/electricity",
      icon: electricityIcon,
      blur: electricityBlur,
    },
    {
      title: t("services.internet"),
      href: "/dashboard/bill-payments/internet",
      icon: internetIcon,
      blur: internetBlur,
    },
    {
      title: t("services.dataBundle"),
      href: "/dashboard/bill-payments/data-bundle",
      icon: dataBundleIcon,
      blur: waterBlur,
    },
    {
      title: t("services.cables"),
      href: "/dashboard/bill-payments/cables",
      icon: cableIcon,
      blur: cablesBlur,
    },
    {
      title: t("services.toll"),
      href: "/dashboard/bill-payments/toll",
      icon: tollIcon,
      blur: educationBlur,
    },
  ];

  return (
    <div className="max-w-[514px] mx-auto">
      <div className="border border-user-input-border rounded-[16px] p-[20px] sm:p-[30px]">
        <h2 className="text-[20px] font-bold text-user-text mb-[40px] text-center">
          {t("title.billPaymentList")}
        </h2>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-6">
          {services.map((item, index) => (
            <Link
              key={index}
              href={item.href}
              className="flex flex-col items-center justify-center p-[10px] border border-[rgba(45,45,45,0.10)] rounded-[12px] min-h-[136px] shadow-outer group hover:-translate-y-1 transform duration-75 relative overflow-hidden"
            >
              <div className="absolute bottom-[-13px] left-1/2 -translate-x-1/2 hidden group-hover:block">
                <Image
                  src={item.blur}
                  alt={`${item.title} blur`}
                  width={55}
                  height={55}
                  className="w-[55px] h-[55px]"
                />
              </div>
              <div className="w-[30px] h-[30px] mx-auto">
                <Image
                  src={item.icon}
                  alt={`${item.title} icon`}
                  width={40}
                  height={40}
                  className="w-full h-full object-contain"
                />
              </div>
              <h5 className="text-[14px] font-bold text-user-text mt-2.5 text-center">
                {item.title}
              </h5>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
};

export default BillPayment;
