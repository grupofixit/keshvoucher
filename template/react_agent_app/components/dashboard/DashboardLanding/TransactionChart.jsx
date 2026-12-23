"use client";

import line from "@/assets/dashboard/user/user-line.png";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { formatLocalDate } from "@/utils/utils";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useEffect, useState } from "react";
import Flatpickr from "react-flatpickr";

// Fix 1: Import ReactApexChart dynamically with SSR disabled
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
  const [chartData, setChartData] = useState({});
  const t = useT();

  // Fetch chart data
  const fetchTransactionChart = async () => {
    try {
      setLoading(true);
      const res = await network.get(ApiPath.transactionChart, {
        wallet_id: selectedWallet === "default" ? null : selectedWallet,
        start_date: startDate,
        end_date: endDate,
      });

      if (res.status === "completed") {
        const data = res.data.data;
        setChartData(data);
      }
    } catch (err) {
      console.error("Chart fetch error:", err);
    } finally {
      setLoading(false);
    }
  };

  // Fetch wallets
  const fetchWallets = async () => {
    try {
      const res = await network.get(ApiPath.wallets);
      if (res.status === "completed") {
        setWallets(res?.data?.data?.wallets);
      }
    } catch (err) {
      console.error("Wallet fetch error:", err);
    }
  };

  // Fetch on first load
  useEffect(() => {
    fetchWallets();
  }, []);

  // Fetch when filters change
  useEffect(() => {
    fetchTransactionChart();
  }, [startDate, endDate, selectedWallet]);

  // Chart options
  const options = {
    chart: {
      type: "line",
      toolbar: { show: false },
      zoom: { enabled: false },
    },

    stroke: {
      width: 3,
      curve: "smooth",
    },

    colors: ["#2D6CDF", "#FFC24C", "#FF4F6B"],

    xaxis: {
      categories: chartData.currentMonth || [],
      labels: {
        style: {
          colors: "#0C0310",
          fontSize: "12px",
        },
      },
      axisBorder: { show: false },
      axisTicks: { show: false },
    },

    yaxis: {
      min: chartData.minValue ?? 0,
      max: chartData.maxValue ?? 150,
      labels: {
        formatter: (val) => `${val}.00 USD`,
        style: {
          colors: "#0C0310",
          fontSize: "12px",
        },
      },
    },

    grid: {
      borderColor: "#F3F2F7",
      strokeDashArray: 6,
      yaxis: { lines: { show: true } },
      xaxis: { lines: { show: true } },
    },

    tooltip: {
      custom: function ({ series, dataPointIndex }) {
        let labels = ["Cash Out", "Withdraw", "Cash In"];
        let colors = ["#2D6CDF", "#FFC24C", "#FF4F6B"];

        return `
          <div style="
            background: #fff;
            padding: 10px 12px;
            font-size: 12px;
            font-weight: 600;
            color: #000;
            box-shadow: 0px 3px 10px rgba(0,0,0,0.15);
          ">
            ${labels
              .map(
                (label, i) => `
                <div style="display:flex; align-items:center; margin-bottom:4px;">
                  <span style="
                    width:8px; 
                    height:8px; 
                    border-radius:50%; 
                    background:${colors[i]};
                    margin-right:6px;
                    display:inline-block;
                  "></span>
                  ${label}: ${series[i]?.[dataPointIndex] || 0} USD
                </div>
              `
              )
              .join("")}
          </div>
        `;
      },
    },

    markers: {
      size: 6,
      strokeWidth: 3,
      strokeColors: "#fff",
      hover: { size: 8 },
    },

    legend: {
      show: true,
      horizontalAlign: "center",
      position: "top",
    },
  };

  const series = [
    {
      name: t("sidebarNav.cashOut"),
      data: Object.values(chartData.cashout || {}),
    },
    {
      name: t("sidebarNav.withdraw"),
      data: Object.values(chartData.withdraw || {}),
    },
    {
      name: t("sidebarNav.cashIn"),
      data: Object.values(chartData.cashin || {}),
    },
  ];

  return (
    <div className="bg-white rounded-[8px] p-[20px]">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center">
        <h1 className="text-lg font-bold text-agent-text">
          {t("title.transactionReport")}
        </h1>

        <div className="flex flex-wrap gap-3 mt-3 md:mt-0">
          <select
            className="h-[32px] px-[12px] border border-[rgba(12,3,16,0.16)] rounded-[20px] text-[13px]"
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
              className="h-[32px] border border-[rgba(45,45,45,0.16)] rounded-full
               text-[13px] px-2 text-agent-text focus:outline-none focus:ring-1 focus:ring-transparent focus:border-agent-primary w-full sm:w-max placeholder:text-agent-text"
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

      <div className="line my-[16px]">
        <Image src={line} alt="line" className="w-full h-[2px]" />
      </div>

      <div className="h-[300px] xl:h-[430px]">
        {loading ? (
          <div className="w-full h-full bg-gray-200 rounded-lg animate-pulse"></div>
        ) : (
          <ReactApexChart
            options={options}
            series={series}
            height="100%"
            type="line"
          />
        )}
      </div>
    </div>
  );
};

export default TransactionChart;
