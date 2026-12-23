"use client";
import dynamic from "next/dynamic";

const StatusPage = dynamic(
  () => import("@/components/auth/Register/StatusPage"),
  { ssr: false }
);

const page = () => {
  return (
    <>
      <title>Register - Email Verification Success</title>
      <meta name="description" content="Create your account" />
      <StatusPage />
    </>
  );
};

export default page;
