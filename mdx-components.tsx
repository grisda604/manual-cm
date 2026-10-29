import type { MDXComponents } from "mdx/types";
import { Badge, Callout, Fields, Screenshot, Step, Steps, Ui } from "@/components/docs";
import { Tour } from "@/components/tour";

// Components available in every .mdx page without importing
export function useMDXComponents(components: MDXComponents): MDXComponents {
  return { Tour, Callout, Steps, Step, Screenshot, Fields, Badge, Ui, ...components };
}
