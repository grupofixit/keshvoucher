import statsBg from "@/assets/landingPage/stats/stats-bg.png";
import BounceBall from "../animation/BounceBall";
import TextReveal from "../animation/TextReveal";
const StatsSection = ({ title, lists }) => {
  return (
    <div
      className="stats-section no-repeat bg-cover w-full h-full border-t border-b border-[rgba(45,45,45,0.10)] py-[40px] xl:py-[50px] 2xl:py-[62px]"
      style={{ backgroundImage: `url(${statsBg.src})` }}
    >
      <div className="custom-container mx-auto">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-5 sm:gap-8">
          <div className="col-span-2 sm:col-span-1">
            <TextReveal delay={0.2} duration={1.2}>
              <h3 className="text-[20px] 2xl:text-[24px] font-medium text-user-text">
                {title}
              </h3>
            </TextReveal>
          </div>
          {lists.map((list, index) => (
            <div key={index} className="flex justify-start sm:justify-center">
              <div>
                <BounceBall delay={0.4} bounceHeight={70} bounces={2}>
                  <h2 className="text-[22px] sm:text-[30px] 2xl:text-[40px] font-semibold text-user-text mb-1.5 sm:mb-[14px]">
                    {list.description}
                  </h2>
                </BounceBall>
                <TextReveal delay={0.2} duration={1.2}>
                  <p className="text-[15px] 2xl:text-[16px] font-medium text-user-paragraph">
                    {list.title}
                  </p>
                </TextReveal>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default StatsSection;
