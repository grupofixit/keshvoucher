import { parseColorTextToJSX } from "@/utils/utils";
import Image from "next/image";
import Link from "next/link";
const AboutServiceTwo = ({ data }) => {
  return (
    <div className="section_space_py bg-[#F5F7F9]">
      <div className="custom-container mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7.5 items-center">
          <div className="lg:col-span-5">
            <div className="h-[225px] sm:h-[350px] md:h-[450px] lg:h-[300px] xl:h-[350px] 2xl:h-[400px] w-full">
              <Image
                src={data?.highlight_image}
                alt="about"
                width={1000}
                height={1000}
                className="w-full h-full object-contain"
              />
            </div>
          </div>
          <div className="lg:col-span-7">
            <div className="rtl:pr-0 ltr:pl-0 lg:rtl:pr-[30px] lg:lrt:pl-[30px] 2xl:rtl:pr-[112px] 2xl:ltr:pl-[112px]">
              <h2 className="title-design mb-4">
                {parseColorTextToJSX(data?.highlight_title)}
              </h2>
              <div className="mb-5 lg:mb-10">
                <div
                  className="inner-html-box"
                  dangerouslySetInnerHTML={{
                    __html: data?.highlight_description,
                  }}
                />
              </div>
              <div className="mt-5 sm:mt-10">
                <Link
                  href={data?.highlight_button_link}
                  className="group primary-button !px-[30px]"
                  target={
                    data?.highlight_button_target === "_self"
                      ? "_self"
                      : "_blank"
                  }
                >
                  <span className="primary-button-hover-effect"></span>
                  <span className="primary-button-text">
                    {data?.highlight_button_text}
                  </span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AboutServiceTwo;
