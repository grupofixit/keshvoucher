import aboutImage from "@/assets/landingPage/service/make-payment-about.png";
import Image from "next/image";
import Link from "next/link";

const AboutServiceThree = () => {
  return (
    <div className="section_space_py bg-[#F5F7F9]">
      <div className="custom-container mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7.5 items-center">
          <div className="lg:col-span-5">
            <div className="h-full lg:h-[306px] xl:h-[370px] 2xl:h-[440px] w-full">
              <Image
                src={aboutImage}
                alt="about"
                width={1000}
                height={1000}
                className="w-full h-full object-cover"
              />
            </div>
          </div>
          <div className="lg:col-span-7">
            <div className="rtl:pr-0 ltr:pl-0 lg:rtl:pr-[30px] lg:lrt:pl-[30px] 2xl:rtl:pr-[112px] 2xl:ltr:pl-[112px]">
              <h2 className="title-design mb-4">Why Add Money With Us?</h2>
              <p className="text-[16px] font-medium text-user-paragraph mb-5 lg:mb-10">
                Easily top up your wallet in seconds. Choose from multiple
                secure payment options and start using your balance for trading,
                payments, and withdrawals instantly.
              </p>
              <ul className="!list-disc !list-inside space-y-2">
                <li className="text-[16px] font-semibold text-user-text">
                  Instant balance update
                </li>
                <li className="text-[16px] font-semibold text-user-text">
                  Secure & encrypted transactions
                </li>
                <li className="text-[16px] font-semibold text-user-text">
                  Multiple local & global payment options
                </li>
                <li className="text-[16px] font-semibold text-user-text">
                  Low fees & transparent pricing
                </li>
                <li className="text-[16px] font-semibold text-user-text">
                  24/7 automated processing
                </li>
              </ul>
              <div className="mt-5 sm:mt-10">
                <Link
                  href="/dashboard/virtual-card"
                  className="group primary-button !px-[30px]"
                >
                  <span className="primary-button-hover-effect"></span>
                  <span className="primary-button-text">Get Started</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AboutServiceThree;
