import HowTopUpWorks from "../allSection/HowTopUpWorks";
import TopUpAbout from "../allSection/TopUpAbout";
import TopUpBanner from "../allSection/TopUpBanner";
import TopUpKeyFeature from "../allSection/TopUpKeyFeature";

const TopUpPage = () => {
  return (
    <div>
      <TopUpBanner />
      <TopUpKeyFeature />
      <TopUpAbout />
      <HowTopUpWorks />
      {/* <Faq /> */}
    </div>
  );
};

export default TopUpPage;
