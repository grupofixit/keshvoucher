import userAppBg from "@/assets/landingPage/user/user-app-bg.png";
import Image from "next/image";
import Link from "next/link";
const UserMobileApp = ({ data }) => {
  // console.log("home", data);

  return (
    <div
      className="bg-cover bg-no-repeat w-full h-full mt-0 lg:mt-[104px] xl:mt-[180px] py-6 sm:py-10 md:py-14 lg:py-[140px]"
      style={{ backgroundImage: `url(${userAppBg.src})` }}
    >
      <div className="custom-container mx-auto relative">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h2 className="title-design !text-white mb-4">{data?.title}</h2>
            <p className="text-[16px] font-normal text-[rgba(255,255,255,0.80)] mb-6">
              {data?.subtitle}
            </p>
            <div className="flex sm:flex-row flex-col gap-4 mt-5 lg:mt-10">
              <Link href={data?.app_store_link} target="_blank">
                <Image
                  src={data?.app_store_image}
                  alt="agent-mobile-app"
                  width={1000}
                  height={1000}
                  className="w-[100px] sm:w-full h-[29px] sm:h-[40px] object-cover"
                />
              </Link>
              <Link href={data?.play_store_link} target="_blank">
                <Image
                  src={data?.play_store_image}
                  alt="agent-mobile-app"
                  width={1000}
                  height={1000}
                  className="w-[100px] sm:w-full h-[29px] sm:h-[40px] object-cover"
                />
              </Link>
            </div>
          </div>
          <div className="lg:col-span-5 mt-7.5 lg:mt-0 flex justify-center">
            <div className="lg:absolute lg:bottom-[-140px] lg:rtl:left-0 lg:ltr:right-0">
              <Image
                src={data?.image}
                alt="user-app"
                width={1000}
                height={1000}
                className="w-full sm:w-[454px] xl:w-[522px] h-full sm:h-[547px] xl:h-[660px] object-cover"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default UserMobileApp;
