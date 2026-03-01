import BlogCard from "@/components/public/blog/BlogCard";
import SectionHeading from "@/components/public/common/SectionHeading";
import { fetchFromApi } from "@/utils/serverApi";

export default async function HomeBlogsSection() {
  const response = await fetchFromApi("/api/blogs?limit=4&page=1");
  const blogs = Array.isArray(response?.blogs) ? response.blogs : [];

  if (blogs.length === 0) {
    return null;
  }

  return (
    <section className="bg-[#f3f3f3] px-4 py-10 font-['Lato',sans-serif]">
      <div className="mx-auto max-w-[1200px]">
        <SectionHeading
          title="Our Recent Posts"
          as="h2"
          align="center"
          titleClassName="text-center text-[26px] font-bold leading-tight text-black md:text-[30px]"
          underlineClassName="mt-4 h-[6px] w-[280px] max-w-[70%] bg-black md:w-[320px]"
        />

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {blogs.map((blog) => (
            <BlogCard key={blog._id} blog={blog} />
          ))}
        </div>
      </div>
    </section>
  );
}
