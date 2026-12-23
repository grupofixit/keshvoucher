"use client";

import line from "@/assets/dashboard/user/user-line.png";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { formatLocalDate } from "@/utils/utils";
import Image from "next/image";
import { useEffect, useState } from "react";
import ReactApexChart from "react-apexcharts";
import Flatpickr from "react-flatpickr";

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

      if (res.status === "success" || res.status === "completed") {
        setChartData(res.data.data);
      }
    } finally {
      setLoading(false);
    }
  };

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

  useEffect(() => {
    fetchWallets();
    fetchTransactionChart();
  }, []);

  useEffect(() => {
    fetchTransactionChart();
  }, [startDate, endDate, selectedWallet]);

  const extractValues = (obj) => (!obj ? [] : Object.values(obj));
  const categories = chartData?.withdraw ? Object.keys(chartData.withdraw) : [];

  const series = [
    {
      name: t("sidebarNav.payment"),
      data: extractValues(chartData.payment),
    },
    {
      name: t("sidebarNav.withdraw"),
      data: extractValues(chartData.withdraw),
    },
  ];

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

    colors: ["#2D6CDF", "#FFC24C"],

    xaxis: {
      categories,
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
      labels: {
        formatter: (val) => `${val} USD`,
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
        const labels = [t("sidebarNav.payment"), t("sidebarNav.withdraw")];
        const colors = ["#2D6CDF", "#FFC24C"];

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
      horizontalAlign: "left",
      position: "top",
    },
  };

  return (
    <div className="bg-white rounded-[8px] p-[20px]">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center">
        <h1 className="text-lg font-bold text-merchant-text">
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
              className="h-[32px] border border-[rgba(45,45,45,0.16)] rounded-[8px] text-[13px] px-2 text-merchant-text focus:outline-none focus:ring-1 focus:ring-transparent focus:border-merchant-primary w-full sm:w-max placeholder:text-merchant-text"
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

      <div className="h-[300px] xl:h-[490px]">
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
