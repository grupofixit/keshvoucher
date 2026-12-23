"use client";
import dynamic from "next/dynamic";

const AddMoney = dynamic(
  () =>
    import("@/components/dashboard/AllDashboardComponent/AddMoney/AddMoney"),
  { ssr: false },
);

const AddMoneyClient = () => {
  return (
    <>
      <AddMoney />
    </>
  );
};

export default AddMoneyClient;
