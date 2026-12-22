"use client";

import { memo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";

const remarkPlugins = [[remarkGfm, { singleTilde: false }], remarkMath] as const;
const rehypePlugins = [rehypeKatex];
const components: Components = {
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noreferrer noopener">
      {children}
    </a>
  ),
};

/** A tutor message: Markdown with LaTeX maths. Images are never loaded. */
export const Markdown = memo(function Markdown({ text }: { text: string }) {
  return (
    <div className="prose-tutor">
      <ReactMarkdown
        remarkPlugins={remarkPlugins as never}
        rehypePlugins={rehypePlugins}
        components={components}
        disallowedElements={["img"]}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
});
