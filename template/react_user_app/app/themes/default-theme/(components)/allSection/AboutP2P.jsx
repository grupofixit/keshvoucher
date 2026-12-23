import Image from "next/image";
import Link from "next/link";

const AboutP2P = ({ data }) => {
  return (
    <div className="section_space_pT bg-[#F5F7F9]">
      <div className="custom-container mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7.5">
          <div className="lg:col-span-7">
            <h2 className="title-design mb-4 w-full 2xl:w-[65%]">
              {data?.about_title}
            </h2>
            <div
              className="inner-html-box"
              dangerouslySetInnerHTML={{
                __html: data?.about_description,
              }}
            />
            <div className="mt-7">
              <Link
                href={data?.about_button_url}
                target={
                  data?.about_button_target === "_self" ? "_self" : "_blank"
                }
                className="group primary-button !px-[30px]"
              >
                <span className="primary-button-hover-effect"></span>
                <span className="primary-button-text">
                  {data?.about_button_label}
                </span>
              </Link>
            </div>
          </div>
          <div className="lg:col-span-5">
            <div className="h-[280px] sm:h-[420px] xl:h-[480px] w-full">
              <Image
                src={data?.about_image}
                alt="about-p2p"
                width={800}
                height={800}
                className="w-full h-full object-cover rounded-t-[20px] sm:rounded-t-[50px]"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AboutP2P;
