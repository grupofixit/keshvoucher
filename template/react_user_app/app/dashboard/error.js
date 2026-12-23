"use client";

import { useEffect } from "react";

export default function Error({ error, reset }) {
  useEffect(() => {
    console.error("Dashboard route error:", error);
  }, [error]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="max-w-xl text-center">
        <h2 className="text-2xl font-bold text-user-text mb-2">
          Dashboard error
        </h2>
        <p className="text-user-paragraph mb-4">
          Something failed in this dashboard page.
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className="px-5 h-[42px] rounded-[10px] bg-user-primary text-white font-semibold"
        >
          Try again
        </button>
      </div>
    </div>
  );
}
