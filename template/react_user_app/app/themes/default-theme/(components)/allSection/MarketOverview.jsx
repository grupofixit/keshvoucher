import coinImg from "@/assets/landingPage/icon/coin-img.png";
import { Icon } from "@iconify/react";
import Image from "next/image";
import TitleMiddle from "../shared/TitleMiddle";

const MarketOverview = () => {
  return (
    <div className="market-overview section_space_py">
      <TitleMiddle
        title="Market"
        highlightTitle="Overview"
        subTitle="Key metrics for top digital assets including price, market cap, and trading volume."
        width="max-w-[444px]"
      />
      <div className="custom-container mx-auto">
        <div className="max-w-full overflow-x-auto">
          <div className="common-table common-table-2 min-w-[1020px] border border-[rgba(45,45,45,0.10)] rounded-[10px]">
            <div className="full-table">
              <table className="w-full whitespace-nowrap">
                <thead className="table-head">
                  <tr className="table-head-tr">
                    <th className="table-th table-th-first-home">#</th>
                    <th className="table-th">NAME</th>
                    <th className="table-th">PRICE</th>
                    <th className="table-th">24h %</th>
                    <th className="table-th">MARKETCAP</th>
                    <th className="table-th">CHARGE</th>
                    <th className="table-th table-th-last-home">
                      CIRCULATING SUPPLY
                    </th>
                  </tr>
                </thead>

                <tbody className="table-body">
                  <tr className="table-body-tr last:!border-0">
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-text font-semibold">
                        1
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex items-center gap-2.5">
                        <div>
                          <Image
                            src={coinImg}
                            alt="coin"
                            width={100}
                            height={100}
                            className="w-[30px] h-[30px] rounded-full"
                          />
                        </div>
                        <div>
                          <p className="text-[14px] text-user-text font-bold">
                            Bitcoin{" "}
                            <span className="text-user-paragraph">(BTC)</span>
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-paragraph font-semibold">
                        $115,039.00
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex items-center gap-2">
                        <span>
                          <Icon
                            icon="lucide:arrow-up"
                            width="20"
                            height="20"
                            className="text-user-success"
                          />
                        </span>
                        <span className="text-[13px] text-user-text font-semibold">
                          3.49%
                        </span>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-paragraph font-semibold">
                        $2,292,844,321,751.00
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex flex-col gap-[5px]">
                        <span className="text-[13px] text-user-text font-semibold">
                          $91,663,262,927.00
                        </span>
                        <span className="text-[13px] text-user-paragraph font-semibold">
                          19,932,790.00
                        </span>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-text font-semibold">
                        19,932,790.00
                      </span>
                    </td>
                  </tr>
                  <tr className="table-body-tr last:!border-0">
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-text font-semibold">
                        1
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex items-center gap-2.5">
                        <div>
                          <Image
                            src={coinImg}
                            alt="coin"
                            width={100}
                            height={100}
                            className="w-[30px] h-[30px] rounded-full"
                          />
                        </div>
                        <div>
                          <p className="text-[14px] text-user-text font-bold">
                            Bitcoin{" "}
                            <span className="text-user-paragraph">(BTC)</span>
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-paragraph font-semibold">
                        $115,039.00
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex items-center gap-2">
                        <span>
                          <Icon
                            icon="lucide:arrow-up"
                            width="20"
                            height="20"
                            className="text-user-success"
                          />
                        </span>
                        <span className="text-[13px] text-user-text font-semibold">
                          3.49%
                        </span>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-paragraph font-semibold">
                        $2,292,844,321,751.00
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex flex-col gap-[5px]">
                        <span className="text-[13px] text-user-text font-semibold">
                          $91,663,262,927.00
                        </span>
                        <span className="text-[13px] text-user-paragraph font-semibold">
                          19,932,790.00
                        </span>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-text font-semibold">
                        19,932,790.00
                      </span>
                    </td>
                  </tr>
                  <tr className="table-body-tr last:!border-0">
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-text font-semibold">
                        1
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex items-center gap-2.5">
                        <div>
                          <Image
                            src={coinImg}
                            alt="coin"
                            width={100}
                            height={100}
                            className="w-[30px] h-[30px] rounded-full"
                          />
                        </div>
                        <div>
                          <p className="text-[14px] text-user-text font-bold">
                            Bitcoin{" "}
                            <span className="text-user-paragraph">(BTC)</span>
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-paragraph font-semibold">
                        $115,039.00
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex items-center gap-2">
                        <span>
                          <Icon
                            icon="lucide:arrow-up"
                            width="20"
                            height="20"
                            className="text-user-success"
                          />
                        </span>
                        <span className="text-[13px] text-user-text font-semibold">
                          3.49%
                        </span>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-paragraph font-semibold">
                        $2,292,844,321,751.00
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex flex-col gap-[5px]">
                        <span className="text-[13px] text-user-text font-semibold">
                          $91,663,262,927.00
                        </span>
                        <span className="text-[13px] text-user-paragraph font-semibold">
                          19,932,790.00
                        </span>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-text font-semibold">
                        19,932,790.00
                      </span>
                    </td>
                  </tr>
                  <tr className="table-body-tr last:!border-0">
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-text font-semibold">
                        1
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex items-center gap-2.5">
                        <div>
                          <Image
                            src={coinImg}
                            alt="coin"
                            width={100}
                            height={100}
                            className="w-[30px] h-[30px] rounded-full"
                          />
                        </div>
                        <div>
                          <p className="text-[14px] text-user-text font-bold">
                            Bitcoin{" "}
                            <span className="text-user-paragraph">(BTC)</span>
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-paragraph font-semibold">
                        $115,039.00
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex items-center gap-2">
                        <span>
                          <Icon
                            icon="lucide:arrow-up"
                            width="20"
                            height="20"
                            className="text-user-success"
                          />
                        </span>
                        <span className="text-[13px] text-user-text font-semibold">
                          3.49%
                        </span>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-paragraph font-semibold">
                        $2,292,844,321,751.00
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex flex-col gap-[5px]">
                        <span className="text-[13px] text-user-text font-semibold">
                          $91,663,262,927.00
                        </span>
                        <span className="text-[13px] text-user-paragraph font-semibold">
                          19,932,790.00
                        </span>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-text font-semibold">
                        19,932,790.00
                      </span>
                    </td>
                  </tr>
                  <tr className="table-body-tr last:!border-0">
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-text font-semibold">
                        1
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex items-center gap-2.5">
                        <div>
                          <Image
                            src={coinImg}
                            alt="coin"
                            width={100}
                            height={100}
                            className="w-[30px] h-[30px] rounded-full"
                          />
                        </div>
                        <div>
                          <p className="text-[14px] text-user-text font-bold">
                            Bitcoin{" "}
                            <span className="text-user-paragraph">(BTC)</span>
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-paragraph font-semibold">
                        $115,039.00
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex items-center gap-2">
                        <span>
                          <Icon
                            icon="lucide:arrow-up"
                            width="20"
                            height="20"
                            className="text-user-success"
                          />
                        </span>
                        <span className="text-[13px] text-user-text font-semibold">
                          3.49%
                        </span>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-paragraph font-semibold">
                        $2,292,844,321,751.00
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex flex-col gap-[5px]">
                        <span className="text-[13px] text-user-text font-semibold">
                          $91,663,262,927.00
                        </span>
                        <span className="text-[13px] text-user-paragraph font-semibold">
                          19,932,790.00
                        </span>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-text font-semibold">
                        19,932,790.00
                      </span>
                    </td>
                  </tr>
                  <tr className="table-body-tr last:!border-0">
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-text font-semibold">
                        1
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex items-center gap-2.5">
                        <div>
                          <Image
                            src={coinImg}
                            alt="coin"
                            width={100}
                            height={100}
                            className="w-[30px] h-[30px] rounded-full"
                          />
                        </div>
                        <div>
                          <p className="text-[14px] text-user-text font-bold">
                            Bitcoin{" "}
                            <span className="text-user-paragraph">(BTC)</span>
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-paragraph font-semibold">
                        $115,039.00
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex items-center gap-2">
                        <span>
                          <Icon
                            icon="lucide:arrow-up"
                            width="20"
                            height="20"
                            className="text-user-success"
                          />
                        </span>
                        <span className="text-[13px] text-user-text font-semibold">
                          3.49%
                        </span>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-paragraph font-semibold">
                        $2,292,844,321,751.00
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex flex-col gap-[5px]">
                        <span className="text-[13px] text-user-text font-semibold">
                          $91,663,262,927.00
                        </span>
                        <span className="text-[13px] text-user-paragraph font-semibold">
                          19,932,790.00
                        </span>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-text font-semibold">
                        19,932,790.00
                      </span>
                    </td>
                  </tr>
                  <tr className="table-body-tr last:!border-0">
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-text font-semibold">
                        1
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex items-center gap-2.5">
                        <div>
                          <Image
                            src={coinImg}
                            alt="coin"
                            width={100}
                            height={100}
                            className="w-[30px] h-[30px] rounded-full"
                          />
                        </div>
                        <div>
                          <p className="text-[14px] text-user-text font-bold">
                            Bitcoin{" "}
                            <span className="text-user-paragraph">(BTC)</span>
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-paragraph font-semibold">
                        $115,039.00
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex items-center gap-2">
                        <span>
                          <Icon
                            icon="lucide:arrow-up"
                            width="20"
                            height="20"
                            className="text-user-success"
                          />
                        </span>
                        <span className="text-[13px] text-user-text font-semibold">
                          3.49%
                        </span>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-paragraph font-semibold">
                        $2,292,844,321,751.00
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex flex-col gap-[5px]">
                        <span className="text-[13px] text-user-text font-semibold">
                          $91,663,262,927.00
                        </span>
                        <span className="text-[13px] text-user-paragraph font-semibold">
                          19,932,790.00
                        </span>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-text font-semibold">
                        19,932,790.00
                      </span>
                    </td>
                  </tr>
                  <tr className="table-body-tr last:!border-0">
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-text font-semibold">
                        1
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex items-center gap-2.5">
                        <div>
                          <Image
                            src={coinImg}
                            alt="coin"
                            width={100}
                            height={100}
                            className="w-[30px] h-[30px] rounded-full"
                          />
                        </div>
                        <div>
                          <p className="text-[14px] text-user-text font-bold">
                            Bitcoin{" "}
                            <span className="text-user-paragraph">(BTC)</span>
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-paragraph font-semibold">
                        $115,039.00
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex items-center gap-2">
                        <span>
                          <Icon
                            icon="lucide:arrow-up"
                            width="20"
                            height="20"
                            className="text-user-success"
                          />
                        </span>
                        <span className="text-[13px] text-user-text font-semibold">
                          3.49%
                        </span>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-paragraph font-semibold">
                        $2,292,844,321,751.00
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex flex-col gap-[5px]">
                        <span className="text-[13px] text-user-text font-semibold">
                          $91,663,262,927.00
                        </span>
                        <span className="text-[13px] text-user-paragraph font-semibold">
                          19,932,790.00
                        </span>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-text font-semibold">
                        19,932,790.00
                      </span>
                    </td>
                  </tr>
                  <tr className="table-body-tr last:!border-0">
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-text font-semibold">
                        1
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex items-center gap-2.5">
                        <div>
                          <Image
                            src={coinImg}
                            alt="coin"
                            width={100}
                            height={100}
                            className="w-[30px] h-[30px] rounded-full"
                          />
                        </div>
                        <div>
                          <p className="text-[14px] text-user-text font-bold">
                            Bitcoin{" "}
                            <span className="text-user-paragraph">(BTC)</span>
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-paragraph font-semibold">
                        $115,039.00
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex items-center gap-2">
                        <span>
                          <Icon
                            icon="lucide:arrow-up"
                            width="20"
                            height="20"
                            className="text-user-success"
                          />
                        </span>
                        <span className="text-[13px] text-user-text font-semibold">
                          3.49%
                        </span>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-paragraph font-semibold">
                        $2,292,844,321,751.00
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex flex-col gap-[5px]">
                        <span className="text-[13px] text-user-text font-semibold">
                          $91,663,262,927.00
                        </span>
                        <span className="text-[13px] text-user-paragraph font-semibold">
                          19,932,790.00
                        </span>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-text font-semibold">
                        19,932,790.00
                      </span>
                    </td>
                  </tr>
                  <tr className="table-body-tr last:!border-0">
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-text font-semibold">
                        1
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex items-center gap-2.5">
                        <div>
                          <Image
                            src={coinImg}
                            alt="coin"
                            width={100}
                            height={100}
                            className="w-[30px] h-[30px] rounded-full"
                          />
                        </div>
                        <div>
                          <p className="text-[14px] text-user-text font-bold">
                            Bitcoin{" "}
                            <span className="text-user-paragraph">(BTC)</span>
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-paragraph font-semibold">
                        $115,039.00
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex items-center gap-2">
                        <span>
                          <Icon
                            icon="lucide:arrow-up"
                            width="20"
                            height="20"
                            className="text-user-success"
                          />
                        </span>
                        <span className="text-[13px] text-user-text font-semibold">
                          3.49%
                        </span>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-paragraph font-semibold">
                        $2,292,844,321,751.00
                      </span>
                    </td>
                    <td className="table-td table-td-2">
                      <div className="flex flex-col gap-[5px]">
                        <span className="text-[13px] text-user-text font-semibold">
                          $91,663,262,927.00
                        </span>
                        <span className="text-[13px] text-user-paragraph font-semibold">
                          19,932,790.00
                        </span>
                      </div>
                    </td>
                    <td className="table-td table-td-2">
                      <span className="text-[13px] text-user-text font-semibold">
                        19,932,790.00
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MarketOverview;
