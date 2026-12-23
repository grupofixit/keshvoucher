import diamondUserBadgeIcon from "@/assets/dashboard/icon/diamond-user-badge.svg";
import goldUserBadgeIcon from "@/assets/dashboard/icon/gold-user-badge.svg";
import normalUserBadgeIcon from "@/assets/dashboard/icon/normal-user-badge.svg";
import verifiedUserBadgeIcon from "@/assets/dashboard/icon/verified-user-badge.svg";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import Image from "next/image";

const getBadgeIcon = (badgeType) => {
  switch (badgeType) {
    case "normal":
      return normalUserBadgeIcon;
    case "verified":
      return verifiedUserBadgeIcon;
    case "new":
      return normalUserBadgeIcon;
    case "gold":
      return goldUserBadgeIcon;
    case "diamond":
      return diamondUserBadgeIcon;
    default:
      return normalUserBadgeIcon;
  }
};

const getBadgeTooltipText = (badgeType) => {
  switch (badgeType) {
    case "normal":
      return "Normal Trader";
    case "verified":
      return "Verified Trader";
    case "new":
      return "New Trader";
    case "gold":
      return "Gold Trader";
    case "diamond":
      return "Diamond Trader";
    default:
      return "Trader";
  }
};

const UserBadge = ({ badgeType = "new", status }) => {
  const type = status || badgeType;
  const badgeIcon = getBadgeIcon(type);
  const tooltipText = getBadgeTooltipText(type);

  return (
    <div>
      <Tooltip>
        <TooltipTrigger className="cursor-pointer">
          <Image
            src={badgeIcon}
            alt={`${type} user badge`}
            width={20}
            height={20}
            className="w-[20px] h-[20px]"
          />
        </TooltipTrigger>
        <TooltipContent>
          <p>{tooltipText}</p>
        </TooltipContent>
      </Tooltip>
    </div>
  );
};

export default UserBadge;
