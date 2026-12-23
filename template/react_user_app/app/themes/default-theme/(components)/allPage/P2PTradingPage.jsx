import AboutP2P from "../allSection/AboutP2P";
import HowP2PWorks from "../allSection/HowP2PWorks";
import P2PFeatures from "../allSection/P2PFeatures";
import P2PTradingBanner from "../allSection/P2PTradingBanner";
import ProductFaq from "../allSection/ProductFaq";

const P2PTradingPage = ({ pageData }) => {
  return (
    <div>
      <P2PTradingBanner data={pageData?.page?.data} />
      <AboutP2P data={pageData?.page?.data} />
      <P2PFeatures
        data={pageData?.page?.data}
        features={pageData?.page?.contents?.features}
      />
      <HowP2PWorks
        data={pageData?.page?.data}
        contents={pageData?.page?.contents?.how_it_works}
      />
      <ProductFaq
        title={pageData?.page?.data?.faq_title}
        subtitle={pageData?.page?.data?.faq_subtitle}
        image={pageData?.page?.data?.faq_image}
        data={pageData?.page?.contents?.faqs}
      />
    </div>
  );
};

export default P2PTradingPage;
