"use client";
import NoDataFound from "@/components/common/NoDataFound";
import Pagination from "@/components/common/Pagination";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

const GiftCards = () => {
  const network = new NetworkService();
  const [giftCards, setGiftCards] = useState([]);
  const [loading, setLoading] = useState(false);
  const [giftCardCategories, setGiftCardCategories] = useState([]);
  const [giftCardCategoryLoading, setGiftCardCategoryLoading] = useState(false);
  const [giftCardsCountries, setGiftCardsCountries] = useState([]);
  const [giftCardsCountriesLoading, setGiftCardsCountriesLoading] =
    useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [countryCode, setCountryCode] = useState("");
  const [countrySearchQuery, setCountrySearchQuery] = useState("");
  const t = useT();

  // Filter countries based on search query
  const filteredCountries = useMemo(() => {
    if (!countrySearchQuery) return giftCardsCountries;

    return giftCardsCountries.filter((country) =>
      country?.name?.toLowerCase().includes(countrySearchQuery.toLowerCase()),
    );
  }, [giftCardsCountries, countrySearchQuery]);

  // fetch gift cards
  const fetchGiftCards = async (page = 1) => {
    try {
      setLoading(true);
      const res = await network.get(ApiPath.giftCards, {
        page: page - 1,
        size: pageSize,
        search: searchQuery || undefined,
        category_id:
          categoryId && categoryId !== "all" ? categoryId : undefined,
        country_code:
          countryCode && countryCode !== "all" ? countryCode : undefined,
      });

      const data = res?.data?.data;
      setGiftCards(data?.content || []);
      setTotalPages(data?.totalPages || 0);
      setTotalElements(data?.totalElements || 0);
      setCurrentPage(page);
    } finally {
      setLoading(false);
    }
  };

  //fetch gift card categories
  const fetchGiftCardCategories = async () => {
    setGiftCardCategoryLoading(true);
    try {
      const res = await network.get(ApiPath.giftCardCategories);
      setGiftCardCategories(res.data.data);
    } finally {
      setGiftCardCategoryLoading(false);
    }
  };

  // fetch gift cards countries
  const fetchGiftCardsCountries = async () => {
    setGiftCardsCountriesLoading(true);
    try {
      const res = await network.get(ApiPath.giftCardsCountries);
      setGiftCardsCountries(res.data.data);
    } finally {
      setGiftCardsCountriesLoading(false);
    }
  };

  // handle page click
  const handlePageClick = (event) => {
    const newPage = event.selected + 1;
    fetchGiftCards(newPage);
  };

  // handle search button click
  const handleSearch = () => {
    setCurrentPage(1);
    fetchGiftCards(1);
  };

  // handle category change
  const handleCategoryChange = (value) => {
    setCategoryId(value);
    setCurrentPage(1);
  };

  // handle country change
  const handleCountryChange = (value) => {
    setCountryCode(value);
    setCurrentPage(1);
  };

  // effects
  useEffect(() => {
    fetchGiftCards(1);
    fetchGiftCardCategories();
    fetchGiftCardsCountries();
  }, []);

  // Fetch when category or country changes
  useEffect(() => {
    if (categoryId || countryCode) {
      fetchGiftCards(1);
    }
  }, [categoryId, countryCode]);

  return (
    <div>
      <div className="border border-[rgba(45,45,45,0.16)] rounded-[20px] p-5">
        <div className="flex flex-wrap justify-between gap-4">
          <div className="filter flex flex-wrap items-center gap-[16px]">
            <div className="w-full sm:w-max">
              <input
                type="text"
                className="user-input"
                placeholder={t("allGiftCards.searchGiftCard")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    handleSearch();
                  }
                }}
              />
            </div>
            <div className="w-full sm:w-max">
              <Select value={countryCode} onValueChange={handleCountryChange}>
                <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px] text-user-text focus:outline-none focus:shadow-outline">
                  <SelectValue placeholder={t("allGiftCards.selectCountry")} />
                </SelectTrigger>
                <SelectContent
                  className="rounded-[16px]"
                  searchable={true}
                  searchPlaceholder={
                    t("allGiftCards.searchCountry") || "Search country..."
                  }
                  searchValue={countrySearchQuery}
                  onSearchChange={setCountrySearchQuery}
                >
                  <SelectGroup>
                    <SelectItem value="all">All</SelectItem>
                    {filteredCountries?.length > 0 ? (
                      filteredCountries.map((country, index) => (
                        <SelectItem key={index} value={country?.isoName}>
                          {country?.name}
                        </SelectItem>
                      ))
                    ) : (
                      <div className="px-3 py-2 text-sm text-muted-foreground">
                        No countries found
                      </div>
                    )}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="w-full sm:w-max">
              <Select value={categoryId} onValueChange={handleCategoryChange}>
                <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px] text-user-text focus:outline-none focus:shadow-outline">
                  <SelectValue placeholder={t("allGiftCards.selectCategory")} />
                </SelectTrigger>
                <SelectContent className="rounded-[16px]">
                  <SelectGroup>
                    <SelectItem value="all">All</SelectItem>
                    {giftCardCategories?.map((category) => (
                      <SelectItem
                        key={category?.id}
                        value={String(category?.id)}
                      >
                        {category?.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="w-full sm:w-max">
              <button
                className="group primary-button primary-button-xl w-full"
                onClick={handleSearch}
              >
                <span className="primary-button-hover-effect"></span>
                <span className="primary-button-text">
                  {t("buttonText.search")}
                </span>
              </button>
            </div>
          </div>
          <div>
            <Link
              href="/dashboard/gift-cards/purchase-history"
              className="group primary-button primary-button-xl w-full"
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">
                {t("allGiftCards.purchaseHistory")}
              </span>
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 gap-6 mt-7.5">
            {[...Array(10)].map((_, i) => (
              <div
                key={i}
                className="rounded-[16px] border border-[rgba(45,45,45,0.1)] p-1"
              >
                <div className="h-[180px] w-full rounded-[12px] bg-gray-200 animate-pulse" />
                <div className="px-3 py-5 space-y-2">
                  <div className="h-[16px] w-3/4 rounded bg-gray-200 animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        ) : giftCards.length === 0 ? (
          <div className="flex items-center justify-center py-20">
            <NoDataFound message="No Gift Cards Found" />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 gap-6 mt-7.5">
            {giftCards.map((card) => (
              <Link
                key={card.productId}
                href={`/dashboard/gift-cards/${card.productId}/gift-card-details`}
                className="rounded-[16px] border border-[rgba(45,45,45,0.16)] p-1 group"
              >
                <div className="h-[180px] w-full rounded-[12px] overflow-hidden">
                  <Image
                    src={card.logoUrls[0]}
                    alt={card.productName}
                    width={500}
                    height={500}
                    className="w-full h-full object-cover group-hover:scale-105 transition-all duration-300"
                  />
                </div>

                <div className="px-3 py-5">
                  <h3 className="text-user-text text-[16px] font-bold group-hover:text-user-primary transition-all duration-300">
                    {card.productName}
                  </h3>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {!loading && totalElements > 0 && (
        <div className="mt-[30px]">
          <Pagination
            lastPage={totalPages}
            handlePageClick={handlePageClick}
            currentPage={currentPage}
            perPage={pageSize}
            total={totalElements}
          />
        </div>
      )}
    </div>
  );
};

export default GiftCards;
