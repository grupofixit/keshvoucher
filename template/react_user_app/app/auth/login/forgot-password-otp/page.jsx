"use client";
import dynamic from "next/dynamic";

const ForgetPasswordOtpWrapper = dynamic(
  () => import("@/components/auth/ForgetPasswordOtpWrapper"),
  { ssr: false }
);

const page = () => {
  return (
    <>
      <title>Login - Forgot Password OTP</title>
      <meta name="description" content="Login to your account" />
      <ForgetPasswordOtpWrapper />
    </>
  );
};

export default page;
