import AboutBillPayment from "../allSection/AboutBillPayment";
import BillCategories from "../allSection/BillCategories";
import BillPaymentBanner from "../allSection/BillPaymentBanner";
import KeyFeature from "../allSection/KeyFeature";
import ProductFaq from "../allSection/ProductFaq";
import SectionReveal from "../animation/SectionReveal";

const BillPaymentPage = ({ pageData }) => {
  return (
    <div>
      <BillPaymentBanner data={pageData?.page?.data} />

      <SectionReveal delay={0.1}>
        <BillCategories data={pageData?.page?.contents?.bill_categories} />
      </SectionReveal>

      <SectionReveal delay={0.15}>
        <AboutBillPayment data={pageData?.page?.data} />
      </SectionReveal>

      <SectionReveal delay={0.2}>
        <KeyFeature data={pageData?.page?.contents?.features} />
      </SectionReveal>

      <SectionReveal delay={0.25}>
        <ProductFaq
          isBgColor={true}
          title={pageData?.page?.data?.faq_title}
          subtitle={pageData?.page?.data?.faq_subtitle}
          data={pageData?.page?.contents?.faqs}
          image={pageData?.page?.data?.faq_image}
        />
      </SectionReveal>
    </div>
  );
};

export default BillPaymentPage;
