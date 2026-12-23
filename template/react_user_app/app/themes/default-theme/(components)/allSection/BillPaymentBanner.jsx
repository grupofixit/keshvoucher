import billPaymentHeroBg from "@/assets/landingPage/bill-payment/bill-payment-hero-bg.png";
import Image from "next/image";
import Link from "next/link";
import TextReveal from "../animation/TextReveal";
const BillPaymentBanner = ({ data }) => {
  return (
    <div
      className="bill-payment-page bg-cover bg-no-repeat w-full h-full pt-[130px] xl:pt-[170px] pb-[50px]"
      style={{ backgroundImage: `url(${billPaymentHeroBg.src})` }}
    >
      <div className="custom-container mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7.5 items-center">
          <div className="lg:col-span-7">
            <TextReveal direction="left" delay={0.1} duration={1}>
              <h2 className="title-design-lg !text-white mb-4 w-[90%] 2xl:w-[70%]">
                {data?.hero_title}
              </h2>
            </TextReveal>

            <TextReveal direction="left" delay={0.2} duration={1.3}>
              <p className="text-[16px] md:text-[18px] font-medium text-[rgba(255,255,255,0.80)] mb-5 lg:mb-10 w-[90%] 2xl:w-[60%]">
                {data?.hero_description}
              </p>
            </TextReveal>

            <TextReveal direction="left" delay={0.3} duration={1.5}>
              <div>
                <Link
                  href={data?.hero_button_url}
                  className="group primary-button primary-white !px-[30px]"
                  target={
                    data?.hero_button_target === "_self" ? "_self" : "_blank"
                  }
                >
                  <span className="primary-button-hover-effect primary-button-hover-effect-white"></span>
                  <span className="primary-button-text primary-button-text-white">
                    {data?.hero_button_label}
                  </span>
                </Link>
              </div>
            </TextReveal>
          </div>
          <div className="lg:col-span-5">
            <TextReveal direction="right" delay={0.1} duration={1}>
              <div className="h-full lg:h-[500px] xl:h-[595px] 2xl:h-[655px] w-full">
                <Image
                  src={data?.hero_image}
                  alt="bill-payment"
                  width={1000}
                  height={1000}
                  className="w-full h-full object-cover"
                />
              </div>
            </TextReveal>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BillPaymentBanner;
