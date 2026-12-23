import virtualCardCircleDotBg from "@/assets/landingPage/virtual-card/circle-dot-img.png";
import virtualCardCircleBg from "@/assets/landingPage/virtual-card/circle-img.png";
import virtualCardBannerBg from "@/assets/landingPage/virtual-card/virtual-card-banner-bg.png";
import { parseColorTextToJSX } from "@/utils/utils";
import Image from "next/image";
import Link from "next/link";
import TextReveal from "../animation/TextReveal";

const VirtualCardBanner = ({ data }) => {
  return (
    <div
      className="virtual-card-page bg-cover bg-no-repeat w-full h-full pt-[130px] lg:pt-[155px] 2xl:pt-[200px] pb-[50px] sm:pb-[80px] 2xl:pb-[115px]"
      style={{ backgroundImage: `url(${virtualCardBannerBg.src})` }}
    >
      <div className="custom-container mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-10 md:gap-14 lg:gap-7.5">
          <div>
            <TextReveal direction="left" delay={0.1} duration={1}>
              <h2 className="title-design-lg mb-4">
                {parseColorTextToJSX(data?.hero_title)}
              </h2>
            </TextReveal>
            <TextReveal direction="left" delay={0.2} duration={1.3}>
              <p className="text-[16px] md:text-[18px] font-medium text-user-paragraph mb-5 lg:mb-10 w-[90%] xl:w-[60%]">
                {data?.hero_description}
              </p>
            </TextReveal>
            <TextReveal direction="left" delay={0.3} duration={1.5}>
              <div>
                <Link
                  href={data?.hero_button_url}
                  className="group primary-button !px-[30px]"
                  target={
                    data?.hero_button_target === "_self" ? "_self" : "_blank"
                  }
                >
                  <span className="primary-button-hover-effect"></span>
                  <span className="primary-button-text">
                    {data?.hero_button_label}
                  </span>
                </Link>
              </div>
            </TextReveal>
          </div>
          <div className="ps-0 sm:ps-[100px] 3xl:ps-[155px] flex justify-end relative">
            <div className="relative z-[3]">
              <TextReveal direction="right" delay={0.1} duration={1}>
                <div className="w-full h-[240px] sm:h-[350px] relative z-[3]">
                  <Image
                    src={data?.hero_image}
                    alt="virtual card"
                    width={1000}
                    height={1000}
                    className="w-full h-full object-contain"
                  />
                </div>
              </TextReveal>
            </div>
            <div className="w-[250px] 2xl:w-[350px] h-[250px] 2xl:h-[350px] absolute top-1/2 -translate-y-1/2 rtl:left-0 rtl:2xl:left-[-50px] ltr:right-0 ltr:2xl:right-[-50px] z-[2] mt-[-40px] sm:block hidden">
              <Image
                src={virtualCardCircleBg}
                alt="element"
                width={500}
                height={500}
                className="w-full h-full object-contain"
              />
            </div>
            <div className="w-[166px] h-[166px] absolute top-1/2 -translate-y-1/2 rtl:right-[70px] ltr:left-[70px] z-[2] mt-[60px] sm:block hidden">
              <Image
                src={virtualCardCircleDotBg}
                alt="element"
                width={500}
                height={500}
                className="w-full h-full object-contain"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default VirtualCardBanner;
