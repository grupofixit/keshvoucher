import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { notFound } from "next/navigation";
import BlogDetailsPage from "../../(components)/allPage/BlogDetailsPage";

const networkService = new NetworkService();

async function fetchPageData(blogId) {
  try {
    const res = await networkService.globalGet(ApiPath.blogDetails(blogId));

    return {
      blogDetails: res.data.data,
      recentBlogs: res.data.recent_blogs,
    };
  } catch (error) {
    notFound();
  }
}

export async function generateMetadata({ params }) {
  const { id } = await params;
  const pageData = await fetchPageData(id);

  const meta = pageData.blogDetails || {};

  return {
    title: pageData.blogDetails.title,
    description: meta.short_details?.trim() || "",
    openGraph: {
      title: pageData.blogDetails.title,
      description: meta.short_details?.trim() || "",
      type: "article",
    },
  };
}

const page = async ({ params }) => {
  const { id: blogId } = await params;
  const pageData = await fetchPageData(blogId);

  return (
    <>
      <BlogDetailsPage blogId={blogId} pageData={pageData} />
    </>
  );
};

export default page;
