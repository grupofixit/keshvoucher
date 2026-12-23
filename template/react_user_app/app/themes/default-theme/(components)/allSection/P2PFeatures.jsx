import Image from "next/image";
import Link from "next/link";

const P2PFeatures = ({ features, data }) => {
  return (
    <div className="section_space_py">
      <div className="custom-container mx-auto">
        <div className="p-4 border border-[rgba(45,45,45,0.10)] rounded-[32px]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7.5">
            <div className="lg:col-span-4 h-full">
              <div className="bg-[#F5F7F9] p-[20px] sm:p-[30px] xl:p-[40px] rounded-[16px] h-full">
                <h2 className="title-design mb-5 lg:mb-14">
                  {data?.features_title}
                </h2>
                <div>
                  <Link
                    href={data?.features_button_url}
                    target={
                      data?.features_button_target === "_self"
                        ? "_self"
                        : "_blank"
                    }
                    className="group primary-button !px-[30px]"
                  >
                    <span className="primary-button-hover-effect"></span>
                    <span className="primary-button-text">
                      {data?.features_button_label}
                    </span>
                  </Link>
                </div>
              </div>
            </div>
            <div className="lg:col-span-8 h-full">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-7.5">
                {features?.map((item, index) => (
                  <div key={index} className="flex items-center gap-6">
                    <div className="w-[50px] sm:w-[64px] h-[50px] sm:h-[64px] shrink-0">
                      <Image
                        src={item?.icon}
                        alt={item?.title}
                        width={64}
                        height={64}
                        className="w-full h-full object-cover rounded-[8px]"
                      />
                    </div>

                    <div>
                      <h3 className="text-[14px] font-bold text-user-text mb-1">
                        {item?.title}
                      </h3>
                      <p className="text-[14px] font-medium text-user-paragraph">
                        {item?.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default P2PFeatures;
