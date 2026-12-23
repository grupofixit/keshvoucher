import aboutImage from "@/assets/landingPage/service/wallet-about.png";
import Image from "next/image";
import Link from "next/link";

const AboutService = () => {
  return (
    <div className="section_space_py bg-[#F5F7F9]">
      <div className="custom-container mx-auto">
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-7.5">
          <div className="xl:col-span-3">
            <div className="mt-0 xl:mt-[80px]">
              <h2 className="title-design mb-4">Built for Modern Payments</h2>
              <p className="text-[16px] font-normal text-user-paragraph">
                Making digital payments simple, fast, and secure.
              </p>
            </div>
          </div>
          <div className="xl:col-span-5">
            <div className="px-0 xl:px-[35px]">
              <div className="h-full xl:h-[376px] 2xl:h-[452px] 3xl:h-[460px] w-full">
                <Image
                  src={aboutImage}
                  alt="about"
                  width={1000}
                  height={1000}
                  className="w-full h-full object-cover rounded-[16px]"
                />
              </div>
            </div>
          </div>
          <div className="xl:col-span-4">
            <div className="mt-0 xl:mt-[80px]">
              <p className="text-[16px] md:text-[18px] font-medium text-[rgba(45,45,45,0.80)] mb-5">
                We provide a powerful digital wallet that lets you send,
                receive, and manage your money with confidence. Our platform is
                designed for speed, security, and everyday convenience.
              </p>
              <ul className="!list-disc !list-inside space-y-2">
                <li className="text-[16px] font-semibold text-user-text">
                  Fast Transactions
                </li>
                <li className="text-[16px] font-semibold text-user-text">
                  Secure Platform
                </li>
                <li className="text-[16px] font-semibold text-user-text">
                  User Friendly
                </li>
                <li className="text-[16px] font-semibold text-user-text">
                  24/7 Access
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

export default AboutService;
