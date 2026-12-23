"use client";
import dynamic from "next/dynamic";

const AddMoney = dynamic(
  () =>
    import("@/components/dashboard/allDashboardComponent/AddMoney/AddMoney"),
  { ssr: false },
);
const AddMoneyClient = () => {
  return (
    <div>
      <AddMoney />
    </div>
  );
};

export default AddMoneyClient;
