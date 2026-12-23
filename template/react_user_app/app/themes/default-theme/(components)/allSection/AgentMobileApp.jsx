import agentMobileAppBg from "@/assets/landingPage/agent/agent-mobile-app-bg.png";
import Image from "next/image";
import Link from "next/link";

const AgentMobileApp = ({ data }) => {
  return (
    <div className="py-[30px] sm:py-[50px] md:py-[80px] lg:py-[100px] xl:py-[140px]">
      <div className="custom-container mx-auto">
        <div
          className="bg-cover bg-no-repeat w-full h-full rounded-[30px] p-[30px] sm:p-[40px] lg:p-[60px] xl:p-[92px] relative"
          style={{ backgroundImage: `url(${agentMobileAppBg.src})` }}
        >
          <div className="w-full md:w-[50%]">
            <h2 className="title-design !text-white mb-4">{data?.app_title}</h2>
            <p className="text-[16px] font-normal text-[rgba(255,255,255,0.80)]">
              {data?.app_subtitle}
            </p>
            <div className="flex sm:flex-row flex-col gap-4 mt-5 md:mt-10 lg:mt-14">
              <Link href={data?.app_store_link} target="_blank">
                <Image
                  src={data?.app_store_image}
                  alt="agent-mobile-app"
                  width={1000}
                  height={1000}
                  className="w-full h-[66px] sm:h-[40px] object-cover"
                />
              </Link>
              <Link href={data?.play_store_link} target="_blank">
                <Image
                  src={data?.play_store_image}
                  alt="agent-mobile-app"
                  width={1000}
                  height={1000}
                  className="w-full h-[66px] sm:h-[40px] object-cover"
                />
              </Link>
            </div>
          </div>
          <div className="md:absolute md:top-1/2 md:-translate-y-1/2 md:rtl:left-0 md:ltr:right-0 mt-7.5 md:mt-0 flex justify-center">
            <div>
              <Image
                src={data?.app_image}
                alt="agent-mobile-app"
                width={1000}
                height={1000}
                className="w-[300px] xl:w-[382px] h-[345px] sm:h-[460px] xl:h-[585px] object-cover"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AgentMobileApp;
