import TwoFaVerificationPage from "@/components/auth/TwoFaVerificationPage";

export const metadata = {
  title: "Login - 2FA Verification",
  description: "Sign in to your account",
};

const page = () => {
  return (
    <>
      <TwoFaVerificationPage />
    </>
  );
};

export default page;
