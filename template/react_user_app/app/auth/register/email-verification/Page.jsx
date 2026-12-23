import RegisterVerifyEmail from "@/components/auth/Register/RegisterVerifyEmail";

export const metadata = {
  title: "Register - Email Verification",
  description: "Create your account",
};

const Page = () => {
  return (
    <div>
      <RegisterVerifyEmail />
    </div>
  );
};

export default Page;
