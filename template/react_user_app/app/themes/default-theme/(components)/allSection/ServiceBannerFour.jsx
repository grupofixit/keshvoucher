import aboutHero from "@/assets/landingPage/service/hero-img-3.png";
import aboutBanner from "@/assets/landingPage/service/wallets-hero-bg.png";
import Image from "next/image";
import Link from "next/link";

const ServiceBannerFour = () => {
  return (
    <div
      className="section_space_py bg-cover bg-no-repeat w-full h-full"
      style={{ backgroundImage: `url(${aboutBanner.src})` }}
    >
      <div className="custom-container mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-7.5 items-center">
          <div>
            <h2 className="title-design-lg mb-4 w-full sm:w-[90%]">
              Make Payments in Seconds
            </h2>
            <p className="text-[16px] md:text-[18px] font-medium text-user-paragraph mb-5 lg:mb-10 w-full sm:w-[90%]">
              Pay merchants, services, and users instantly using your wallet
              balance — secure, fast, and effortless.
            </p>
            <div>
              <Link
                href="/dashboard/virtual-card"
                className="group primary-button !px-[30px]"
              >
                <span className="primary-button-hover-effect"></span>
                <span className="primary-button-text">Pay Now</span>
              </Link>
            </div>
          </div>
          <div>
            <div className="h-full lg:h-[314px] xl:h-[382px] 2xl:h-[451px] w-full">
              <Image
                src={aboutHero}
                alt="about"
                width={900}
                height={900}
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ServiceBannerFour;
