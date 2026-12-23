import { redirect } from "next/navigation";

export const metadata = {
  title: "Settings",
};

const page = () => {
  redirect("/dashboard/settings/account-settings");
};

export default page;
