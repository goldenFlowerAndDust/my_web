"use strict";
const fs = require("fs");
const path = require("path");
const { summaryFromIndex, toMarkdown } = require("./归档摘要.js");

const base = path.resolve(__dirname, "../..");
const indexPath = path.join(base, "历史记录", "v2", "index.json");
const archiveDir = path.join(base, "答疑归档");
const summaryPath = path.join(archiveDir, "历史分类摘要.json");
const markdownPath = path.join(archiveDir, "历史分类摘要.md");

function main() {
  const index = fs.existsSync(indexPath)
    ? JSON.parse(fs.readFileSync(indexPath, "utf8"))
    : { version: 2, subjects: {} };
  const summary = summaryFromIndex(index);
  fs.mkdirSync(archiveDir, { recursive: true });
  fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2) + "\n", "utf8");
  fs.writeFileSync(markdownPath, toMarkdown(summary) + "\n", "utf8");
  console.log(JSON.stringify({
    index: indexPath,
    summary: summaryPath,
    markdown: markdownPath,
    subjects: Object.keys(summary.subjects).length,
    conversations: Object.keys(summary.subjects).reduce(function (total, key) {
      return total + summary.subjects[key].conversations;
    }, 0)
  }, null, 2));
}

main();
