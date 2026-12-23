import aboutHero from "@/assets/landingPage/service/hero-img-2.png";
import aboutBanner from "@/assets/landingPage/service/wallets-hero-bg.png";
import Image from "next/image";
import Link from "next/link";

const ServiceBannerThree = () => {
  return (
    <div
      className="section_space_py bg-cover bg-no-repeat w-full h-full"
      style={{ backgroundImage: `url(${aboutBanner.src})` }}
    >
      <div className="custom-container mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7.5 items-center">
          <div className="lg:col-span-8">
            <h2 className="title-design-lg mb-4 w-full sm:w-[90%] xl:w-[70%]">
              Add Money Instantly to Your Wallet
            </h2>
            <p className="text-[16px] md:text-[18px] font-medium text-user-paragraph mb-5 lg:mb-10 w-full sm:w-[80%] xl:w-[65%]">
              Fund your account anytime using bank, card, mobile banking or
              crypto — fast, safe and hassle-free.
            </p>
            <div>
              <Link
                href="/dashboard/virtual-card"
                className="group primary-button !px-[30px]"
              >
                <span className="primary-button-hover-effect"></span>
                <span className="primary-button-text">Add Funds Now</span>
              </Link>
            </div>
          </div>
          <div className="lg:col-span-4">
            <div className="h-full lg:h-[310px] xl:h-[370px] 2xl:h-[451px] w-full">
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

export default ServiceBannerThree;
