import { redirect } from "next/navigation";

export const metadata = {
  title: "P2P Trading",
};

const page = () => {
  redirect("/dashboard/p2p/p2p-trading");
};

export default page;
