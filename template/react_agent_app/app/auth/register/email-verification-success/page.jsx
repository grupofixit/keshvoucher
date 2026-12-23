"use client";
import dynamic from "next/dynamic";

const StatusPage = dynamic(
  () => import("@/components/auth/Register/StatusPage"),
  { ssr: false }
);

const page = () => {
  return <StatusPage />;
};

export default page;
