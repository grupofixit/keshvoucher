import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { notFound } from "next/navigation";
import AboutPage from "../(components)/allPage/AboutPage";
import AgentPage from "../(components)/allPage/AgentPage";
import ApiDocumentation from "../(components)/allPage/ApiDocumentation";
import BillPaymentPage from "../(components)/allPage/BillPaymentPage";
import BlogsPage from "../(components)/allPage/BlogsPage";
import ContactPage from "../(components)/allPage/ContactPage";
import CustomPage from "../(components)/allPage/CustomPage";
import GiftCardPage from "../(components)/allPage/GiftCardPage";
import HowItWorksPage from "../(components)/allPage/HowItWorksPage";
import MerchantPage from "../(components)/allPage/MerchantPage";
import P2PTradingPage from "../(components)/allPage/P2PTradingPage";
import ServicesPage from "../(components)/allPage/ServicesPage";
import VirtualCardPage from "../(components)/allPage/VirtualCardPage";

const network = new NetworkService();

// Map slugs to components
const pageComponents = {
  about: AboutPage,
  contact: ContactPage,
  agent: AgentPage,
  merchant: MerchantPage,
  blog: BlogsPage,
  "virtual-cards": VirtualCardPage,
  "bill-payment": BillPaymentPage,
  "how-it-works": HowItWorksPage,
  "api-documentation": ApiDocumentation,
  "gift-cards": GiftCardPage,
  "p2p-trading": P2PTradingPage,
};

// Shared function to fetch page data
async function fetchPageData(slug) {
  try {
    const res = await network.globalGet(ApiPath.pageData(slug));
    if (!res?.data?.status || !res?.data?.data?.page) {
      return null;
    }
    return res.data.data;
  } catch (error) {
    console.error("Error fetching page data:", error);
    return null;
  }
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const pageData = await fetchPageData(slug);

  if (!pageData?.page?.data) {
    return {
      title: slug,
    };
  }

  const meta = pageData.page;
  const title = meta.title ?? slug;
  // console.log("title", meta.title);
  const description =
    (meta.meta_description && String(meta.meta_description).trim?.()) || "";

  const base = {
    title,
    description,
    keywords: (meta.meta_keywords && String(meta.meta_keywords).trim()) || "",
    openGraph: {
      title,
      description,
      type: "website",
    },
  };

  if (meta.favicon && typeof meta.favicon === "string") {
    base.icons = {
      icon: {
        url: meta.favicon,
        sizes: "32x32",
        type: "image/png",
      },
    };
  }

  return base;
}

export default async function Page({ params, searchParams }) {
  const { slug } = await params;
  const pageData = await fetchPageData(slug);

  if (!pageData) {
    return notFound();
  }

  // console.log("pageData", pageData);

  // Custom Page will serve, new page and privacy, terms page.
  const PageComponent =
    pageComponents[slug] ||
    (pageData?.page?.type === "service" ? ServicesPage : CustomPage);

  return <PageComponent pageData={pageData} searchParams={searchParams} />;
}
