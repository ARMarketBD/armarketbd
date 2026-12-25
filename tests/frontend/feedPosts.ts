/** A market feed answer with one post, one photo and one comment, as the server sends it. */
export const feedResponse = {
  success: true,
  posts: [
    {
      id: 'post_1',
      author_id: 'usr_author',
      author_name: 'Mehedi Hasan',
      author_role: 'seller',
      content: 'New wholesale batch is ready.',
      image_url: '/uploads/feed/batch.jpg',
      image_urls: ['/uploads/feed/batch.jpg'],
      created_at: '2026-12-01T10:00:00.000Z',
      comments: [
        { id: 'c_1', user_id: 'usr_commenter', author_name: 'Tariq', content: 'Is it in stock?', created_at: '2026-12-01T11:00:00.000Z' },
      ],
    },
  ],
};

/** Answers the market feed request with feedResponse and leaves every other request to `other`. */
export const withFeedPosts =
  (other: (input: any, init?: any) => Promise<any> = async () => ({ ok: true, json: async () => ({ success: true }) })) =>
  async (input: any, init?: any) =>
    /\/api\/market-feed\?/.test(String(input)) ? { ok: true, json: async () => feedResponse } : other(input, init);
