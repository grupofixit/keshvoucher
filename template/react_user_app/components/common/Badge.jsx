"use client";

const Badge = ({ status }) => {
  if (!status) return null;

  const normalizedStatus = status.toLowerCase();

  // display text
  const formatStatusText = (text) => {
    return text
      .replace(/_/g, " ")
      .replace(/\b\w/g, (char) => char.toUpperCase());
  };

  let badgeClass = "";

  switch (normalizedStatus) {
    case "success":
      badgeClass = "badge-success";
      break;
    case "completed":
      badgeClass = "badge-success";
      break;
    case "paid":
      badgeClass = "badge-success";
      break;
    case "approved":
      badgeClass = "badge-success";
      break;
    case "active":
      badgeClass = "badge-success";
      break;
    case "published":
      badgeClass = "badge-success";
      break;
    case "pending":
      badgeClass = "badge-pending";
      break;
    case "disputed":
      badgeClass = "badge-pending";
      break;
    case "pending_payment":
      badgeClass = "badge-pending";
      break;
    case "failed":
      badgeClass = "badge-error";
      break;
    case "cancelled":
      badgeClass = "badge-error";
      break;
    case "unpaid":
      badgeClass = "badge-error";
      break;
    case "rejected":
      badgeClass = "badge-error";
      break;
    case "expired":
      badgeClass = "badge-error";
      break;
    case "inactive":
      badgeClass = "badge-error";
      break;
    case "draft":
      badgeClass = "badge-error";
      break;
    case "processing":
      badgeClass = "badge-processing";
      break;
    case "open":
      badgeClass = "badge-success";
      break;
    case "closed":
      badgeClass = "badge-error";
      break;
    case "claimed":
      badgeClass = "badge-pending";
      break;
    case "claimable":
      badgeClass = "badge-success";
      break;
    default:
      badgeClass = "badge-default";
      break;
  }

  return (
    <span className={`${badgeClass} badge`}>{formatStatusText(status)}</span>
  );
};

export default Badge;
