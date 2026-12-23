import merchantMobileAppBg from "@/assets/landingPage/merchant/merchant-app-bg.png";
import Image from "next/image";
import Link from "next/link";

const MerchantMobileApp = ({ data }) => {
  return (
    <div
      className="pb-0 lg:pb-[54px] pt-[54px] mt-0 lg:mt-[165px] bg-cover bg-no-repeat w-full h-full"
      style={{ backgroundImage: `url(${merchantMobileAppBg.src})` }}
    >
      <div className="custom-container mx-auto relative">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-7.5">
          <div className="order-2 lg:order-1">
            <div className="lg:absolute lg:top-[-165px] lg:rtl:right-0 lg:ltr:left-0 flex justify-center">
              <Image
                src={data?.app_image}
                alt="merchant-mobile-app"
                width={1000}
                height={1000}
                className="w-full md:w-[491px] h-full sm:h-[520px] md:h-[506px] object-cover rtl:scale-x-[1]"
              />
            </div>
          </div>
          <div className="order-1 lg:order-2">
            <div>
              <h2 className="title-design !text-white mb-2 lg:mb-4 w-full sm:w-[50%]">
                {data?.app_title}
              </h2>
              <p className="text-[16px] font-normal text-[rgba(255,255,255,0.80)] w-full sm:w-[80%]">
                {data?.app_subtitle}
              </p>
              <div className="flex sm:flex-row flex-col gap-4 mt-5 lg:mt-10">
                <Link href={data?.app_store_link} target="_blank">
                  <Image
                    src={data?.app_store_image}
                    alt="agent-mobile-app"
                    width={1000}
                    height={1000}
                    className="w-[100px] sm:w-full h-[29px] sm:h-[40px] object-cover"
                  />
                </Link>
                <Link href={data?.play_store_link} target="_blank">
                  <Image
                    src={data?.play_store_image}
                    alt="agent-mobile-app"
                    width={1000}
                    height={1000}
                    className="w-[100px] sm:w-full h-[29px] sm:h-[40px] object-cover"
                  />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MerchantMobileApp;
