import { parseColorTextToJSX } from "@/utils/utils";
import AdsBanner from "../allSection/AdsBanner";
import AgentFeatures from "../allSection/AgentFeatures";
import AgentMobileApp from "../allSection/AgentMobileApp";
import Benefits from "../allSection/Benefits";
import Blogs from "../allSection/Blogs";
import Brands from "../allSection/Brands";
import Faq from "../allSection/Faq";
import Features from "../allSection/Features";
import OtherPanelLink from "../allSection/OtherPanelLink";
import SectionDescription from "../allSection/SectionDescription";
import Testimonials from "../allSection/Testimonials";
import SectionReveal from "../animation/SectionReveal";
import TextReveal from "../animation/TextReveal";
import PageHeader from "../shared/PageHeader";

const AgentPage = ({ pageData }) => {
  return (
    <div className="overflow-hidden">
      <TextReveal delay={0.2} duration={1.2} direction="left">
        <PageHeader title={pageData?.page?.name} />
      </TextReveal>

      <SectionReveal delay={0.3}>
        <AgentFeatures
          agentFeatures={pageData?.page?.contents}
          data={pageData?.page?.data}
        />
      </SectionReveal>

      <SectionReveal delay={0.4}>
        <SectionDescription description={pageData?.page?.data?.content} />
      </SectionReveal>

      {pageData?.extra_sections?.map((item, index) => (
        <SectionReveal key={index} delay={0.1 * (index + 3)}>
          <div>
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
                title={parseColorTextToJSX(item?.section_data?.title)}
                description={item?.section_data?.subtitle}
                linkText={item?.section_data?.button_label}
                linkUrl={item?.section_data?.button_url}
                maxWidth="max-w-[728px]"
                isMarginTop={true}
              />
            )}
          </div>
        </SectionReveal>
      ))}
      <AgentMobileApp data={pageData?.page?.data} />
    </div>
  );
};

export default AgentPage;
