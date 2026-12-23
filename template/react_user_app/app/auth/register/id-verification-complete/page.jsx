"use client";
import dynamic from "next/dynamic";

const IdVerificationComplete = dynamic(
  () => import("@/components/auth/Register/IdVerificationComplete"),
  { ssr: false }
);

const page = () => {
  return (
    <>
      <title>Register - ID Verification Complete</title>
      <meta name="description" content="Create your account" />
      <IdVerificationComplete />
    </>
  );
};

export default page;
