"use client";
import { useSearchParams } from "next/navigation";
import ForgetPasswordOtp from "./ForgetPasswordOtp";

const ForgetPasswordOtpWrapper = () => {
  const searchParams = useSearchParams();
  const encryptedEmail = searchParams.get("email");

  return <ForgetPasswordOtp encryptedEmail={encryptedEmail} />;
};

export default ForgetPasswordOtpWrapper;

