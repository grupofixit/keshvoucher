import RegisterPersonalInfo from "@/components/auth/Register/RegisterPersonalInfo";

export const metadata = {
  title: "Register - Setup Personal Info",
  description: "Create your account",
};

const page = () => {
  return (
    <>
      <RegisterPersonalInfo />
    </>
  );
};

export default page;
