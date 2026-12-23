import Image from "next/image";
import Link from "next/link";

const MerchantFeatures = ({ features, data }) => {
  return (
    <div className="section_space_py">
      <div className="custom-container mx-auto">
        <div className="flex gap-5 flex-col md:flex-row items-start md:items-center justify-between title_mb">
          <div className="w-full md:w-1/2">
            <h2 className="title-design mb-4">{data?.section_title}</h2>
            <p className="paragraph-design">{data?.section_subtitle}</p>
          </div>
          <div className="w-full md:w-1/2 flex justify-start md:justify-end">
            <Link href={data?.button_url} className="group primary-button">
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">{data?.button_label}</span>
            </Link>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-7.5 merchant-feature-cards">
          {features.map((feature, index) => (
            <div
              key={index}
              className="merchant-feature-card p-6 2xl:p-7.5 border border-[rgba(45,45,45,0.10)] rounded-[12px] flex flex-col items-center"
            >
              <div className="merchant-feature-icon w-[60px] h-[60px] mb-5 rounded-full flex justify-center items-center">
                <Image
                  src={feature.icon}
                  alt="agent"
                  width={100}
                  height={100}
                  unoptimized
                  className="w-[32px] h-[32px]"
                />
              </div>
              <h3 className="heading-design text-center mb-5">
                {feature.title}
              </h3>
              <p className="paragraph-design text-center">
                {feature.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default MerchantFeatures;
