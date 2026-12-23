import bgImg from "@/assets/landingPage/ads-banner/ads-banner.png";
import Link from "next/link";

const AdsBanner = ({
  title = "",
  description = "",
  linkText = "",
  linkUrl = "/",
  maxWidth = "",
  isMarginTop,
}) => {
  return (
    <div
      className={`ads-banner ${
        isMarginTop ? "section_space_py" : "section_space_pB"
      }`}
    >
      <div className="custom-container mx-auto">
        <div
          className="bg-cover bg-no-repeat w-full h-full rounded-[30px] section_space_py"
          style={{ backgroundImage: `url(${bgImg.src})` }}
        >
          <div className={`${maxWidth} mx-auto`}>
            <div className="flex flex-col items-center px-2 sm:px-0">
              <h2 className="text-[24px] sm:text-[26px] lg:text-[30px] 2xl:text-[40px] font-semibold text-user-text text-center">
                {title}
              </h2>
              {description && (
                <p className="text-[15px] font-medium text-user-paragraph text-center max-w-lg mt-4">
                  {description}
                </p>
              )}
              <Link href={linkUrl} className="group primary-button mt-10">
                <span className="primary-button-hover-effect"></span>
                <span className="primary-button-text">{linkText}</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdsBanner;
