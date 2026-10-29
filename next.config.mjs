import createMDX from "@next/mdx";
import remarkGfm from "remark-gfm";
import rehypeHeadingIds from "./lib/rehype-heading-ids.mjs";
import rehypeSplit from "./lib/rehype-split.mjs";

/** @type {import('next').NextConfig} */
const nextConfig = {
  pageExtensions: ["ts", "tsx", "md", "mdx"],
};

// remark-gfm enables markdown tables / task lists in .mdx pages; rehypeHeadingIds gives headings English anchors, rehypeSplit lays zoomed screenshots out beside their explanation
export default createMDX({ options: { remarkPlugins: [remarkGfm], rehypePlugins: [rehypeHeadingIds, rehypeSplit] } })(nextConfig);
