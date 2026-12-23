"use client";

import { Icon } from "@iconify/react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function BackButton() {
  const router = useRouter();

  return (
    <button
      type="button"
      onClick={() => router.back()}
      className="flex items-center gap-2 text-base text-semibold text-user-text hover:text-user-primary"
    >
      <Icon
        icon="lucide:arrow-left"
        width="18"
        height="18"
        className="rtl:rotate-180"
      />
      Back
    </button>
  );
}

export function ShareButtons() {
  const pathname = usePathname();
  const [currentPageUrl, setCurrentPageUrl] = useState("");

  useEffect(() => {
    setCurrentPageUrl(`${window.location.origin}${pathname}`);
  }, [pathname]);

  const openShare = (url) => {
    window.open(url, "_blank", "noopener,noreferrer");
  };

  if (!currentPageUrl) return null;

  return (
    <div className="flex items-center gap-[20px]">
      <button
        onClick={() =>
          openShare(
            `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
              currentPageUrl
            )}`
          )
        }
        className="share-link w-[40px] h-[40px] rounded-[8px] bg-[#F5F7F9] group hover:bg-user-primary flex justify-center items-center"
        aria-label="Share on Facebook"
      >
        <Icon
          icon="lucide:facebook"
          width="20"
          height="20"
          className="text-user-text group-hover:text-white"
        />
      </button>

      <button
        onClick={() =>
          openShare(
            `https://x.com/intent/tweet?url=${encodeURIComponent(
              currentPageUrl
            )}`
          )
        }
        className="share-link w-[40px] h-[40px] rounded-[8px] bg-[#F5F7F9] group hover:bg-user-primary flex justify-center items-center"
        aria-label="Share on Twitter"
      >
        <Icon
          icon="ri:twitter-x-fill"
          width="20"
          height="20"
          className="text-user-text group-hover:text-white"
        />
      </button>

      <button
        onClick={() =>
          openShare(
            `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
              currentPageUrl
            )}`
          )
        }
        className="share-link w-[40px] h-[40px] rounded-[8px] bg-[#F5F7F9] group hover:bg-user-primary flex justify-center items-center"
        aria-label="Share on LinkedIn"
      >
        <Icon
          icon="lucide:linkedin"
          width="20"
          height="20"
          className="text-user-text group-hover:text-white"
        />
      </button>
    </div>
  );
}
