import Login from "@/components/auth/Login";

export const metadata = {
  title: "Login",
  description: "Sign in to your account",
};

const page = () => {
  return (
    <>
      <Login />
    </>
  );
};

export default page;
