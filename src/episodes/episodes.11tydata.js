// Data shared by every episode file.
// coverWide: true when the cover art is clearly wider than square (the
// Vol 1–14 banners). The homepage shows those uncropped over a blurred
// backdrop instead of cropping them to a square. Detected automatically
// from the image file, so nothing needs to be set per episode.
const path = require("node:path");
const sharp = require("sharp");

module.exports = {
  eleventyComputed: {
    coverWide: async (data) => {
      if (!data.coverImage || /^https?:/.test(data.coverImage)) return false;
      try {
        const file = path.join(__dirname, "..", data.coverImage);
        const { width, height } = await sharp(file).metadata();
        return width / height > 1.2;
      } catch {
        return false;
      }
    },
  },
};
