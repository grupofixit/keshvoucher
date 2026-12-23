"use client";

import errorImg from "@/assets/error-img/page-not-found-img.png";
import Image from "next/image";
import { useEffect } from "react";

export default function GlobalError({ error, reset }) {
  useEffect(() => {
    console.error("Global app error:", error);
  }, [error]);

  return (
    <html>
      <body>
        <div className="min-h-screen flex items-center justify-center bg-gray-50">
          <div className="max-w-[1015px] mx-auto text-center px-4 relative">
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full">
              <div className="mb-[200px] sm:mb-[150px] md:mb-[250px]">
                <h2 className="text-[42px] md:text-[56px] font-bold text-merchant-text">
                  Something went wrong
                </h2>
                <p className="text-[18px] md:text-[22px] font-semibold text-merchant-paragraph mb-4">
                  A critical error occurred. Please try again.
                </p>
                <div className="flex items-center justify-center gap-3 flex-wrap">
                  <button
                    onClick={() => reset()}
                    className="px-5 h-[42px] rounded-[10px] bg-merchant-primary text-white font-semibold"
                    type="button"
                  >
                    Try again
                  </button>
                </div>
              </div>
            </div>

            <div className="w-full h-auto">
              <Image
                src={errorImg}
                alt="error"
                width={1000}
                height={1000}
                className="w-full h-auto"
                priority
              />
            </div>
          </div>
        </div>
      </body>
    </html>
  );
}
