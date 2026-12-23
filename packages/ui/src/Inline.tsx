import { groupRuns, type Run } from "@ctcd/core/inline";
import { Fragment, type ReactNode } from "react";

/** One reading per character when the counts match ({漢字|かん|じ}), otherwise one over the word. */
export function rubyParts(base: string, reading: string): [string, string][] {
  const chars = Array.from(base);
  const readings = reading.split("|");
  return readings.length > 1 && readings.length === chars.length
    ? chars.map((c, i) => [c, readings[i]])
    : [[base, readings.join("")]];
}

const Ruby = ({ base, reading }: { base: string; reading: string }) => (
  <ruby lang="ja">
    {rubyParts(base, reading).map(([text, over], i) => <Fragment key={i}>{text}<rp>(</rp><rt>{over}</rt><rp>)</rp></Fragment>)}
  </ruby>
);

function styled(run: Run, key: number): ReactNode {
  let node: ReactNode = run.ruby ? <Ruby base={run.text} reading={run.ruby} />
    : run.text.split("\n").flatMap((part, i) => (i ? [<br key={i} />, part] : [part]));
  if (run.code) node = <code>{node}</code>;
  if (run.strike) node = <s>{node}</s>;
  if (run.underline) node = <u>{node}</u>;
  if (run.italic) node = <em>{node}</em>;
  if (run.bold) node = <strong>{node}</strong>;
  if (run.color) node = <span className={`tx tx--${run.color}`}>{node}</span>;
  if (run.highlight) node = <mark className={`hl hl--${run.highlight}`}>{node}</mark>;
  return <Fragment key={key}>{node}</Fragment>;
}

/** Styled runs from parseInline() as elements. */
export function Inline({ runs }: { runs: Run[] }) {
  return groupRuns(runs, (r) => r.href).map((group, i) => {
    const inner = group.runs.map((run, j) => (Object.keys(run).length === 1 && !run.text.includes("\n") ? run.text : styled(run, j)));
    if (!group.value) return <Fragment key={i}>{inner}</Fragment>;
    const external = /^https?:/i.test(group.value);
    return <a key={i} href={group.value} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{inner}</a>;
  });
}
