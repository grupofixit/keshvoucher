import p2pTradingBannerBg from "@/assets/landingPage/p2p-trading/hero-bg.png";
import Image from "next/image";
import Link from "next/link";
const P2PTradingBanner = ({ data }) => {
  return (
    <div
      className="p2p-trading-page bg-cover bg-no-repeat w-full h-full pt-[130px] md:pt-[150px] lg:pt-[170px] 3xl:pt-[210px] pb-[40px] sm:pb-[60px] md:pb-[80px]"
      style={{ backgroundImage: `url(${p2pTradingBannerBg.src})` }}
    >
      <div className="custom-container mx-auto">
        <div className="max-w-[777px] mx-auto flex flex-col items-center">
          <h2 className="title-design-lg text-center mb-4">
            {data?.hero_title}
          </h2>
          <p className="text-[16px] md:text-[18px] font-medium text-[rgba(45,45,45,0.80)] mb-5 lg:mb-10 text-center px-0 md:px-[100px]">
            {data?.hero_description}
          </p>
          <div>
            <Link
              href={data?.hero_button_url}
              className="group primary-button !px-[30px]"
              target={data?.hero_button_target === "_self" ? "_self" : "_blank"}
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">
                {data?.hero_button_label}
              </span>
            </Link>
          </div>
        </div>
        <div className="px-0 md:px-[50px] lg:px-[112px] mt-[40px] md:mt-[60px]">
          <div className="w-full h-[200px] sm:h-[260px] md:h-[300px] lg:h-[400px] xl:h-[483px]">
            <Image
              src={data?.hero_image}
              alt="p2p trading"
              width={1000}
              height={1000}
              className="w-full h-full object-cover rounded-[20px] md:rounded-[30px]"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default P2PTradingBanner;
