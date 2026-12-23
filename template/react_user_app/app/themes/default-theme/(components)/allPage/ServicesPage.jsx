import AboutServiceTwo from "../allSection/AboutServiceTwo";
import HowServiceWork from "../allSection/HowServiceWork";
import ProductFaq from "../allSection/ProductFaq";
import ServiceBannerTwo from "../allSection/ServiceBannerTwo";
import ServiceKeyFeature from "../allSection/ServiceKeyFeature";
import SectionReveal from "../animation/SectionReveal";
import TextReveal from "../animation/TextReveal";
import PageHeader from "../shared/PageHeader";

const ServicesPage = ({ pageData }) => {
  return (
    <div>
      <TextReveal delay={0.2} duration={1.2} direction="left">
        <PageHeader title={pageData?.page?.name} />
      </TextReveal>

      <ServiceBannerTwo data={pageData?.page?.data} />

      <SectionReveal delay={0.1}>
        <AboutServiceTwo data={pageData?.page?.data} />
      </SectionReveal>

      <SectionReveal delay={0.15}>
        <ServiceKeyFeature
          title={pageData?.page?.data?.features_title}
          data={pageData?.page?.contents?.features}
        />
      </SectionReveal>

      <SectionReveal delay={0.2}>
        <HowServiceWork
          title={pageData?.page?.data?.steps_title}
          data={pageData?.page?.contents?.steps}
        />
      </SectionReveal>

      <SectionReveal delay={0.25}>
        <ProductFaq
          title={pageData?.page?.data?.faq_title}
          subtitle={pageData?.page?.data?.faq_subtitle}
          data={pageData?.page?.contents?.faqs}
          image={pageData?.page?.data?.faq_image}
        />
      </SectionReveal>
    </div>
  );
};

export default ServicesPage;
