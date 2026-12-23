import TransactionHistory from "@/components/dashboard/AllDashboardComponent/TransactionHistory/TransactionHistory";

export const metadata = {
  title: "Transaction History",
};

const page = () => {
  return (
    <>
      <TransactionHistory />
    </>
  );
};

export default page;
