import sharp from "sharp";
export async function portrait(input) {
  try {
    if (!Buffer.isBuffer(input) || !input.length) throw Error();
    const image = sharp(input, {
      limitInputPixels: 25_000_000,
      failOn: "warning",
    });
    const { format, pages } = await image.metadata();
    if (!["jpeg", "png", "webp"].includes(format) || (pages && pages !== 1))
      throw Error();
    return await image
      .rotate()
      .resize(384, 384, { fit: "cover" })
      .webp({ quality: 86 })
      .toBuffer();
  } catch {
    throw Object.assign(
      Error(
        "Choose a valid, still JPG, PNG or WebP photo up to 25 megapixels.",
      ),
      { status: 415 },
    );
  }
}
