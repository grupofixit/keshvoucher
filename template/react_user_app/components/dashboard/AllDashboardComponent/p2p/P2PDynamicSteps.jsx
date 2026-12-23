const P2PDynamicSteps = ({ step, steps }) => {
  return (
    <div className="max-w-[1236px] mx-auto pt-0 xl:pt-7.5">
      <div className="relative flex flex-col xl:flex-row justify-start xl:justify-between items-start xl:items-center">
        <div className="absolute top-[60px] left-0 right-0 h-[2px] bg-user-border 2xl:block hidden"></div>
        <div
          className="absolute top-[60px] rtl:right-0 ltr:left-0 h-[2px] bg-user-primary transition-all duration-300 2xl:block hidden"
          style={{
            width:
              step === 1
                ? "6%"
                : step === 2
                  ? "44.5%"
                  : step === 3
                    ? "100%"
                    : "0%",
          }}
        ></div>

        {steps.map((label, index) => {
          const stepNumber = index + 1;
          const isActive = step === stepNumber;
          const isCompleted = step > stepNumber;

          return (
            <div
              key={index}
              className="relative flex flex-col items-center z-10"
            >
              <div
                className={`
                    relative px-4 py-2 rounded-lg mb-[17px] text-sm font-semibold transition-all
                    ${
                      isActive
                        ? "bg-user-primary text-white"
                        : isCompleted
                          ? "bg-user-primary text-white"
                          : "bg-user-border text-user-text"
                    }
                  `}
              >
                {label}
                <div className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-full xl:block hidden">
                  <div
                    style={{
                      width: 0,
                      height: 0,
                      borderLeft: "6px solid transparent",
                      borderRight: "6px solid transparent",
                      borderTop: `6px solid ${
                        isActive || isCompleted
                          ? "var(--color-user-primary)"
                          : "var(--color-user-border)"
                      }`,
                    }}
                  />
                </div>
              </div>
              <div
                className={`
                    w-4 h-4 rounded-full border-2 transition-all xl:block hidden
                    ${
                      isActive || isCompleted
                        ? "bg-user-primary border-user-primary"
                        : "bg-[#999] border-white"
                    }
                  `}
              ></div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default P2PDynamicSteps;
