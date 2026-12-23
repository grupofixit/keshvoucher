const GiftCardCardDetailsSkeleton = () => {
  return (
    <div className="border border-[rgba(45,45,45,0.10)] rounded-[22px] p-4 sm:p-5 bg-[#F5F7F9]">
      <div className="max-w-[283px] mx-auto animate-pulse">
        {/* Image Skeleton */}
        <div className="h-[168px] sm:h-[180px] w-full rounded-[12px] bg-gray-300" />
      </div>

      <div className="mt-7.5 space-y-3 animate-pulse">
        {/* Title */}
        <div className="h-4 w-40 bg-gray-300 rounded" />

        {/* Paragraph lines */}
        <div className="h-3 w-full bg-gray-200 rounded" />
        <div className="h-3 w-[95%] bg-gray-200 rounded" />
        <div className="h-3 w-[90%] bg-gray-200 rounded" />
        <div className="h-3 w-[85%] bg-gray-200 rounded" />
      </div>
    </div>
  );
};

export default GiftCardCardDetailsSkeleton;
