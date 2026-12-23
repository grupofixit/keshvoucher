import agentTitleBg from "@/assets/landingPage/agent/agent-title-bg.png";
import Image from "next/image";
import Link from "next/link";

const AgentFeatures = ({ agentFeatures, data }) => {
  // console.log(data.button_url);

  return (
    <div className="section_space_py">
      <div className="custom-container mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-7.5 items-center">
          <div className="me-0 xl:me-[70px]">
            <div
              className="bg-cover bg-no-repeat w-full h-full rounded-[12px] border border-[rgba(45,45,45,0.10)] p-5 xl:p-7.5 "
              style={{ backgroundImage: `url(${agentTitleBg.src})` }}
            >
              <h2 className="title-design mb-4">{data?.section_title}</h2>
              <p className="paragraph-design">{data?.section_subtitle}</p>
              <div className="mt-[20px] md:mt-[40px]">
                <Link href={data?.button_url} className="group primary-button">
                  <span className="primary-button-hover-effect"></span>
                  <span className="primary-button-text">
                    {data?.widget_button_label}
                  </span>
                </Link>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-7.5">
            {agentFeatures.map((feature, index) => (
              <div
                key={index}
                className="px-5 xl:px-7.5 py-6 xl:py-10 border border-[rgba(45,45,45,0.10)] rounded-[12px]"
              >
                <div className="w-[40px] h-[40px] mb-5">
                  <Image
                    src={feature.icon}
                    alt="agent"
                    width={100}
                    height={100}
                    unoptimized
                    className="w-full h-full object-cover"
                  />
                </div>
                <h3 className="heading-design mb-5">{feature.title}</h3>
                <p className="paragraph-design">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AgentFeatures;
