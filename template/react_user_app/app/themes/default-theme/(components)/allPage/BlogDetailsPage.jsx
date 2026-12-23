import Image from "next/image";
import Link from "next/link";
import { BackButton, ShareButtons } from "./BlogActions";

const BlogDetailsPage = async ({ blogId, pageData }) => {
  const recentBlogs = pageData.recentBlogs;
  const blogDetails = pageData.blogDetails;

  return (
    <div className="blog-details-page mt-[110px] sm:mt-[130px]">
      <div className="custom-container mx-auto">
        <div className="title_mb">
          <BackButton />
        </div>
        <div className="section_space_pB">
          <div className="grid grid-cols-12 gap-3 lg:gap-7.5">
            <div className="col-span-12 lg:col-span-4 order-2 lg:order-1">
              <div className="me-0 2xl:me-[30px]">
                <div className="share">
                  <h5 className="text-user-text text-[16px] font-semibold mb-5">
                    Share:
                  </h5>
                  <ShareButtons />
                </div>
                <div className="recent-post mt-[50px] lg:mt-[70px]">
                  <h5 className="text-user-text text-[20px] font-semibold mb-7.5">
                    Recent Posts
                  </h5>
                  <div className="recent-post-card space-y-7.5">
                    {recentBlogs?.map((blog) => (
                      <div
                        key={blog.id}
                        className="flex flex-col sm:flex-row items-stretch gap-3 sm:gap-[20px] mb-[30px] border border-[rgba(45,45,45,0.10)] rounded-[8px] overflow-hidden"
                      >
                        <Link
                          href={`/blogs/${blog?.id}`}
                          className="w-full sm:w-[160px] h-[150px] sm:h-unset shrink-0 block"
                        >
                          <Image
                            src={blog?.cover}
                            alt="blog"
                            width={160}
                            height={160}
                            unoptimized
                            className="w-full h-full object-cover"
                          />
                        </Link>
                        <div className="py-[13px] pe-[20px] sm:pe-[10px] ps-[20px] sm:ps-0 flex flex-col justify-center">
                          <Link
                            href={`/blogs/${blog?.id}`}
                            className="text-[16px] font-bold text-user-text hover:text-user-primary block mb-[9px] two-line-ellipsis"
                          >
                            {blog?.title}
                          </Link>
                          <p className="text-[14px] font-medium text-user-paragraph two-line-ellipsis">
                            {blog?.short_details}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            <div className="col-span-12 lg:col-span-8 order-1 lg:order-2">
              <div>
                <h1 className="text-[26px] sm:text-[30px] lg:text-[36px] font-semibold text-user-text mb-5">
                  {blogDetails?.title}
                </h1>
                <div className="my-10 h-[444px] w-full">
                  <Image
                    src={blogDetails?.cover}
                    alt="blog cover image"
                    width={800}
                    height={800}
                    unoptimized
                    className="w-full h-full object-cover rounded-2xl"
                  />
                </div>
                <div
                  className="inner-html-box"
                  dangerouslySetInnerHTML={{ __html: blogDetails?.details }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BlogDetailsPage;
