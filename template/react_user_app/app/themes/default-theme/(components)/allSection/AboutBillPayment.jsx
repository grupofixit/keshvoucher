import Image from "next/image";
import Link from "next/link";

const AboutBillPayment = ({ data }) => {
  return (
    <div className="bg-[#F5F7F9] pt-[30px] pb-0 lg:pb-[30px] xl:pb-0">
      <div className="custom-container mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-7.5">
          <div className="pt-0 2xl:pt-[50px]">
            <h2 className="title-design mb-4 w-[70%]">{data?.about_title}</h2>
            <div
              className="inner-html-box"
              dangerouslySetInnerHTML={{
                __html: data?.about_description,
              }}
            />
            <div className="mt-7">
              <Link
                href={data?.about_button_url}
                className="group primary-button !px-[30px]"
                target={
                  data?.about_button_target === "_self" ? "_self" : "_blank"
                }
              >
                <span className="primary-button-hover-effect"></span>
                <span className="primary-button-text">
                  {data?.about_button_label}
                </span>
              </Link>
            </div>
          </div>
          <div>
            <div className="h-full lg:h-[360px] xl:h-[433px] 2xl:h-[500px] 3xl:h-[515px] w-full">
              <Image
                src={data?.about_image}
                alt="about-bill-payment"
                width={800}
                height={800}
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AboutBillPayment;
