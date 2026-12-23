import walletsHero from "@/assets/landingPage/service/hero-img.png";
import walletsBanner from "@/assets/landingPage/service/wallets-hero-bg.png";
import Image from "next/image";
import Link from "next/link";

const ServiceBanner = () => {
  return (
    <div
      className="section_space_py bg-cover bg-no-repeat w-full h-full"
      style={{ backgroundImage: `url(${walletsBanner.src})` }}
    >
      <div className="custom-container mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7.5 items-center">
          <div className="lg:col-span-7">
            <h2 className="title-design-lg mb-4">
              Secure. Fast. Smart Wallet.
            </h2>
            <p className="text-[16px] md:text-[18px] font-medium text-user-paragraph mb-5 lg:mb-10 w-[90%]">
              A secure digital wallet designed for fast payments and smart money
              management.
            </p>
            <div>
              <Link
                href="/dashboard/virtual-card"
                className="group primary-button !px-[30px]"
              >
                <span className="primary-button-hover-effect"></span>
                <span className="primary-button-text">Create Your Wallet</span>
              </Link>
            </div>
          </div>
          <div className="lg:col-span-5">
            <div className="h-full lg:h-[280px] xl:h-[340px] 2xl:h-[400px] w-full">
              <Image
                src={walletsHero}
                alt="wallets"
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

export default ServiceBanner;
