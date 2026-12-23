"use client";
import dynamic from "next/dynamic";

const RegisterVerifyEmail = dynamic(
  () => import("@/components/auth/Register/RegisterVerifyEmail"),
  { ssr: false }
);

const page = () => {
  return (
    <>
      <title>Register - OTP Verification</title>
      <meta name="description" content="Create your account" />
      <RegisterVerifyEmail />
    </>
  );
};

export default page;
