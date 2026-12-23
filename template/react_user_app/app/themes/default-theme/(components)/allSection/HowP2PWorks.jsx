const HowP2PWorks = ({ contents, data }) => {
  return (
    <div className="section_space_py bg-[rgba(116,69,255,0.04)]">
      <div className="custom-container mx-auto">
        <h2 className="title-design text-center title_mb">
          {data?.howitworks_title}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-7.5">
          {contents?.map((step, index) => (
            <div key={index} className="relative howP2PWorksCard">
              <div className="flex flex-col items-center relative z-[2]">
                <div className="bg-[#658BFF] h-[40px] lg:h-[52px] w-[40px] lg:w-[52px] flex justify-center items-center rounded-full mb-4 lg:mb-14">
                  <h2 className="text-white text-[16px] lg:text-[22px] font-bold">
                    {index + 1}
                  </h2>
                </div>

                <div className="flex flex-col items-center">
                  <h3 className="text-[18px] font-bold text-user-text text-center mb-3 lg:mb-4">
                    {step?.title}
                  </h3>
                  <p className="text-[14px] font-medium text-user-paragraph text-center w-full sm:w-[70%]">
                    {step?.description}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default HowP2PWorks;
