// import your icons
export function formatTitle(path) {
  if (!path) return "Dashboard";

  const parts = path.split("/").filter(Boolean);
  const lastSegment = parts[parts.length - 1];

  if (lastSegment === "dashboard") return "Dashboard";

  return lastSegment
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

// calculate min and max amount helper function
export const dynamicDecimals = ({
  currencyCode,
  siteCurrencyCode,
  siteCurrencyDecimals,
  isCrypto,
}) => {
  const dynamicCurrency = currencyCode === siteCurrencyCode;
  // console.log("dynamicCurrency", dynamicCurrency);

  if (dynamicCurrency) {
    // console.log("siteCurrencyDecimals", siteCurrencyDecimals);
    return siteCurrencyDecimals;
  } else {
    // console.log("isCrypto", isCrypto);
    return isCrypto ? 8 : 2;
  }
};

// calculate charge helper function
export const calculateCharge = (gatewayMethod, siteCurrency) => {
  if (!gatewayMethod) return { mainCharge: "", displayChargeType: "" };

  const gatewayCurrency = gatewayMethod?.currency;
  const gatewayCharge = gatewayMethod?.charge;
  const currencyType = gatewayMethod?.currency_type;
  const chargeType = gatewayMethod?.charge_type;

  let mainCharge = "";

  if (
    siteCurrency?.trim().toUpperCase() === gatewayCurrency?.trim().toUpperCase()
  ) {
    mainCharge = Number(gatewayCharge).toFixed(2);
  } else if (currencyType?.toLowerCase() === "crypto") {
    mainCharge = Number(gatewayCharge).toFixed(8);
  } else {
    mainCharge = Number(gatewayCharge).toFixed(2);
  }

  let displayChargeType = chargeType === "percentage" ? "%" : gatewayCurrency;

  return { mainCharge, displayChargeType };
};

// calculate min and max amount helper function
export const calculateMinMaxAmount = (gatewayMethod, siteCurrency) => {
  if (!gatewayMethod) return { minAmount: "", maxAmount: "" };

  const gatewayCurrency = gatewayMethod?.currency;
  const gatewayMinCurrency = gatewayMethod?.minimum_deposit;
  const gatewayMaxCurrency = gatewayMethod?.maximum_deposit;
  const currencyType = gatewayMethod?.currency_type;

  let minAmount = "";
  let maxAmount = "";

  if (
    siteCurrency?.trim().toUpperCase() === gatewayCurrency?.trim().toUpperCase()
  ) {
    minAmount = Number(gatewayMinCurrency).toFixed(2);
    maxAmount = Number(gatewayMaxCurrency).toFixed(2);
  } else if (currencyType?.toLowerCase() === "crypto") {
    minAmount = Number(gatewayMinCurrency).toFixed(8);
    maxAmount = Number(gatewayMaxCurrency).toFixed(8);
  } else {
    minAmount = Number(gatewayMinCurrency).toFixed(2);
    maxAmount = Number(gatewayMaxCurrency).toFixed(2);
  }

  return { minAmount, maxAmount };
};

// get settings value
export const getSettingValue = (settings, key) => {
  if (!settings?.data) return null;
  const found = settings.data.find((item) => item.name === key);
  return found ? found.value : null;
};

//  get settings value (server)
export const getSetting = (list, key) =>
  list?.find((item) => item.name === key)?.value;

//get field status
export const getFieldStatus = (fields, key) => {
  if (!Array.isArray(fields)) return false;
  const found = fields.find((item) => item.key === key);
  return found?.value === "1";
};

//formate date created at
export function CreatedAtFormatDate({ createdAt }) {
  if (!createdAt) return null;
  const date = new Date(createdAt);
  if (isNaN(date)) return null;

  const options = {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  };

  const formatted = new Intl.DateTimeFormat("en-US", options)
    .format(date)
    .replace(",", "");

  return <span>{formatted}</span>;
}

//formate local date
export const formatLocalDate = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

// get user transaction icon
export const getUserTransactionIcon = (type) => {
  switch (type) {
    case "Withdraw":
      return {
        icon: "fi fi-rr-arrow-small-down",
        bg: "bg-[#E1E0FF]",
      };
    case "Bill pay":
      return {
        icon: "fi fi-rr-receipt",
        bg: "bg-[#F8C4FF]",
      };
    case "Cash In":
      return {
        icon: "fi fi-rr-arrow-small-left",
        bg: "bg-[#F5DBAB]",
      };
    case "Credit Card":
      return {
        icon: "fi fi-rr-credit-card",
        bg: "bg-[#E4DDFF]",
      };
    case "Credit":
      return {
        icon: "fi fi-rr-credit-card",
        bg: "bg-[#E4DDFF]",
      };
    case "Cash out":
      return {
        icon: "fi fi-rr-arrow-small-right",
        bg: "bg-[#C5C5FF]",
      };
    case "Receive Money":
      return {
        icon: "fi fi-rr-piggy-bank",
        bg: "bg-[#F2DCAC]",
      };
    case "Send Money":
      return {
        icon: "fi fi-rr-paper-plane",
        bg: "bg-[#FFD4D7]",
      };
    case "Debit Card":
      return {
        icon: "fi fi-rr-cards-blank",
        bg: "bg-[#DCE8C1]",
      };
    case "Debit":
      return {
        icon: "fi fi-rr-cards-blank",
        bg: "bg-[#DCE8C1]",
      };
    case "Deposit":
      return {
        icon: "fi fi-rr-money-bill-simple",
        bg: "bg-[#CCC3FF]",
      };
    case "Manual Deposit":
      return {
        icon: "fi fi-rr-loan",
        bg: "bg-[#F9CAFF]",
      };
    case "Withdraw Auto":
      return {
        icon: "fi fi-rr-bolt",
        bg: "bg-[#BBEDAE]",
      };
    case "Payment":
      return {
        icon: "fi fi-rr-trust-alt",
        bg: "bg-[#A4FFDB]",
      };
    case "Request Money":
      return {
        icon: "fi fi-rr-budget-alt",
        bg: "bg-[#FFDE9C]",
      };
    case "Referral":
      return {
        icon: "fi fi-rr-referral",
        bg: "bg-[#D2FFFF]",
      };
    case "Refund":
      return {
        icon: "fi fi-rr-refund",
        bg: "bg-[#FFC2A8]",
      };
    case "Exchange":
      return {
        icon: "fi fi-rr-exchange",
        bg: "bg-[#B0FBE5]",
      };
    case "Signup Bonus":
      return {
        icon: "fi fi-rr-bonus-alt",
        bg: "bg-[#B7E9FE]",
      };
    case "Gift Card":
      return {
        icon: "fi fi-rr-basket-shopping-simple",
        bg: "bg-[#DDD]",
      };
    case "Gift Redeemed":
      return {
        icon: "fi fi-rr-box-heart",
        bg: "bg-[#E4DAFF]",
      };
    case "Cash Received":
      return {
        icon: "fi fi-rr-wallet",
        bg: "bg-[#BFEFDF]",
      };
    case "Cash Out Commission":
      return {
        icon: "fi fi-rr-arrow-small-right",
        bg: "bg-[#FFE7CE]",
      };
    case "Cash In Commission":
      return {
        icon: "fi fi-rr-arrow-small-left",
        bg: "bg-[#DBE5FF]",
      };
    default:
      return {
        icon: "fi fi-rr-bank",
        bg: "bg-[#DBE5FF]",
      };
  }
};

// export const getStatStyle = (type) => {
//   switch (type) {
//     case "total-deposits":
//       return {
//         bg: "bg-[rgba(255,215,251,0.30)]",
//         iconBg: "bg-[rgba(117,69,255,0.10)]",
//         icon: totalDeposits,
//       };
//     case "total-wallets":
//       return {
//         bg: "bg-[rgba(189,255,255,0.30)]",
//         iconBg: "bg-[rgba(117,69,255,0.10)]",
//         icon: totalWallets,
//       };
//     case "total-cashouts":
//       return {
//         bg: "bg-[rgba(223,224,255,0.30)]",
//         iconBg: "bg-[rgba(117,69,255,0.10)]",
//         icon: totalCashouts,
//       };
//     case "total-withdraws":
//       return {
//         bg: "bg-[rgba(255,233,200,0.30))]",
//         iconBg: "bg-[rgba(117,69,255,0.10)]",
//         icon: totalWithdraws,
//       };
//     case "total-payments":
//       return {
//         bg: "bg-[rgba(255,225,216,0.30)]",
//         iconBg: "bg-[rgba(117,69,255,0.10)]",
//         icon: totalPayments,
//       };
//     case "total-transfers":
//       return {
//         bg: "bg-[rgba(228,228,228,0.30)]",
//         iconBg: "bg-[rgba(117,69,255,0.10)]",
//         icon: totalTransfers,
//       };
//     case "referral-bonus":
//       return {
//         bg: "bg-[rgba(235,215,255,0.30)]",
//         iconBg: "bg-[rgba(117,69,255,0.10)]",
//         icon: referralBonus,
//       };
//     case "total-referrals":
//       return {
//         bg: "bg-[rgba(249,255,183,0.30)]",
//         iconBg: "bg-[rgba(117,69,255,0.10)]",
//         icon: totalReferrals,
//       };
//     case "total-transactions":
//       return {
//         bg: "bg-[rgba(200,255,224,0.30)]",
//         iconBg: "bg-[rgba(117,69,255,0.10)]",
//         icon: totalTransactions,
//       };
//     case "total-tickets":
//       return {
//         bg: "bg-[rgba(187,220,229,0.30)]",
//         iconBg: "bg-[rgba(117,69,255,0.10)]",
//         icon: totalTickets,
//       };
//     default:
//       return {
//         bg: "bg-[rgba(255,255,255,0.30)]",
//         iconBg: "bg-[rgba(117,69,255,0.10)]",
//         icon: totalDeposits,
//       };
//   }
// };
