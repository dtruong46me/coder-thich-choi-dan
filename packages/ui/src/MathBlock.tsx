import katex from "katex";

/** TeX → MathML, which browsers draw themselves: no KaTeX fonts or stylesheet to load. */
export function MathBlock({ source }: { source: string }) {
  const html = katex.renderToString(source, { displayMode: true, output: "mathml", throwOnError: false, trust: false, strict: "ignore" });
  return <div className="formula" dangerouslySetInnerHTML={{ __html: html }} />;
}
