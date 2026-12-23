import GiftCardBanner from "../allSection/GiftCardBanner";
import HowGiftCardWorks from "../allSection/HowGiftCardWorks";
import ProductFaq from "../allSection/ProductFaq";
import WhyChooseGiftCard from "../allSection/WhyChooseGiftCard";
import SectionReveal from "../animation/SectionReveal";

const GiftCardPage = ({ pageData }) => {
  return (
    <div>
      <GiftCardBanner data={pageData?.page?.data} />
      <SectionReveal delay={0.1}>
        <WhyChooseGiftCard data={pageData?.page?.data} />
      </SectionReveal>

      <SectionReveal delay={0.15}>
        <HowGiftCardWorks
          title={pageData?.page?.data?.howitworks_title}
          data={pageData?.page?.contents?.how_it_works}
        />
      </SectionReveal>

      <SectionReveal delay={0.2}>
        <ProductFaq
          title={pageData?.page?.data?.faq_title}
          subtitle={pageData?.page?.data?.faq_subtitle}
          image={pageData?.page?.data?.faq_image}
          data={pageData?.page?.contents?.faqs}
          isBgColor={true}
        />
      </SectionReveal>
    </div>
  );
};

export default GiftCardPage;
