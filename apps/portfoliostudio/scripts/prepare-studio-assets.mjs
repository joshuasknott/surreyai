// One-time promotion of reviewed local mockup assets. No production runtime depends on the lab.
import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
import postcss from "postcss";
import { fixtures } from "../design-exploration/fixtures.mjs";

const root = new URL("../", import.meta.url);
const path = (value) => new URL(value, root);
const samples = structuredClone(fixtures).map(({ id, label, profile }) => {
  for (const key of [
    "education",
    "experience",
    "projects",
    "volunteering",
    "skills",
    "interests",
    "achievements",
  ])
    for (const item of profile[key])
      if (item.image)
        item.image = item.image.replace("/assets/", "/images/studio-samples/");
  return { id, label, profile };
});
await writeFile(
  path("src/data/studio-samples.json"),
  JSON.stringify(samples, null, 2) + "\n",
);
await mkdir(path("public/images/studio-samples/"), { recursive: true });
for (const name of ["balance.webp", "geometry.webp", "book.webp"])
  await copyFile(
    path("design-exploration/assets/" + name),
    path("public/images/studio-samples/" + name),
  );
await writeFile(
  path("public/images/studio-samples/README.txt"),
  "Synthetic demonstration imagery generated for the Portfolio Studio design exploration. These images belong only to explicitly fictional sample profiles; never insert them into an uploaded CV.\n",
);

const permitted =
  /^(?:\.portfolio(?:\b|-)|\.site-(?:top|name)\b|\.hero\b|\.headline\b|\.location\b|\.portrait\b|\.section(?:\b|-)|\.record(?:\b|-)|\.subtitle\b|\.tags\b|\.word-list\b|\.contact-links\b|\.more-records\b|\.long-text\b|\.description\b|\.t-|\.revised\b|\.compact\b)/;
function scope(selector) {
  // The renderer wraps editable title text in a span as well as the decorative arrow.
  selector = selector.replaceAll(
    ".record h3 a span",
    ".record h3 a span[aria-hidden]",
  );
  if (/^\.portfolio(?=[.\s:#>\[]|$)/.test(selector))
    return selector.replace(/^\.portfolio/, ".studio-portfolio");
  // :where scopes the imported rules without changing their cascade specificity.
  // Adding another class here would let desktop composition rules beat mobile resets.
  if (/^\.(?:t-|revised\b|compact\b)/.test(selector))
    return ":where(.studio-portfolio)" + selector;
  return ":where(.studio-portfolio) " + selector;
}
const sheets = [];
for (const name of ["styles.css", "revision-2.css", "revision-3.css"]) {
  const ast = postcss.parse(
    await readFile(path("design-exploration/" + name), "utf8"),
  );
  ast.walkComments((comment) => comment.remove());
  ast.walkAtRules((rule) => {
    if (!["media", "supports"].includes(rule.name)) rule.remove();
  });
  ast.walkRules((rule) => {
    const selectors = postcss.list
      .comma(rule.selector)
      .filter((selector) => permitted.test(selector.trim()))
      .map((selector) => scope(selector.trim()));
    if (!selectors.length) rule.remove();
    else rule.selector = selectors.join(",");
  });
  ast.walkDecls((decl) => {
    if (
      decl.prop === "font" ||
      decl.prop === "font-family" ||
      decl.prop === "--display"
    )
      decl.value = decl.value
        .replace(/\bSpace\b/g, "'Space Grotesk'")
        .replace(/\bPlex\b/g, "'IBM Plex Mono'");
  });
  ast.walkAtRules((rule) => {
    if (!rule.nodes?.length) rule.remove();
  });
  sheets.push(ast.toString());
}
await writeFile(
  path("src/portfolio/studio-compositions.css"),
  "/* Reviewed compositions promoted from design-exploration; scoped to production renderer. */\n" +
    sheets.join("\n"),
);
console.log(
  "Prepared twelve scoped compositions and explicitly fictional sample assets.",
);
