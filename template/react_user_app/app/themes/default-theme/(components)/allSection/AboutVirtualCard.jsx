import aboutUsElement from "@/assets/landingPage/virtual-card/about-element.png";
import Image from "next/image";
import Link from "next/link";

const AboutVirtualCard = ({ data }) => {
  return (
    <div className="section_space_py bg-[#F5F7F9] relative">
      <div className="custom-container mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-10 lg:gap-7.5 items-center relative z-[2]">
          <div className="lg:col-span-7">
            <div className="pe-0 lg:pe-[40px] xl:pe-[80px] 2xl:pe-[112px]">
              <h2 className="title-design mb-4 w-[90%] xl:w-[60%]">
                {data?.confidence_title}
              </h2>
              <p className="text-[14px] sm:text-[16px] font-normal text-user-paragraph mb-5 lg:mb-10">
                {data?.confidence_description}
              </p>
              <div>
                <Link
                  href={data?.confidence_button_url}
                  className="group primary-button !px-[30px]"
                  target={
                    data?.confidence_button_target === "_self"
                      ? "_self"
                      : "_blank"
                  }
                >
                  <span className="primary-button-hover-effect"></span>
                  <span className="primary-button-text">
                    {data?.confidence_button_label}
                  </span>
                </Link>
              </div>
            </div>
          </div>
          <div className="lg:col-span-5">
            <div className="h-[270px] sm:h-[340px] xl:h-[440px] 2xl:h-[493px] w-full">
              <Image
                src={data?.confidence_image}
                alt="virtual card"
                width={500}
                height={500}
                className="w-full h-full object-contain"
              />
            </div>
          </div>
        </div>
      </div>
      <div className="absolute top-1/2 -translate-y-1/2 rtl:left-0 ltr:right-0 z-[1] lg:block hidden">
        <Image
          src={aboutUsElement}
          alt="virtual card"
          width={500}
          height={500}
          className="h-[223px] w-[283px] rtl:scale-[-1]"
        />
      </div>
    </div>
  );
};

export default AboutVirtualCard;
