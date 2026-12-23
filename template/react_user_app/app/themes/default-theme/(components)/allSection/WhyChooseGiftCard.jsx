import whyChooseGiftCardElement from "@/assets/landingPage/gift-card/element.png";
import whyChooseGiftCardBg from "@/assets/landingPage/gift-card/why-choose-banner.png";
import Image from "next/image";
import Link from "next/link";

const WhyChooseGiftCard = ({ data }) => {
  return (
    <div
      className="bg-cover bg-no-repeat w-full h-full pt-[30px] sm:pt-[50px] md:pt-[60px] lg:pt-[80px] overflow-hidden"
      style={{ backgroundImage: `url(${whyChooseGiftCardBg.src})` }}
    >
      <div className="custom-container mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-7.5">
          <div>
            <h2 className="title-design mb-4 w-full lg:w-[50%]">
              {data?.highlight_title}
            </h2>
            <div>
              <div
                className="inner-html-box"
                dangerouslySetInnerHTML={{
                  __html: data?.highlight_description,
                }}
              />
            </div>
            <div className="mt-10">
              <Link
                href={data?.highlight_button_link}
                className="group primary-button !px-[30px]"
                target={
                  data?.highlight_button_target === "_self" ? "_self" : "_blank"
                }
              >
                <span className="primary-button-hover-effect"></span>
                <span className="primary-button-text">
                  {data?.highlight_button_text}
                </span>
              </Link>
            </div>
          </div>
          <div className="pt-0 lg:pt-[80px] relative">
            <div className="pr-0 sm:pr-[180px]">
              <div className="max-w-[300px] h-auto mx-auto relative z-[2]">
                <Image
                  src={data?.highlight_image}
                  alt="why-choose-gift-card"
                  width={1000}
                  height={1000}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="absolute bottom-[-80px] right-0 z-[1] sm:block hidden">
              <div className="w-[484px] h-auto">
                <Image
                  src={whyChooseGiftCardElement}
                  alt="why-choose-gift-card"
                  width={1000}
                  height={1000}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WhyChooseGiftCard;
