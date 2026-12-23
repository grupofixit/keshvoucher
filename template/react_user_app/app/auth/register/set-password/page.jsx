"use client";
import dynamic from "next/dynamic";

const RegisterPassword = dynamic(
  () => import("@/components/auth/Register/RegisterPassword"),
  { ssr: false }
);

const page = () => {
  return (
    <>
      <title>Register - Set Password</title>
      <meta name="description" content="Create your account" />
      <RegisterPassword />
    </>
  );
};

export default page;
