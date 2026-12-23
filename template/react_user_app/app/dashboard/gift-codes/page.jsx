import { redirect } from "next/navigation";

export const metadata = {
  title: "Gift Codes",
};

const page = () => {
  redirect("/dashboard/gift-codes/gift-redeem");
};

export default page;
