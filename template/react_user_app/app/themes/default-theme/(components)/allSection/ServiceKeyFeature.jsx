import bottomLeftCorner from "@/assets/landingPage/service/left-bottom-corner.svg";
import topLeftCorner from "@/assets/landingPage/service/left-top-corner.svg";
import bottomRightCorner from "@/assets/landingPage/service/right-bottom-corner.svg";
import topRightCorner from "@/assets/landingPage/service/right-top-corner.svg";
import { parseColorTextToJSX } from "@/utils/utils";
import Image from "next/image";

const ServiceKeyFeature = ({ data, title }) => {
  return (
    <div className="section_space_py">
      <div className="custom-container mx-auto">
        <div className="max-w-[600px] mx-auto title_mb">
          <h3 className="title-design text-center">
            {parseColorTextToJSX(title)}
          </h3>
        </div>
        <div className="relative">
          <div className="absolute top-0 left-0">
            <Image
              src={topLeftCorner}
              alt="icon"
              width={100}
              height={100}
              className="w-[30px] h-[30px] object-cover"
            />
          </div>
          <div className="absolute top-0 right-0">
            <Image
              src={topRightCorner}
              alt="icon"
              width={100}
              height={100}
              className="w-[30px] h-[30px] object-cover"
            />
          </div>
          <div className="absolute bottom-0 right-0">
            <Image
              src={bottomRightCorner}
              alt="icon"
              width={100}
              height={100}
              className="w-[30px] h-[30px] object-cover"
            />
          </div>
          <div className="absolute bottom-0 left-0">
            <Image
              src={bottomLeftCorner}
              alt="icon"
              width={100}
              height={100}
              className="w-[30px] h-[30px] object-cover"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-0 wallet-feature-cards">
            {data?.map((feature, index) => (
              <div
                key={index}
                className="wallet-feature-card flex flex-col items-center p-5 md:p-7.5 relative"
              >
                <div className="mb-6">
                  <Image
                    src={feature?.icon}
                    alt={feature?.title}
                    width={100}
                    height={100}
                    className="w-[48px] h-[48px] object-cover"
                  />
                </div>

                <div className="flex flex-col items-center">
                  <h4 className="text-[14px] font-bold text-user-text mb-2.5 text-center">
                    {feature?.title}
                  </h4>
                  <p className="text-[13px] font-medium text-user-paragraph text-center">
                    {feature?.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ServiceKeyFeature;
