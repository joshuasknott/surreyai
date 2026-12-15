import legacy from "./portfolio.css?raw";
import compositions from "./studio-compositions.css?raw";
import studio from "./studio.css?raw";

// Identical CSS in the iframe canvas, server-rendered public page and offline export.
export default [legacy, compositions, studio].join("\n");
