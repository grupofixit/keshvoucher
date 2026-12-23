import TransactionHistory from "@/components/dashboard/allDashboardComponent/TransactionHistory/TransactionHistory";

export const metadata = {
  title: "Transactions",
};

const page = () => {
  return (
    <>
      <TransactionHistory />
    </>
  );
};

export default page;
