import topUpAboutElementOne from "@/assets/landingPage/top-up/about-element-1.png";
import topUpAboutElementTwo from "@/assets/landingPage/top-up/about-element-2.png";
import topUpAboutImage from "@/assets/landingPage/top-up/about-image.png";
import topUpAboutImageBg from "@/assets/landingPage/top-up/about-img-bg.png";
import Image from "next/image";
import Link from "next/link";

const TopUpAbout = () => {
  return (
    <div className="section_space_py relative overflow-hidden">
      <div className="custom-container mx-auto">
        <div className="relative z-[5]">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-7.5 items-center">
            <div className="flex lg:justify-start justify-center">
              <div className="h-[280px] sm:h-[350px] lg:h-[450px] 2xl:h-[550px] 3xl:h-[600px] w-[280px] sm:w-[350px] lg:w-[450px] 2xl:w-[550px] 3xl:w-[600px]">
                <Image
                  src={topUpAboutImage}
                  alt="top-up-about"
                  width={800}
                  height={800}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div>
              <h2 className="title-design mb-4 w-full md:w-[90%]">
                Powering Instant Mobile Recharge
              </h2>
              <p className="text-[16px] md:text-[18px] font-medium text-user-paragraph mb-7">
                Top up your mobile in seconds with a secure, reliable, and
                easy-to-use platform built for everyday convenience.
              </p>
              <ul className="!list-disc !list-inside space-y-1.5">
                <li className="text-[16px] font-semibold text-user-text">
                  Fast payments
                </li>
                <li className="text-[16px] font-semibold text-user-text">
                  Real-time processing
                </li>
                <li className="text-[16px] font-semibold text-user-text">
                  Transparent pricing
                </li>
              </ul>
              <div className="mt-7">
                <Link
                  href="/dashboard/virtual-card"
                  className="group primary-button !px-[30px]"
                >
                  <span className="primary-button-hover-effect"></span>
                  <span className="primary-button-text">Recharge Now</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div>
        <div className="absolute top-1/2 -translate-y-1/2 rtl:right-0 ltr:left-0 z-[1] mt-[-20px] lg:block hidden">
          <Image
            src={topUpAboutImageBg}
            alt="top-up-about"
            width={800}
            height={800}
            className="w-full h-[150px] 2xl:h-[225px] 3xl:h-[369px] rtl:scale-[-1]"
          />
        </div>
        <div className="absolute top-0 rtl:left-0 ltr:right-0 z-[1] lg:block hidden">
          <Image
            src={topUpAboutElementOne}
            alt="top-up-about"
            width={800}
            height={800}
            className="w-[258px] h-[300px]"
          />
        </div>
        <div className="absolute bottom-0 rtl:left-0 ltr:right-0 z-[1] lg:block hidden">
          <Image
            src={topUpAboutElementTwo}
            alt="top-up-about"
            width={800}
            height={800}
            className="w-[150px] h-[305px] rtl:scale-[-1] rtl:rotate-[283deg]"
          />
        </div>
      </div>
    </div>
  );
};

export default TopUpAbout;
