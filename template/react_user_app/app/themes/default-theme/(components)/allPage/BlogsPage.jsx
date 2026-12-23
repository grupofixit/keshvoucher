import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import Blogs from "../allSection/Blogs";
import TextReveal from "../animation/TextReveal";
import PageHeader from "../shared/PageHeader";

const network = new NetworkService();

async function fetchPageData() {
  try {
    const res = await network.globalGet(ApiPath.pageData("blog"));

    return res.data.data;
  } catch (error) {
    console.error("Failed to fetch blogs:", error);
    return null;
  }
}

export async function generateMetadata() {
  const pageData = await fetchPageData();
  return {
    title: pageData?.page?.title,
    description: pageData?.page?.meta_description,
    openGraph: {
      title: pageData?.page?.title,
      description: pageData?.page?.meta_description,
    },
  };
}

export default async function BlogsPage({ searchParams }) {
  const pageData = await fetchPageData();
  const { page } = await searchParams;
  const currentPage = parseInt(page) || 1;
  const perPage = 8;

  let blogs = [];
  let lastPage = 1;
  let total = 0;

  try {
    const res = await network.globalGet(ApiPath.blogs, {
      page: currentPage,
      limit: perPage,
    });

    blogs = res?.data?.blogs || [];
    lastPage = res?.data?.meta?.last_page || 1;
    total = res?.data?.meta?.total || 0;
  } catch (error) {
    console.error("Failed to fetch blogs:", error);
  }

  return (
    <div className="overflow-hidden">
      <TextReveal delay={0.2} duration={1.2} direction="left">
        <PageHeader title={pageData?.page?.name} />
      </TextReveal>

      <Blogs
        isShowTitle={false}
        isHomePage={false}
        blogs={blogs}
        currentPage={currentPage}
        perPage={perPage}
        lastPage={lastPage}
        total={total}
      />
    </div>
  );
}
