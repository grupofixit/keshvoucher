import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import HomePage from "../(components)/allPage/HomePage";
import { cookies } from "next/headers";

const network = new NetworkService();

// Fetch home data
async function fetchData() {
  const cookieStore = await cookies();
  const locale = cookieStore.get("NEXT_LOCALE")?.value || "en";
  try {
    const res = await network.globalGet(ApiPath.homePageData, {
      locale: locale,
    });
    return res.data;
  } catch (error) {
    console.error("Failed to fetch home data:", error);
    return null;
  }
}

// Generate SEO metadata
export async function generateMetadata() {
  const homeData = await fetchData();
  const meta = homeData?.metadata || {};

  return {
    title: meta.title,
    description: meta.description?.trim(),
    keywords: meta.keywords?.trim(),
    icons: {
      icon: {
        url: meta.favicon,
        sizes: "32x32",
        type: "image/png",
      },
    },
    openGraph: {
      title: meta.title,
      description: meta.description?.trim(),
      type: "website",
    },
  };
}

export default async function ThemeOneHome() {
  const homeData = await fetchData();
  const homePageData = homeData?.data || [];
  return <HomePage homePageData={homePageData} />;
}
