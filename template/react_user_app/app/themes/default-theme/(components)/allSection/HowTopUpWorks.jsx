"use client";
import howItWorksIcon from "@/assets/landingPage/top-up/how-it-works-icon.svg";
import Image from "next/image";

const HowTopUpWorks = () => {
  const steps = [
    {
      id: 1,
      title: "Enter Mobile Number",
      description: "Choose the number you want to recharge.",
    },
    {
      id: 2,
      title: "Select Operator",
      description: "Choose the operator you want to recharge.",
    },
    {
      id: 3,
      title: "Select Amount",
      description: "Choose the amount you want to recharge.",
    },
    {
      id: 4,
      title: "Confirm Transaction",
      description: "Confirm the transaction and wait for confirmation.",
    },
    {
      id: 5,
      title: "Enter Mobile Number",
      description: "Choose the number you want to recharge.",
    },
    {
      id: 6,
      title: "Select Operator",
      description: "Choose the operator you want to recharge.",
    },
    {
      id: 7,
      title: "Select Amount",
      description: "Choose the amount you want to recharge.",
    },
    {
      id: 8,
      title: "Confirm Transaction",
      description: "Confirm the transaction and wait for confirmation.",
    },
  ];

  return (
    <div className="section_space_py bg-[#F5F7F9]">
      <div className="custom-container mx-auto">
        <div className="title_mb">
          <h2 className="title-design text-center">How It Works</h2>
        </div>
        <div className="mb-0 lg:mb-[36px]">
          <div className="how-top-up-works-cards grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-7.5 lg:gap-y-28 gap-x-7.5">
            {steps.map((step) => (
              <div
                key={step.id}
                className="how-top-up-works-card flex flex-col items-center p-[20px] border border-dashed rounded-[12px] relative"
              >
                <div className="mb-4">
                  <Image
                    src={howItWorksIcon}
                    alt="virtual card"
                    width={100}
                    height={100}
                    className="w-[40px] h-[40px] object-cover"
                  />
                </div>
                <h3 className="heading-design text-center mb-3">
                  {step.title}
                </h3>
                <p className="text-[14px] md:text-[15px] font-medium text-user-paragraph text-center">
                  {step.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default HowTopUpWorks;
