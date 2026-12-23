const SkeletonBox = ({ className = "" }) => (
  <div
    className={`animate-pulse bg-gradient-to-r from-[rgba(45,45,45,0.08)] via-[rgba(45,45,45,0.15)] to-[rgba(45,45,45,0.08)] bg-[length:200%_100%] rounded-md ${className}`}
    style={{
      animation: "shimmer 1.6s infinite linear",
    }}
  />
);

const P2PDetailsSkeleton = () => {
  return (
    <>
      <style>{`
        @keyframes shimmer {
          0% { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }
      `}</style>

      <div className="max-w-[1088px] mx-auto">
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-7 2xl:gap-15">
          {/* ── Left Card ── */}
          <div className="border border-user-border rounded-[22px] p-5 sm:p-[30px]">
            {/* Advertiser header */}
            <div className="flex items-start gap-4 mb-7.5">
              {/* Avatar */}
              <SkeletonBox className="h-10 w-10 rounded-full flex-shrink-0" />

              <div className="flex-1">
                {/* Username + badge */}
                <div className="flex items-center gap-1.5 mb-2">
                  <SkeletonBox className="h-4 w-28" />
                  <SkeletonBox className="h-4 w-14 rounded-full" />
                </div>
                {/* Orders / completion */}
                <SkeletonBox className="h-3 w-44" />
              </div>
            </div>

            {/* Stats row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-7.5 mb-7.5">
              {["Available", "Payment Time Limit", "Avg. Release Time"].map(
                (_, i) => (
                  <div
                    key={i}
                    className="relative sm:after:absolute sm:after:top-1/2 sm:after:-translate-1/2 sm:ltr:after:left-[-25%] sm:after:w-[2px] sm:after:h-[22px] sm:after:bg-user-border"
                  >
                    <SkeletonBox className="h-3 w-24 mb-2" />
                    <SkeletonBox className="h-4 w-16" />
                  </div>
                ),
              )}
            </div>

            {/* Advertiser terms */}
            <div>
              <div className="pb-3 border-b border-user-border mb-5">
                <SkeletonBox className="h-5 w-64" />
              </div>
              <div className="space-y-2">
                <SkeletonBox className="h-3 w-full" />
                <SkeletonBox className="h-3 w-[92%]" />
                <SkeletonBox className="h-3 w-[85%]" />
                <SkeletonBox className="h-3 w-[70%]" />
              </div>
            </div>
          </div>

          {/* ── Right Card ── */}
          <div className="border border-user-border rounded-[22px] p-5 sm:p-[30px]">
            {/* Price line */}
            <div className="flex items-center gap-2 mb-7.5">
              <SkeletonBox className="h-5 w-14" />
              <SkeletonBox className="h-5 w-24" />
            </div>

            <div className="space-y-5 sm:space-y-7.5">
              {/* You Pay box */}
              <div className="border border-user-border rounded-[16px] p-4">
                <SkeletonBox className="h-3.5 w-16 mb-3.5" />
                <div className="flex justify-between items-center gap-3">
                  <SkeletonBox className="h-[48px] w-full rounded-lg" />
                  <div className="rtl:border-r ltr:border-l border-user-border rtl:pr-3 ltr:pl-3 rtl:ml-3 ltr:mr-3 flex-shrink-0">
                    <div className="flex gap-2 items-center">
                      <SkeletonBox className="h-4 w-4 rounded-full" />
                      <SkeletonBox className="h-4 w-10" />
                    </div>
                  </div>
                </div>
              </div>

              {/* You Receive box */}
              <div className="border border-user-border rounded-[16px] p-4">
                <SkeletonBox className="h-3.5 w-24 mb-3.5" />
                <div className="flex justify-between items-center">
                  <SkeletonBox className="h-7 w-28" />
                  <div className="rtl:border-r ltr:border-l border-user-border rtl:pr-3 ltr:pl-3 flex-shrink-0">
                    <div className="flex gap-2 items-center">
                      <SkeletonBox className="h-4 w-4 rounded-full" />
                      <SkeletonBox className="h-4 w-10" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Payment Method select */}
              <div>
                <SkeletonBox className="h-3.5 w-32 mb-2" />
                <SkeletonBox className="h-[48px] w-full rounded-[12px]" />
              </div>

              {/* Cancel / Buy Now buttons */}
              <div className="flex flex-row items-center gap-3">
                <SkeletonBox className="h-[48px] w-full rounded-[10px]" />
                <SkeletonBox className="h-[48px] w-full rounded-[10px]" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default P2PDetailsSkeleton;
