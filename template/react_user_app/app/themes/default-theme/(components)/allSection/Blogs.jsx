import BlogPagination from "@/components/common/BlogPagination";
import { splitColorText } from "@/utils/utils";
import { Icon } from "@iconify/react";
import Image from "next/image";
import Link from "next/link";
import TextReveal from "../animation/TextReveal";
import TitleMiddle from "../shared/TitleMiddle";

const Blogs = ({
  isShowTitle,
  isHomePage,
  data,
  blogs = [],
  currentPage,
  perPage,
  lastPage,
  total,
}) => {
  const { title, highlightTitle } = splitColorText(data?.blog_title);
  const blogList = isHomePage ? blogs.slice(0, 3) : blogs;
  const hasBlogs = Array.isArray(blogList) && blogList.length > 0;

  return (
    <div className="blogs section_space_py">
      <div className="custom-container mx-auto">
        {isShowTitle && (
          <TitleMiddle
            title={title}
            highlightTitle={highlightTitle}
            subTitle={data?.blog_subtitle}
            width="max-w-[435px]"
          />
        )}
        {hasBlogs ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-y-9 sm:gap-y-15 gap-x-7.5">
              {blogList.map((blog, index) => (
                <div key={blog.id}>
                  <TextReveal
                    delay={0.1 * (index + 1)}
                    duration={1}
                    direction="bottom"
                  >
                    <div className="blog-card">
                      <Link
                        href={`/blogs/${blog?.id}`}
                        className="block h-[180px] md:h-[212px] w-full"
                      >
                        <Image
                          src={blog?.cover}
                          alt="blog cover image"
                          width={500}
                          height={500}
                          unoptimized
                          className="w-full h-full object-cover rounded-xl md:rounded-2xl"
                        />
                      </Link>

                      <div className="mt-3 md:mt-7.5">
                        <Link
                          href={`/blogs/${blog?.id}`}
                          className="block text-[18px] font-bold text-user-text hover:text-user-primary mb-3 one-line-ellipsis"
                        >
                          {blog?.title}
                        </Link>

                        <p className="text-[15px] font-medium text-user-paragraph two-line-ellipsis">
                          {blog?.short_details}
                        </p>

                        <div className="mt-3 md:mt-7.5">
                          <Link
                            href={`/blogs/${blog?.id}`}
                            className="text-[15px] md:text-[16px] font-semibold text-user-paragraph hover:text-user-primary flex items-center gap-2"
                          >
                            Read More
                            <Icon
                              icon="lucide:arrow-right"
                              width="20"
                              height="20"
                              className="rtl:rotate-180"
                            />
                          </Link>
                        </div>
                      </div>
                    </div>
                  </TextReveal>
                </div>
              ))}
            </div>
            {!isHomePage && (
              <div className="mt-[30px] md:mt-[50px]">
                <BlogPagination
                  lastPage={lastPage}
                  currentPage={currentPage}
                  perPage={perPage}
                  total={total}
                />
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center justify-center py-[80px] text-center">
            <Icon
              icon="lucide:file-x"
              width="48"
              height="48"
              className="text-user-primary mb-4"
            />
            <h3 className="text-[18px] font-semibold text-user-text mb-1">
              No blogs found
            </h3>
            <p className="text-[14px] text-user-paragraph">
              There are no blog posts available right now.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default Blogs;
