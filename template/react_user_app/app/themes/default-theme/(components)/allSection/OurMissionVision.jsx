import ourMission from "@/assets/landingPage/about/our-mission.png";
import ourVision from "@/assets/landingPage/about/our-vision.png";
import element1 from "@/assets/landingPage/otherPanelLink/left-element.svg";
import Image from "next/image";
import TextReveal from "../animation/TextReveal";

const OurMissionVision = ({ pageData }) => {
  return (
    <div className="section_space_py">
      <div className="custom-container mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-7.5">
          <TextReveal delay={0.2} duration={1.2} direction="left">
            <div className="relative p-7.5 pb-[150px] outer-box-shadow rounded-2xl">
              <div>
                <h2 className="text-[24px] sm:text-[26px] lg:text-[30px] font-semibold mb-4">
                  {pageData?.page?.data?.mission_title}
                </h2>
                <p className="paragraph-design">
                  {pageData?.page?.data?.mission_content}
                </p>
              </div>
              <div className="elements">
                <div className="element absolute bottom-0 rtl:right-0 ltr:left-0">
                  <Image
                    src={element1}
                    alt="coin"
                    width={200}
                    height={200}
                    className="w-[170px] h-auto"
                  />
                </div>
                <div className="element absolute bottom-0 rtl:left-0 ltr:right-0">
                  <Image
                    src={ourMission}
                    alt="coin"
                    width={200}
                    height={200}
                    className="w-[150px] h-auto"
                  />
                </div>
              </div>
            </div>
          </TextReveal>
          <TextReveal delay={0.2} duration={1.2} direction="right">
            <div className="relative p-7.5 pb-[150px] outer-box-shadow rounded-2xl">
              <div>
                <h2 className="text-[24px] sm:text-[26px] lg:text-[30px] font-semibold text-user-text mb-4">
                  {pageData?.page?.data?.vision_title}
                </h2>
                <p className="paragraph-design">
                  {pageData?.page?.data?.vision_content}
                </p>
              </div>
              <div className="elements">
                <div className="element absolute bottom-0 rtl:right-0 ltr:left-0">
                  <Image
                    src={element1}
                    alt="coin"
                    width={200}
                    height={200}
                    className="w-[170px] h-auto"
                  />
                </div>
                <div className="element absolute bottom-0 rtl:left-0 ltr:right-0">
                  <Image
                    src={ourVision}
                    alt="coin"
                    width={200}
                    height={200}
                    className="w-[150px] h-auto"
                  />
                </div>
              </div>
            </div>
          </TextReveal>
        </div>
      </div>
    </div>
  );
};

export default OurMissionVision;
