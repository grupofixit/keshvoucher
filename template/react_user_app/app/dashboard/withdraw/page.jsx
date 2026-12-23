import { redirect } from "next/navigation";

export const metadata = {
  title: "Withdraw",
};

const page = () => {
  redirect("/dashboard/withdraw/withdraw-money");
};

export default page;
