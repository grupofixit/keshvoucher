import aboutBanner from "@/assets/landingPage/service/wallets-hero-bg.png";
import { parseColorTextToJSX } from "@/utils/utils";
import Image from "next/image";
import Link from "next/link";
import TextReveal from "../animation/TextReveal";

const ServiceBannerTwo = ({ data }) => {
  return (
    <div
      className="section_space_py bg-cover bg-no-repeat w-full h-full"
      style={{ backgroundImage: `url(${aboutBanner.src})` }}
    >
      <div className="custom-container mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7.5 items-center">
          <div className="lg:col-span-8">
            <TextReveal direction="left" delay={0.1} duration={1}>
              <h2 className="title-design-lg mb-4 w-full sm:w-[90%] xl:w-[70%]">
                {parseColorTextToJSX(data?.hero_title)}
                {console.log("data", data?.hero_title)}
              </h2>
            </TextReveal>

            <TextReveal direction="left" delay={0.2} duration={1.3}>
              <p className="text-[16px] md:text-[18px] font-medium text-user-paragraph mb-5 lg:mb-10 w-full sm:w-[80%] xl:w-[65%]">
                {data?.hero_description}
              </p>
            </TextReveal>

            <TextReveal direction="left" delay={0.3} duration={1.5}>
              <div>
                <Link
                  href={data?.hero_button_link}
                  className="group primary-button !px-[30px]"
                  target={
                    data?.hero_button_target === "_self" ? "_self" : "_blank"
                  }
                >
                  <span className="primary-button-hover-effect"></span>
                  <span className="primary-button-text">
                    {data?.hero_button_text}
                  </span>
                </Link>
              </div>
            </TextReveal>
          </div>
          <div className="lg:col-span-4">
            <TextReveal direction="right" delay={0.1} duration={1}>
              <div className="h-full lg:h-[310px] xl:h-[370px] 2xl:h-[451px] w-full">
                <Image
                  src={data?.hero_image}
                  alt="about"
                  width={900}
                  height={900}
                  className="w-full h-full object-contain"
                />
              </div>
            </TextReveal>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ServiceBannerTwo;
