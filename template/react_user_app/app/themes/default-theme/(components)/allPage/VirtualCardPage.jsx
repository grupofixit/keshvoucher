import AboutVirtualCard from "../allSection/AboutVirtualCard";
import HowVirtualCardWorks from "../allSection/HowVirtualCardWorks";
import KeyFeatureVirtualCard from "../allSection/KeyFeatureVirtualCard";
import ProductFaq from "../allSection/ProductFaq";
import VirtualCardBanner from "../allSection/VirtualCardBanner";
import SectionReveal from "../animation/SectionReveal";
const VirtualCardPage = ({ pageData }) => {
  return (
    <div>
      <VirtualCardBanner data={pageData?.page?.data} />

      <SectionReveal delay={0.1}>
        <HowVirtualCardWorks data={pageData?.page?.contents?.how_it_works} />
      </SectionReveal>

      <SectionReveal delay={0.15}>
        <AboutVirtualCard data={pageData?.page?.data} />
      </SectionReveal>

      <SectionReveal delay={0.2}>
        <KeyFeatureVirtualCard
          title={pageData?.page?.data?.features_title}
          data={pageData?.page?.contents?.features}
        />
      </SectionReveal>

      <SectionReveal delay={0.25}>
        <ProductFaq
          title={pageData?.page?.data?.features_title}
          subtitle={pageData?.page?.data?.faq_subtitle}
          image={pageData?.page?.data?.faq_image}
          data={pageData?.page?.contents?.faqs}
        />
      </SectionReveal>
    </div>
  );
};

export default VirtualCardPage;
