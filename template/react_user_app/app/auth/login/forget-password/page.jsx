import ForgetPassword from "@/components/auth/ForgetPassword";

export const metadata = {
  title: "Login - Forget Password",
  description: "Sign in to your account",
};

const page = () => {
  return (
    <div>
      <ForgetPassword />
    </div>
  );
};

export default page;
