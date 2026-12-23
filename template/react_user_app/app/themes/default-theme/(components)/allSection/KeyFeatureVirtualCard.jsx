import cardBg from "@/assets/landingPage/virtual-card/feature-card-bg.png";
import featureIcon from "@/assets/landingPage/virtual-card/feature-icon.png";
import titleBg from "@/assets/landingPage/virtual-card/key-feature-title-bg.png";
import Image from "next/image";

const KeyFeatureVirtualCard = ({ title, data }) => {
  const features = [
    {
      id: 1,
      icon: featureIcon,
      title: "Instant card generation",
      description: "Get paid on every successful transaction.",
    },
    {
      id: 2,
      icon: featureIcon,
      title: "Secure Transactions",
      description: "Protected payments with advanced security.",
    },
    {
      id: 3,
      icon: featureIcon,
      title: "Real-time Control",
      description: "Manage your spending with instant updates.",
    },
    {
      id: 4,
      icon: featureIcon,
      title: "Global Payments",
      description: "Pay anywhere in the world seamlessly.",
    },
  ];

  return (
    <div className="section_space_py bg-[rgba(116,69,255,0.10)]">
      <div className="custom-container mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7.5 items-center">
          <div className="lg:col-span-4">
            <div className="lg:rtl:pl-10 lg:ltr:pr-10">
              <div
                className="bg-cover bg-no-repeat w-full h-full px-[20px] xl:px-[34px] py-10 lg:py-[84px] rounded-[12px] lg:-rotate-5"
                style={{ backgroundImage: `url(${titleBg.src})` }}
              >
                <h2 className="title-design text-center">{title}</h2>
              </div>
            </div>
          </div>
          <div className="lg:col-span-8">
            <div className="key-feature-cards grid grid-cols-1 md:grid-cols-2 gap-7.5">
              {data?.map((feature, index) => (
                <div
                  key={index}
                  className="key-feature-card border border-[rgba(45,45,45,0.10)] p-[20px] sm:p-[30px] rounded-[12px] relative overflow-hidden"
                  style={{ paddingBottom: "130px" }}
                >
                  <div className="icon w-[40px] sm:w-[50px] h-[40px] sm:h-[50px] bg-white rounded-[7px] flex items-center justify-center">
                    <Image
                      src={feature?.icon}
                      alt="icon"
                      width={100}
                      height={100}
                      className="w-[28px] sm:w-[36px] h-[28px] sm:h-[36px]"
                    />
                  </div>
                  <div
                    className="bg-white absolute bottom-0 rtl:left-0 ltr:right-0 w-[calc(100%-20px)] sm:w-[calc(100%-30px)] rtl:rounded-tr-[20px] ltr:rounded-tl-[20px] p-[20px] z-[2]"
                    style={{ minHeight: "100px" }}
                  >
                    <h3 className="text-[18px] font-bold text-user-text mb-2.5">
                      {feature?.title}
                    </h3>
                    <p className="text-[14px] font-medium text-user-paragraph two-line-ellipsis">
                      {feature?.description}
                    </p>
                  </div>
                  <div className="absolute top-0 rtl:left-0 ltr:right-0 z-[1]">
                    <Image
                      src={cardBg}
                      alt="icon"
                      width={100}
                      height={100}
                      className="w-[192px] h-[110px]"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default KeyFeatureVirtualCard;
