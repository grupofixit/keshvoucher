"use client";

import mainWalletBg from "@/assets/dashboard/wallets/main-wallet-bg.png";
import otherWalletBg from "@/assets/dashboard/wallets/other-wallet-bg.png";
import AddWalletModal from "@/components/common/AddWalletModal";
import DeleteConfirmationModal from "@/components/common/DeleteConfirmationModal";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { useSettings } from "@/context/settingsContext";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { dynamicDecimals, getSettingValue } from "@/utils/utils";
import { Icon } from "@iconify/react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";

const MyWallets = () => {
  const networkService = new NetworkService();
  const [walletsCardsData, setWalletsCardsData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [createWalletLoading, setCreateWalletLoading] = useState(false);
  const [deleteWalletLoading, setDeleteWalletLoading] = useState(false);
  const { settings } = useSettings();
  const currencySymbol = getSettingValue(settings, "currency_symbol");
  const siteCurrency = getSettingValue(settings, "site_currency");
  const siteCurrencyDecimals = getSettingValue(
    settings,
    "site_currency_decimals",
  );
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [walletToDelete, setWalletToDelete] = useState(null);
  const [selectedCurrencyId, setSelectedCurrencyId] = useState("");
  const [currencies, setCurrencies] = useState([]);
  const t = useT();

  // fetch wallets
  const fetchWalletsCardsData = async () => {
    try {
      setLoading(true);
      const response = await networkService.get(ApiPath.wallets);
      setWalletsCardsData(response.data.data.wallets);
    } finally {
      setLoading(false);
    }
  };

  // fetch all currency list
  const fetchCurrencyList = async () => {
    try {
      const res = await networkService.globalGet(ApiPath.allCurrency);
      if (res.status === "completed") {
        setCurrencies(res.data.data);
      }
    } finally {
    }
  };

  // add new wallet
  const handleAddWallet = async (selectedCurrencyId) => {
    if (!selectedCurrencyId) return;
    setCreateWalletLoading(true);
    try {
      const res = await networkService.post(ApiPath.wallets, {
        currency_id: selectedCurrencyId,
      });
      if (res.status === "completed") {
        setShowAddModal(false);
        setSelectedCurrencyId("");
        await fetchWalletsCardsData();
        toast.success("Wallet created successfully!");
      }
    } finally {
      setCreateWalletLoading(false);
    }
  };

  // delete wallet
  const handleDeleteWallet = async () => {
    setDeleteWalletLoading(true);
    try {
      const res = await networkService.delete(
        ApiPath.deleteWallet(walletToDelete),
      );

      if (res.status === "completed") {
        setShowDeleteModal(false);
        setWalletToDelete(null);
        fetchWalletsCardsData();
        toast.success(res.data.message);
      }
    } finally {
      setDeleteWalletLoading(false);
    }
  };

  useEffect(() => {
    fetchWalletsCardsData();
    fetchCurrencyList();
  }, []);

  const SkeletonCard = () => (
    <div className="relative w-[100%] sm:w-[248px] md:w-[300px] xl:w-[320px] animate-pulse">
      <div className="h-[190px] rounded-[20px] bg-gray-200 p-[24px]">
        <div className="flex gap-[10px] items-center">
          <div className="w-[36px] h-[36px] rounded-full bg-gray-300"></div>

          <div className="flex flex-col gap-2">
            <div className="h-[14px] w-[100px] bg-gray-300 rounded"></div>
            <div className="h-[12px] w-[60px] bg-gray-300 rounded"></div>
          </div>
        </div>

        <div className="mt-[20px] h-[18px] w-[150px] bg-gray-300 rounded"></div>

        <div className="mt-[30px] flex items-center gap-[10px]">
          <div className="h-[26px] w-[70px] bg-gray-300 rounded-full"></div>
          <div className="h-[26px] w-[80px] bg-gray-300 rounded-full"></div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <div className="flex flex-wrap gap-[20px] xl:gap-[30px]">
        {loading ? (
          <>
            {[1, 2, 3].map((i) => (
              <SkeletonCard key={i} />
            ))}
            <div className="w-[100%] sm:w-[248px] md:w-[300px] xl:w-[320px] min-h-[190px] border border-dashed border-user-input-border rounded-[16px] p-[24px] flex flex-col gap-[10px] items-center justify-center animate-pulse">
              <div className="h-[24px] w-[24px] bg-gray-300 rounded-full"></div>
              <div className="h-[14px] w-[120px] bg-gray-300 rounded"></div>
            </div>
          </>
        ) : (
          <>
            {walletsCardsData?.map((wallet) => (
              <div
                className="relative w-[100%] sm:w-[248px] md:w-[300px] xl:w-[320px]"
                key={wallet.id}
              >
                {!wallet.is_default && (
                  <button
                    className="absolute top-[12px] rtl:left-[12px] ltr:right-[12px] w-[30px] h-[30px] rounded-full bg-user-error flex items-center justify-center cursor-pointer text-white"
                    onClick={() => {
                      setShowDeleteModal(true);
                      setWalletToDelete(wallet.id);
                    }}
                  >
                    <Icon icon="lucide:trash-2" width="16" height="16" />
                  </button>
                )}

                <div
                  className="h-full rounded-[20px] bg-cover bg-center p-[24px] text-white"
                  style={{
                    backgroundImage: `url(${
                      wallet.is_default ? mainWalletBg.src : otherWalletBg.src
                    })`,
                  }}
                >
                  <div className="flex gap-[10px] items-center">
                    {wallet.is_default ? (
                      <div className="main-icon w-[36px] h-[36px] rounded-full bg-white flex items-center justify-center">
                        <p className="text-[20px] font-black text-[#A869FF]">
                          {currencySymbol}
                        </p>
                      </div>
                    ) : (
                      <div className="other-icon w-[36px] h-[36px] rounded-full bg-[rgba(45,45,45,0.20)] flex items-center justify-center">
                        <Image
                          src={wallet.icon}
                          alt="coin icon"
                          height={20}
                          width={20}
                          unoptimized
                          className="w-[20px] h-[20px]"
                        />
                      </div>
                    )}

                    <div>
                      <h4 className="text-[18px] font-bold text-white">
                        {wallet.name}
                      </h4>
                      <p className="text-[14px] font-medium text-white">
                        {wallet.code}
                      </p>
                    </div>
                  </div>
                  <h3 className="mt-[20px] text-[18px] font-medium text-white">
                    {wallet.symbol}{" "}
                    {parseFloat(wallet.balance).toFixed(
                      dynamicDecimals({
                        currencyCode: wallet?.code,
                        siteCurrencyCode: siteCurrency,
                        siteCurrencyDecimals: siteCurrencyDecimals,
                        isCrypto: wallet?.is_crypto,
                      }),
                    )}{" "}
                    {wallet.code}
                  </h3>
                  <div className="mt-[30px] flex items-center gap-[10px]">
                    <Link
                      href={`/dashboard/add-money?wallet=${wallet.code}`}
                      className="h-[26px] inline-flex items-center justify-center text-[12px] text-white font-semibold bg-[rgba(45,45,45,0.25)] px-[16px] rounded-full hover:bg-[rgba(45,45,45,0.70)] transition-all duration-300"
                    >
                      {t("sidebarNav.topUp")}
                    </Link>
                    <Link
                      href={`/dashboard/withdraw/withdraw-money?walletId=${wallet.id}`}
                      className="h-[26px] inline-flex items-center justify-center text-[12px] text-white font-semibold bg-[rgba(45,45,45,0.25)] px-[16px] rounded-full hover:bg-[rgba(45,45,45,0.70)] transition-all duration-300"
                    >
                      {t("sidebarNav.withdraw")}
                    </Link>
                  </div>
                </div>
              </div>
            ))}
            <button
              className="w-[100%] sm:w-[248px] md:w-[300px] xl:w-[320px] min-h-[190px] border border-dashed border-user-input-border rounded-[16px] p-[24px] flex flex-col gap-[10px] items-center justify-center cursor-pointer"
              onClick={() => {
                setShowAddModal(true);
              }}
            >
              <Icon icon="lucide:plus" width="24" height="24" />
              <p className="text-[16px] font-semibold text-user-text">
                {t("buttonText.addNewWallet")}
              </p>
            </button>
          </>
        )}
      </div>

      {/* Wallet Delete Confirmation Modal */}
      <DeleteConfirmationModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        title={t("title.confirmDelete")}
        footer={
          <>
            <button
              onClick={() => setShowDeleteModal(false)}
              className="group primary-button primary-button-xl primary-border w-full"
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">
                {t("buttonText.cancel")}
              </span>
            </button>
            <button
              onClick={handleDeleteWallet}
              className="group primary-button primary-button-xl primary-error-btn w-full"
              disabled={deleteWalletLoading}
            >
              <span className="primary-button-hover-effect primary-button-hover-effect-error"></span>
              <span className="primary-button-text">
                {deleteWalletLoading ? (
                  <div className="flex items-center gap-2">
                    <Spinner />
                    {t("buttonText.deleting")}
                  </div>
                ) : (
                  t("buttonText.delete")
                )}
              </span>
            </button>
          </>
        }
      >
        <p className="text-center">{t("title.areYouSureToDelete")}</p>
      </DeleteConfirmationModal>

      {/* Add Wallet Modal */}
      <AddWalletModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        title={t("title.createNewWallet")}
        footer={
          <>
            <button
              onClick={() => handleAddWallet(selectedCurrencyId)}
              className="group primary-button primary-button-xl w-full"
              disabled={createWalletLoading}
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">
                {createWalletLoading ? (
                  <div className="flex items-center gap-2">
                    <Spinner />
                    {t("buttonText.creating")}
                  </div>
                ) : (
                  t("buttonText.create")
                )}
              </span>
            </button>
          </>
        }
      >
        <div>
          <label className="block text-user-text text-sm font-bold mb-2">
            {t("label.currency")} <span className="text-user-error">*</span>
          </label>

          <Select
            onValueChange={(value) => setSelectedCurrencyId(value)}
            value={selectedCurrencyId || ""}
          >
            <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px] text-user-text focus:outline-none focus:shadow-outline">
              <SelectValue placeholder={t("placeholder.selectCurrency")} />
            </SelectTrigger>

            <SelectContent className="rounded-[16px]">
              <SelectGroup>
                <SelectLabel>
                  {t("placeholder.availableCurrencies")}
                </SelectLabel>
                {currencies
                  ?.filter(
                    (currency) =>
                      !walletsCardsData?.some(
                        (wallet) => wallet.code === currency.code,
                      ),
                  )
                  .map((currency) => (
                    <SelectItem
                      key={currency.id}
                      value={currency.id.toString()}
                    >
                      {currency.name}
                    </SelectItem>
                  ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
      </AddWalletModal>
    </>
  );
};

export default MyWallets;
