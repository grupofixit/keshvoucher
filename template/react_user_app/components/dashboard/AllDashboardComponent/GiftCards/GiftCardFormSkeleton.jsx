const GiftCardFormSkeleton = () => {
  return (
    <div className="border border-[rgba(45,45,45,0.16)] rounded-[22px] p-4 sm:p-7.5">
      <div className="grid grid-cols-12 gap-6 animate-pulse">
        {/* Amount */}
        <div className="col-span-12 space-y-2">
          <div className="h-4 w-24 bg-gray-200 rounded" />
          <div className="flex gap-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-9 w-20 bg-gray-200 rounded-[10px]" />
            ))}
          </div>
        </div>

        {/* Email */}
        <div className="col-span-12 space-y-2">
          <div className="h-4 w-20 bg-gray-200 rounded" />
          <div className="h-12 w-full bg-gray-200 rounded-[16px]" />
        </div>

        {/* Country */}
        <div className="col-span-12 space-y-2">
          <div className="h-4 w-24 bg-gray-200 rounded" />
          <div className="h-12 w-full bg-gray-200 rounded-[16px]" />
        </div>

        {/* Phone */}
        <div className="col-span-12 space-y-2">
          <div className="h-4 w-20 bg-gray-200 rounded" />
          <div className="h-12 w-full bg-gray-200 rounded-[16px]" />
        </div>

        {/* Name */}
        <div className="col-span-12 sm:col-span-6 space-y-2">
          <div className="h-4 w-24 bg-gray-200 rounded" />
          <div className="h-12 w-full bg-gray-200 rounded-[16px]" />
        </div>

        {/* Quantity */}
        <div className="col-span-12 sm:col-span-6 space-y-2">
          <div className="h-4 w-24 bg-gray-200 rounded" />
          <div className="h-12 w-full bg-gray-200 rounded-[16px]" />
        </div>

        {/* Continue Button */}
        <div className="col-span-12">
          <div className="h-12 w-full bg-gray-300 rounded-[16px]" />
        </div>
      </div>
    </div>
  );
};

export default GiftCardFormSkeleton;
