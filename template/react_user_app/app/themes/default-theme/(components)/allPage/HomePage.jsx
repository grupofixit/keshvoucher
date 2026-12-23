import { parseColorTextToJSX } from "@/utils/utils";
import AdsBanner from "../allSection/AdsBanner";
import Benefits from "../allSection/Benefits";
import Blogs from "../allSection/Blogs";
import Brands from "../allSection/Brands";
import Faq from "../allSection/Faq";
import Features from "../allSection/Features";
import HeroSection from "../allSection/HeroSection";
import HowItWorks from "../allSection/HowItWorks";
import OtherPanelLink from "../allSection/OtherPanelLink";
import StatsSection from "../allSection/StatsSection";
import Testimonials from "../allSection/Testimonials";
import UserMobileApp from "../allSection/UserMobileApp";
import SectionReveal from "../animation/SectionReveal";

const HomePage = ({ homePageData }) => {
  return (
    <div className="home-page-full overflow-hidden">
      {homePageData?.map((item, index) => {
        if (item?.code === "hero") {
          return <HeroSection key={index} data={item.section_data} />;
        }
        return (
          <SectionReveal key={index}>
            {item?.code === "counter" && (
              <StatsSection
                title={item.section_data?.title}
                lists={item.section_contents}
              />
            )}

            {item?.code === "howitworks" && (
              <HowItWorks
                data={item.section_data}
                features={item.section_contents}
                isShowTitle={true}
                isHomePage={true}
              />
            )}

            {item?.code === "about" && (
              <Benefits
                data={item.section_data}
                benefits={item.section_contents}
              />
            )}

            {item?.code === "features" && (
              <Features
                data={item.section_data}
                lists={item.section_contents}
              />
            )}

            {item?.code === "marketing" && (
              <OtherPanelLink data={item.section_data} />
            )}

            {item?.code === "gateway" && (
              <Brands brands={item.section_contents} />
            )}

            {item?.code === "faqs" && (
              <Faq data={item.section_data} faqData={item.section_contents} />
            )}

            {item?.code === "testimonial" && (
              <Testimonials
                data={item.section_data}
                testimonials={item.section_contents}
              />
            )}

            {item?.code === "blog" && (
              <Blogs
                isShowTitle={true}
                isHomePage={true}
                data={item.section_data}
                blogs={item.section_contents}
              />
            )}

            {item?.code === "newsletter" && (
              <AdsBanner
                title={parseColorTextToJSX(item.section_data?.title)}
                description={item.section_data?.subtitle}
                linkText={item.section_data?.button_label}
                linkUrl={item.section_data?.button_url}
                maxWidth="max-w-[728px]"
                isMarginTop={false}
              />
            )}

            {item?.code === "app" && <UserMobileApp data={item.section_data} />}
          </SectionReveal>
        );
      })}
    </div>
  );
};

export default HomePage;
