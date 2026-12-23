import topUpBannerBg from "@/assets/landingPage/top-up/top-up-banner-bg.png";
import topUpElement from "@/assets/landingPage/top-up/top-up-element.png";
import topUpImage from "@/assets/landingPage/top-up/top-up-img.png";
import Image from "next/image";
import Link from "next/link";

const TopUpBanner = () => {
  return (
    <div
      className="relative pt-[100px] sm:pt-[123px] pb-[30px] bg-cover bg-no-repeat w-full h-full"
      style={{ backgroundImage: `url(${topUpBannerBg.src})` }}
    >
      <div className="custom-container mx-auto">
        <div className="relative z-10">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-7.5">
            <div className="md:col-span-7">
              <div className="mt-[30px] lg:mt-[77px]">
                <h2 className="title-design-lg mb-4 w-full md:w-[90%]">
                  Recharge Your Mobile in Seconds
                </h2>
                <p className="text-[16px] md:text-[18px] font-medium text-user-paragraph mb-5 lg:mb-10 w-[90%] xl:w-[70%]">
                  Top up any prepaid or postpaid number instantly with secure
                  payments and real-time confirmation.
                </p>
                <div>
                  <Link
                    href="/dashboard/virtual-card"
                    className="group primary-button !px-[30px]"
                  >
                    <span className="primary-button-hover-effect"></span>
                    <span className="primary-button-text">Top Up Now</span>
                  </Link>
                </div>
              </div>
            </div>
            <div className="md:col-span-5">
              <div className="h-full md:h-[360px] lg:h-[400px] 2xl:h-[500px] 3xl:h-[580px] w-full">
                <Image
                  src={topUpImage}
                  alt="top-up-img"
                  width={800}
                  height={800}
                  className="w-full h-full object-cover rounded-[30px]"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="elements">
        <div className="element absolute top-[10px] rtl:right-0 ltr:left-0 sm:block hidden">
          <Image
            src={topUpElement}
            alt="element"
            width={200}
            height={200}
            className="w-[270px] h-auto rtl:scale-[-1]"
          />
        </div>
      </div>
    </div>
  );
};

export default TopUpBanner;
