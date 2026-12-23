"use client";
import featureIcon from "@/assets/landingPage/top-up/featureIcon.svg";
import Image from "next/image";

const TopUpKeyFeature = () => {
  const features = [
    {
      id: 1,
      icon: featureIcon,
      title: "Instant Recharge",
      description:
        "Enjoy instant mobile recharges with secure transactions and real-time confirmation.",
    },
    {
      id: 2,
      icon: featureIcon,
      title: "Secure Transactions",
      description:
        "Enjoy instant mobile recharges with secure transactions and real-time confirmation.",
    },
    {
      id: 3,
      icon: featureIcon,
      title: "Real-time Confirmation",
      description:
        "Enjoy instant mobile recharges with secure transactions and real-time confirmation.",
    },
    {
      id: 4,
      icon: featureIcon,
      title: "Multiple Operators",
      description:
        "Enjoy instant mobile recharges with secure transactions and real-time confirmation.",
    },
    {
      id: 5,
      icon: featureIcon,
      title: "User-friendly Interface",
      description:
        "Enjoy instant mobile recharges with secure transactions and real-time confirmation.",
    },
    {
      id: 6,
      icon: featureIcon,
      title: "24/7 Support",
      description:
        "Enjoy instant mobile recharges with secure transactions and real-time confirmation.",
    },
    {
      id: 7,
      icon: featureIcon,
      title: "Instant Recharge",
      description:
        "Enjoy instant mobile recharges with secure transactions and real-time confirmation.",
    },
    {
      id: 8,
      icon: featureIcon,
      title: "Instant Recharge",
      description:
        "Enjoy instant mobile recharges with secure transactions and real-time confirmation.",
    },
  ];
  return (
    <div className="section_space_py top-up-key-feature-bg">
      <div className="custom-container">
        <div>
          <h2 className="title-design text-center title_mb">Key Features</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-7.5 gap-y-10 md:gap-y-16">
          {features.map((feature) => (
            <div key={feature.id}>
              <div className="w-[60px] h-[60px] mb-5 md:mb-8">
                <Image
                  src={feature.icon}
                  alt="agent"
                  width={100}
                  height={100}
                  unoptimized
                  className="w-full h-full object-cover"
                />
              </div>
              <h3 className="heading-design mb-3 md:mb-5">{feature.title}</h3>
              <p className="paragraph-design">{feature.description}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default TopUpKeyFeature;
