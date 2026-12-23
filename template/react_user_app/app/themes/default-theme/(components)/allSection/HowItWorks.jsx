import { splitColorText } from "@/utils/utils";
import BounceBall from "../animation/BounceBall";
import TextReveal from "../animation/TextReveal";
import TitleMiddle from "../shared/TitleMiddle";

const HowItWorks = ({
  isShowTitle,
  isHomePage,
  isAboutPage,
  data,
  features,
}) => {
  const { title, highlightTitle } = splitColorText(data?.title);

  return (
    <div
      className={`${
        isAboutPage ? "section_space_pB" : "section_space_py"
      } how-it-works`}
    >
      {isShowTitle && (
        <TitleMiddle
          title={title}
          highlightTitle={highlightTitle}
          subTitle={data?.subtitle}
          width="max-w-[435px]"
        />
      )}
      <TextReveal delay={0.2} duration={1.2} direction="top">
        <div className="">
          <div className="custom-container mx-auto">
            <div
              className={`how-works-cards grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-0 mt-0 ${
                isHomePage ? "mt-[120px]" : "mt-[80px]"
              }`}
            >
              {features?.map((feature, index) => (
                <div
                  key={index}
                  className={`how-works-card px-[20px] xl:px-[30px] py-[30px] sm:py-[40px] md:py-[50px] xl:py-[60px] 2xl:py-[80px] border border-[rgba(45,45,45,0.16)] hover:border-indigo-600 bg-white transition-all duration-300`}
                >
                  <div className="mb-1 sm:mb-2">
                    <BounceBall delay={0.4} bounceHeight={50} bounces={1}>
                      <span className="text-[26px] md:text-[30px] font-bold text-user-primary">
                        {`0${index + 1}`}
                      </span>
                    </BounceBall>
                  </div>
                  <h3 className="heading-design mb-3 sm:mb-5">
                    {feature.title}
                  </h3>
                  <p className="paragraph-design">{feature.description}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </TextReveal>
    </div>
  );
};

export default HowItWorks;
