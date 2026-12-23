import { parseColorTextToJSX } from "@/utils/utils";
import { Icon } from "@iconify/react";
import Image from "next/image";
import Link from "next/link";
import TextReveal from "../animation/TextReveal";

const Features = ({ data, lists }) => {
  return (
    <div className="features section_space_py bg-[rgba(116,69,255,0.04)]">
      <div className="custom-container mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-3">
          <TextReveal delay={0.2} duration={1.2} direction="left">
            <div>
              <h1 className="title-design mb-2">
                {parseColorTextToJSX(data?.features_title)}
              </h1>
              <p className="subTitle-design max-w-full lg:max-w-sm">
                {data?.features_subtitle}
              </p>
              <div className="mt-3 lg:mt-10">
                <Link
                  href="/auth/login"
                  className="text-user-primary flex items-center gap-2 font-bold text-[14px] hover:text-user-text"
                >
                  Get Started
                  <Icon
                    icon="lucide:arrow-right"
                    width="24"
                    height="24"
                    className="rtl:rotate-180"
                  />
                </Link>
              </div>
            </div>
          </TextReveal>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-[30px] gap-y-[30px] lg:gap-y-[60px]">
            {lists.map((item, index) => (
              <div key={index}>
                <TextReveal
                  delay={0.1 * (index + 1)}
                  duration={1}
                  direction="top"
                >
                  <div>
                    <Image
                      src={item?.icon}
                      alt="coin"
                      width={100}
                      height={100}
                      className="w-[40px] h-[40px] mb-3 sm:mb-5"
                    />
                    <h3 className="text-[18px] sm:text-[20px] font-bold text-user-text mb-3 sm:mb-5">
                      {item?.title}
                    </h3>
                    <p className="text-[15px] font-medium text-user-paragraph">
                      {item.description}
                    </p>
                  </div>
                </TextReveal>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Features;
