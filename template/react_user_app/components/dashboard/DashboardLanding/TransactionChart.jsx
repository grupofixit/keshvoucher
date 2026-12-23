"use client";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { formatLocalDate } from "@/utils/utils";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import Flatpickr from "react-flatpickr";

const ReactApexChart = dynamic(() => import("react-apexcharts"), {
  ssr: false,
});

const TransactionChart = () => {
  const network = new NetworkService();
  const [loading, setLoading] = useState(true);
  const [wallets, setWallets] = useState([]);
  const [selectedWallet, setSelectedWallet] = useState("default");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const t = useT();

  const [chartConfig, setChartConfig] = useState({
    series: [],
    options: {
      chart: { height: 401, type: "area", toolbar: { show: false } },
      dataLabels: { enabled: false },
      stroke: { curve: "smooth", width: 2 },
      legend: {
        position: "top",
        horizontalAlign: "left",
        markers: { radius: 12 },
        fontSize: "14px",
      },
      colors: ["#6b4eff", "#f871a0", "#06d7f7"],
      fill: {
        type: "gradient",
        gradient: {
          shadeIntensity: 1,
          opacityFrom: 0.3,
          opacityTo: 0.0,
          stops: [0, 100],
        },
      },
      xaxis: { categories: [] },
      tooltip: { x: { show: false } },
      grid: { strokeDashArray: 5, borderColor: "#e5e7eb" },
    },
  });

  // fetch wallets
  const fetchWallets = async () => {
    try {
      const res = await network.get(ApiPath.wallets);
      if (res.status === "completed") {
        setWallets(res.data.data.wallets);
      }
    } catch (err) {
      console.error("Wallet fetch error:", err);
    }
  };

  // fetch chart data
  const fetchChartData = async () => {
    setLoading(true);
    try {
      const res = await network.get(ApiPath.transactionChart, {
        wallet_id: selectedWallet,
        start_date: startDate,
        end_date: endDate,
      });

      if (res.status === "completed") {
        const data = res.data.data;

        setChartConfig({
          series: [
            { name: "Deposit", data: Object.values(data.deposit || {}) },
            { name: "Withdraw", data: Object.values(data.withdraw || {}) },
            { name: "Transfer", data: Object.values(data.transfer || {}) },
          ],
          options: {
            ...chartConfig.options,
            xaxis: {
              categories: Object.keys(data.deposit || {}).map(
                (d) => d.split(" ")[0]
              ),
              labels: { style: { fontSize: "12px" } },
            },
            yaxis: {
              min: data.minValue ?? 0,
              max: data.maxValue ?? 150,
              labels: {
                formatter: (val) => `${val.toFixed(2)} USD`,
                style: { fontSize: "12px" },
              },
            },
          },
        });
      }
    } catch (err) {
      console.error("Chart fetch error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchChartData();
  }, [startDate, endDate, selectedWallet]);

  useEffect(() => {
    fetchWallets();
  }, []);

  return (
    <div className="bg-white rounded-[16px] p-[20px] border border-[rgba(45,45,45,0.16)]">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-4">
        <h1 className="text-lg font-bold text-user-text">
          {t("sidebarNav.transactionReports")}
        </h1>

        <div className="flex flex-wrap gap-3 mt-3 md:mt-0">
          {/* Wallet dropdown */}
          <select
            className="h-[32px] px-[12px] border border-[rgba(45,45,45,0.16)] rounded-[8px] text-[13px] text-user-text focus:border-user-primary focus:ring-user-primary"
            value={selectedWallet}
            onChange={(e) => setSelectedWallet(e.target.value)}
          >
            {wallets.map((wallet) => (
              <option
                key={wallet.id}
                value={wallet.is_default ? "default" : wallet.id}
              >
                {wallet.name}
              </option>
            ))}
          </select>

          <div>
            <Flatpickr
              className="h-[32px] border border-[rgba(45,45,45,0.16)] rounded-[8px] text-[13px] px-2 text-user-text focus:outline-none focus:ring-1 focus:ring-transparent focus:border-user-primary w-full sm:w-max placeholder:text-user-text"
              placeholder={t("placeholder.selectDateRange")}
              options={{
                mode: "range",
                dateFormat: "Y-m-d",
                closeOnSelect: false,
              }}
              onChange={(selectedDates) => {
                if (selectedDates.length === 2) {
                  const [start, end] = selectedDates;
                  setStartDate(formatLocalDate(start));
                  setEndDate(formatLocalDate(end));
                }
              }}
            />
          </div>
        </div>
      </div>

      {/* Chart or skeleton */}
      <div>
        {loading ? (
          <div className="w-full h-[360px] bg-gray-200 rounded-lg animate-pulse"></div>
        ) : (
          <ReactApexChart
            options={chartConfig.options}
            series={chartConfig.series}
            type="area"
            height={401}
          />
        )}
      </div>
    </div>
  );
};

export default TransactionChart;
