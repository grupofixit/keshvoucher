import cornerVector from "@/assets/landingPage/about/corner-vector.svg";
import Image from "next/image";
import Link from "next/link";
import TextReveal from "../animation/TextReveal";
const AboutUsBanner = ({ pageData }) => {
  return (
    <div className="bg-[rgba(116,69,255,0.10)] section_space_py">
      <div className="custom-container mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-7.5">
          <TextReveal delay={0.2} duration={1.2} direction="left">
            <div>
              <h2 className="title-design mb-4">
                {pageData?.page?.data?.about_title}
              </h2>
              <div
                className="inner-html-box"
                dangerouslySetInnerHTML={{
                  __html: pageData?.page?.data?.content,
                }}
              />
              <div className="mt-[20px] md:mt-[40px]">
                <Link
                  href={pageData?.page?.data?.button_url}
                  className="group primary-button"
                >
                  <span className="primary-button-hover-effect"></span>
                  <span className="primary-button-text">
                    {pageData?.page?.data?.button_label}
                  </span>
                </Link>
              </div>
            </div>
          </TextReveal>
          <TextReveal delay={0.2} duration={1.2} direction="right">
            <div className="ms-0 xl:ms-[100px] relative">
              <div className="w-full h-[300px] sm:h-[530px] relative z-[2]">
                <Image
                  src={pageData?.page?.data?.right_image}
                  alt="about us"
                  width={800}
                  height={800}
                  unoptimized
                  className="w-full h-full object-cover rounded-tl-[36px] rounded-tr-[36px] rounded-bl-[36px] rounded-br-[100px] sm:rounded-br-[176px]"
                />
              </div>
              <div className="absolute bottom-[-16px] rtl:left-[-16px] ltr:right-[-16px] w-full h-full z-[1]">
                <div className="w-full h-[300px] sm:h-[530px] bg-[rgba(117,69,255,0.20)] rounded-tl-[36px] rounded-tr-[36px] rounded-bl-[36px] rounded-br-[100px] sm:rounded-br-[176px]"></div>
              </div>
              <div className="absolute top-[-16px] rtl:right-[-16px] ltr:left-[-16px] w-[100px] h-auto z-[1]">
                <Image
                  src={cornerVector}
                  alt="corner vector"
                  width={100}
                  height={100}
                  className="w-[100px] h-auto rtl:scale-x-[-1]"
                />
              </div>
            </div>
          </TextReveal>
        </div>
      </div>
    </div>
  );
};

export default AboutUsBanner;
