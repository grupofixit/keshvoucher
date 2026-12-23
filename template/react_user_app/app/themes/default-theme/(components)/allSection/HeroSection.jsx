import element1 from "@/assets/landingPage/hero/element-1.png";
import element2 from "@/assets/landingPage/hero/element-2.svg";
import element3 from "@/assets/landingPage/hero/element-3.png";
import { parseColorTextToJSX } from "@/utils/utils";
import { Icon } from "@iconify/react";
import Image from "next/image";
import Link from "next/link";
import TextReveal from "../animation/TextReveal";

const HeroSection = async ({ data }) => {
  // const locale = await getLocale();
  // const t = await getDictionary(locale);

  return (
    <div className="hero-section relative">
      <div className="relative h-full z-40">
        <div className="custom-container mx-auto">
          <div className="left-content">
            <div className="container mx-auto">
              <div className="grid grid-cols-12">
                <div className="col-span-12 xl:col-span-8">
                  <div className="pt-[130px] sm:pt-[150px] lg:pt-[210px] pb-[50px] sm:pb-[70px] lg:pb-[100px] xl:pb-[170px]">
                    <TextReveal direction="left" delay={0.1} duration={1}>
                      <div className="sub-title px-[16px] py-[12px] lg:py-[14px] border border-[rgba(45,45,45,0.10)] rounded-full inline-block mb-[16px]">
                        {/* <h1>{t.common.welcome}</h1> */}
                        <p className="text-[14px] lg:text-[16px] font-medium text-user-text">
                          {data?.bonus_text}
                        </p>
                      </div>
                    </TextReveal>
                    <TextReveal direction="left" delay={0.2} duration={1.3}>
                      <h1 className="text-[30px] sm:text-[40px] lg:text-[50px] xl:text-[60px] 2xl:text-[72px] font-semibold text-user-text mb-[20px] lg:mb-[30px] leading-[45px] sm:leading-[55px] lg:leading-[70px] xl:leading-[82px] w-full xl:w-[90%] 3xl:w-full">
                        {parseColorTextToJSX(data?.hero_title)}
                      </h1>
                    </TextReveal>
                    <TextReveal direction="left" delay={0.4} duration={1.4}>
                      <p className="text-[14px] lg:text-[18px] font-medium text-user-paragraph mb-[20px] lg:mb-[40px] max-w-2xl">
                        {data?.hero_description}
                      </p>
                    </TextReveal>
                    <TextReveal direction="top" delay={0.6} duration={1.5}>
                      <div className="flex flex-wrap items-center gap-5 sm:gap-7.5">
                        <div>
                          <Link
                            href={data?.button_url}
                            className="group primary-button !px-[30px]"
                          >
                            <span className="primary-button-hover-effect"></span>
                            <span className="primary-button-text">
                              {data?.button_label}
                            </span>
                          </Link>
                        </div>
                        {/* <p className="text-[14px] font-semibold text-user-text">
                        {data?.bubble_text}
                      </p> */}
                        <div className="flex items-center gap-3">
                          <Image
                            src={data?.bubble_image}
                            alt="users"
                            width={100}
                            height={100}
                            unoptimized
                            className="w-auto h-[35px]"
                          />
                          <h5 className="text-[20px] font-semibold text-user-primary">
                            {data?.bubble_counter}
                          </h5>
                        </div>
                      </div>
                    </TextReveal>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="right-content xl:absolute xl:top-0 xl:rtl:left-0 xl:ltr:right-0 w-full xl:w-[38%] h-full">
          <TextReveal direction="right" delay={0.1} duration={1}>
            <div className="h-full w-full">
              <Image
                src={data?.image}
                alt="Hero Image"
                width={900}
                height={900}
                unoptimized
                priority
                className="h-full w-full object-cover"
              />
            </div>
          </TextReveal>
        </div>
      </div>
      <div className="hero-element">
        <div className="element-1 absolute top-[140px] rtl:left-[40%] ltr:right-[40%] lg:block hidden">
          <Image
            src={element1}
            alt="element 1"
            className="animate-rotate w-[80px] h-[80px]"
          />
        </div>
        <div className="element-2 absolute top-[227px] rtl:right-[2%] ltr:left-[2%] md:block hidden">
          <Image
            src={element2}
            alt="element 2"
            className="animate-top-bottom"
          />
        </div>
        <div className="element-3 absolute bottom-[227px] rtl:right-[3%] ltr:left-[3%] 3xl:block hidden">
          <Image
            src={element3}
            alt="element 3"
            className="animate-left-right w-[80px] h-[80px]"
          />
        </div>
        <div className="circle-element absolute bottom-[50px] 2xl:bottom-[100px] rtl:left-[33%] ltr:right-[33%] z-[45] xl:block hidden">
          <div className="relative">
            <Image
              src={data?.rounded_button_image}
              alt="element 3"
              width={172}
              height={172}
              unoptimized
              className="animate-rotate w-[172px] h-[172px]"
            />
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
              <Link
                href={data?.rounded_button_url}
                className="flex flex-col justify-center items-center"
              >
                <span>
                  <Icon
                    icon="lucide:arrow-up-right"
                    width="24"
                    height="24"
                    className="text-user-text rtl:scale-x-[-1]"
                  />
                </span>
                <span className="text-[14px] font-medium text-user-text">
                  {data?.rounded_button_label}
                </span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default HeroSection;
