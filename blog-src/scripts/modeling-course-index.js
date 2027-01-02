"use strict";

// Keep archived drafts, translations, and dedicated review announcements
// out of the blog home feed. Individual article URLs remain addressable.
const paginate = require("hexo-pagination");

hexo.extend.generator.register("index", function generateCurrentIndex(locals) {
  const posts = locals.posts
    .filter((post) => !post.translation_of && !post.review_hub_only && !post.categories.some((category) => category.name === "Mathematical Modeling Draft Archive"))
    .sort(this.config.index_generator.order_by);
  posts.data.sort((a, b) => (b.sticky || 0) - (a.sticky || 0));
  return paginate(this.config.index_generator.path || "", posts, {
    perPage: this.config.index_generator.per_page,
    layout: ["index", "archive"],
    format: (this.config.pagination_dir || "page") + "/%d/",
    data: { __index: true },
  });
});
