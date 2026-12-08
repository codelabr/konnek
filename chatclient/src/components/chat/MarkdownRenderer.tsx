import ReactMarkdown from 'react-markdown';

// Kept in its own module so react-markdown (+ unified/micromark) is a lazy chunk loaded only for .md previews
export function MarkdownRenderer({ content }: { content: string }) {
  return <ReactMarkdown>{content}</ReactMarkdown>;
}
