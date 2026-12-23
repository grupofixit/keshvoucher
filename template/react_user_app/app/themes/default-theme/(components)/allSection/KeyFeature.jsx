import Image from "next/image";

const KeyFeature = ({ data }) => {
  const featureColors = [
    {
      border: "border-[rgba(27,183,119,0.30)]",
      bg: "bg-[rgba(27,183,119,0.06)]",
    },
    {
      border: "border-[rgba(49,138,240,0.30)]",
      bg: "bg-[rgba(49,138,240,0.08)]",
    },
    {
      border: "border-[rgba(133,55,236,0.30)]",
      bg: "bg-[rgba(133,55,236,0.08)]",
    },
    {
      border: "border-[rgba(253,185,0,0.30)]",
      bg: "bg-[rgba(253,185,0,0.08)]",
    },
    {
      border: "border-[rgba(255,100,63,0.30)]",
      bg: "bg-[rgba(255,100,63,0.08)]",
    },
    {
      border: "border-[rgba(0,184,212,0.30)]",
      bg: "bg-[rgba(0,184,212,0.08)]",
    },
    {
      border: "border-[rgba(156,39,176,0.30)]",
      bg: "bg-[rgba(156,39,176,0.08)]",
    },
    {
      border: "border-[rgba(255,87,34,0.30)]",
      bg: "bg-[rgba(255,87,34,0.08)]",
    },
    {
      border: "border-[rgba(76,175,80,0.30)]",
      bg: "bg-[rgba(76,175,80,0.08)]",
    },
    {
      border: "border-[rgba(63,81,181,0.30)]",
      bg: "bg-[rgba(63,81,181,0.08)]",
    },
  ];

  return (
    <div className="section_space_py">
      <div className="custom-container mx-auto">
        <h2 className="title-design text-center title_mb">Key Feature</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-5 md:gap-7.5">
          {data?.map((item, index) => {
            const color = featureColors[index % featureColors.length];

            return (
              <div
                key={index}
                className={`p-4 rounded-[16px] border ${color.border} ${color.bg}`}
              >
                <div className="mb-5 lg:mb-12.5">
                  <Image
                    src={item?.icon}
                    alt="icon"
                    width={40}
                    height={40}
                    className="w-[40px] h-[40px]"
                  />
                </div>

                <div>
                  <h4 className="text-[16px] font-bold text-user-text mb-5 lg:mb-12.5">
                    {item?.title}
                  </h4>
                  <p className="text-[14px] font-medium text-user-paragraph">
                    {item?.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default KeyFeature;
