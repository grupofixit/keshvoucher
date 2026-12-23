"use client";
import dynamic from "next/dynamic";

const IdVerificationChoose = dynamic(
  () => import("@/components/auth/Register/IdVerificationChoose"),
  { ssr: false }
);

const page = () => {
  return (
    <>
      <title>Register - ID Verification Choose</title>
      <meta name="description" content="Create your account" />
      <IdVerificationChoose />
    </>
  );
};

export default page;
