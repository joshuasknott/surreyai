import { readFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";

const root = resolve(import.meta.dirname, "..");
const evidence = resolve(root, "output/studio-integration");
const { designs } = JSON.parse(
  await readFile(resolve(evidence, "expectations.json"), "utf8"),
);
await mkdir(resolve(evidence, "comparisons"), { recursive: true });
const label = (text, width, height = 36) =>
  Buffer.from(
    `<svg width="${width}" height="${height}"><rect width="100%" height="100%" fill="#ffffff"/><text x="12" y="24" fill="#202220" font-family="Arial" font-size="16">${text}</text></svg>`,
  );

for (const mode of ["desktop", "mobile"]) {
  const width = mode === "desktop" ? 720 : 390;
  const paired = [];
  for (const design of designs) {
    const images = [];
    for (const directory of [
      resolve(root, "design-exploration/evidence/mockups"),
      resolve(evidence, "final-previews"),
    ]) {
      images.push(
        await sharp(resolve(directory, `${design.slug}-${mode}.jpg`))
          .resize({ width })
          .toBuffer(),
      );
    }
    const heights = await Promise.all(
      images.map(async (image) => (await sharp(image).metadata()).height),
    );
    const height = Math.max(...heights) + 36;
    const pair = await sharp({
      create: { width: width * 2, height, channels: 3, background: "#e9e9e9" },
    })
      .composite([
        {
          input: label(`${design.name} · approved mockup`, width),
          left: 0,
          top: 0,
        },
        {
          input: label(`${design.name} · production renderer`, width),
          left: width,
          top: 0,
        },
        { input: images[0], left: 0, top: 36 },
        { input: images[1], left: width, top: 36 },
      ])
      .jpeg({ quality: 90 })
      .toBuffer();
    await sharp(pair).toFile(
      resolve(evidence, "comparisons", `${design.slug}-${mode}.jpg`),
    );
    paired.push({ buffer: pair, height });
  }
  for (let i = 0; i < paired.length; i += 4) {
    const group = paired.slice(i, i + 4);
    let top = 0;
    await sharp({
      create: {
        width: width * 2,
        height: group.reduce((n, image) => n + image.height, 0),
        channels: 3,
        background: "#e9e9e9",
      },
    })
      .composite(
        group.map((image) => {
          const layer = { input: image.buffer, left: 0, top };
          top += image.height;
          return layer;
        }),
      )
      .jpeg({ quality: 88 })
      .toFile(
        resolve(evidence, "comparisons", `${mode}-board-${i / 4 + 1}.jpg`),
      );
  }
}
console.log(
  "Prepared twelve matched desktop/mobile comparisons and six inspection boards.",
);
