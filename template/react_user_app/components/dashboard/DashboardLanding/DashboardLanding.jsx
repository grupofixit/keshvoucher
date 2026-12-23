import DashboardTransactionList from "./DashboardTransactionList";
import DashboardWallets from "./DashboardWallets";
import TransactionChart from "./TransactionChart";
import UserCard from "./UserCard";
import UserStats from "./UserStats";

const DashboardLanding = () => {
  return (
    <div className="dashboard-landing grid grid-cols-1 3xl:grid-cols-12 gap-[30px]">
      <div className="col-span-1 3xl:col-span-9">
        <UserCard />
        <UserStats />
        <TransactionChart />
      </div>
      <div className="col-span-1 3xl:col-span-3">
        <DashboardTransactionList />
        <DashboardWallets />
      </div>
    </div>
  );
};

export default DashboardLanding;
