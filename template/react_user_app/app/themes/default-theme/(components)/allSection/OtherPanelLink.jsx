import element1 from "@/assets/landingPage/otherPanelLink/left-element.svg";
import element2 from "@/assets/landingPage/otherPanelLink/right-element.svg";
import { parseColorTextToJSX } from "@/utils/utils";
import { Icon } from "@iconify/react";
import Image from "next/image";
import Link from "next/link";
import TextReveal from "../animation/TextReveal";

const OtherPanelLink = ({ data }) => {
  return (
    <div className="section_space_py">
      <div className="custom-container mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-7.5">
          <TextReveal delay={0.2} duration={1.2} direction="left">
            <div className="outer-box-shadow p-[20px] md:p-[30px] rounded-2xl relative overflow-hidden">
              <h4 className="text-[20px] sm:text-[24px] md:text-[26px] xl:text-[30px] font-semibold text-user-text mb-4">
                {parseColorTextToJSX(data?.merchant_title)}
              </h4>
              <p className="paragraph-design">{data?.merchant_subtitle}</p>
              <div className="mt-[20px] md:mt-[40px]">
                <Link
                  href={data?.merchant_button_url}
                  className="flex items-center gap-2 font-bold text-[14px] text-user-primary hover:text-user-text"
                >
                  <span>{data?.button_label}</span>
                  <span>
                    <Icon
                      icon="lucide:arrow-right"
                      width="20"
                      height="20"
                      className="rtl:rotate-180"
                    />
                  </span>
                </Link>
              </div>
              <div className="flex justify-center items-center mt-[40px]">
                <div className="w-[100px] sm:w-[120px] h-[100px] sm:h-[120px] mx-auto">
                  <Image
                    src={data?.merchant_image}
                    alt="coin"
                    width={100}
                    height={100}
                    className="w-full h-full mb-3 sm:mb-5"
                  />
                </div>
              </div>
              <div className="element absolute bottom-0 rtl:right-0 ltr:left-0">
                <Image
                  src={element1}
                  alt="coin"
                  width={100}
                  height={100}
                  className="w-[250px] h-auto"
                />
              </div>
            </div>
          </TextReveal>
          <TextReveal delay={0.2} duration={1.2} direction="right">
            <div className="outer-box-shadow p-[20px] md:p-[30px] rounded-2xl relative overflow-hidden">
              <h4 className="text-[20px] sm:text-[24px] md:text-[26px] xl:text-[30px] font-semibold text-user-text mb-4">
                {parseColorTextToJSX(data?.agent_title)}
              </h4>
              <p className="paragraph-design">{data?.agent_subtitle}</p>
              <div className="mt-[20px] md:mt-[40px]">
                <Link
                  href={data?.button_url}
                  className="flex items-center gap-2 font-bold text-[14px] text-user-primary hover:text-user-text"
                >
                  <span>{data?.button_label}</span>
                  <span>
                    <Icon
                      icon="lucide:arrow-right"
                      width="20"
                      height="20"
                      className="rtl:rotate-180"
                    />
                  </span>
                </Link>
              </div>
              <div className="flex justify-center items-center mt-[40px]">
                <div className="w-[100px] sm:w-[120px] h-[100px] sm:h-[120px] mx-auto">
                  <Image
                    src={data?.agent_image}
                    alt="coin"
                    width={100}
                    height={100}
                    className="w-full h-full mb-3 sm:mb-5"
                  />
                </div>
              </div>
              <div className="element absolute bottom-0 rtl:left-0 ltr:right-0">
                <Image
                  src={element2}
                  alt="coin"
                  width={100}
                  height={100}
                  className="w-[250px] h-auto"
                />
              </div>
            </div>
          </TextReveal>
        </div>
      </div>
    </div>
  );
};

export default OtherPanelLink;
