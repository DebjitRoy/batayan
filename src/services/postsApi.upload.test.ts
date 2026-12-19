// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://d2ou81s2ipgc0n.cloudfront.net/"}
import { afterEach, expect, it, vi } from 'vitest';
import { createPost, updatePost } from './postsApi';

afterEach(() => { vi.unstubAllGlobals(); });

it.each([200, 403])('uploads the cover directly to S3 and handles HTTP %i', async status => {
  const file = new File(['image'], 'cover.jpg', { type: 'image/jpeg' });
  const post = { _id: 'p', content: [] };
  const uploadUrl = 'https://bucket.example.com/signed';
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(Response.json({ post }))
    .mockResolvedValueOnce(Response.json({ post, uploadUrl }))
    .mockResolvedValueOnce(new Response(null, { status }))
    .mockResolvedValueOnce(Response.json({ post }));
  vi.stubGlobal('fetch', fetchMock);
  const created = createPost({
    title: 'Test', postType: 'travel', content: [], searchBy: [], heroImageFile: file
  }, 'admin-token');
  if (status === 403) await expect(created).rejects.toThrow('Image upload failed (403)');
  else await expect(created).resolves.toMatchObject({ post: { id: 'p' } });
  expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
    fileName: file.name, contentType: file.type, phase: 'prepare'
  });
  expect(fetchMock).toHaveBeenNthCalledWith(3, uploadUrl, {
    method: 'PUT', headers: { 'Content-Type': file.type }, body: file
  });
  expect(fetchMock).toHaveBeenCalledTimes(status === 403 ? 3 : 4);
});

it('retains two section images and the cover when saving again without new files', async () => {
  const file = new File(['bytes'], 'cover.jpg', { type: 'image/jpeg' });
  const post = { _id: 'p', photoHero: '', content: ['a', 'b'].map(_id => ({
    _id, header: 'heading', content: 'text', image: '', imgDescription: _id
  })) };
  const request = vi.fn(async (url: string, init: RequestInit) => {
    if (url === 'https://bucket.example.com/') return new Response(null);
    const payload = JSON.parse(String(init.body));
    if (payload.phase === 'prepare') return Response.json({ uploadUrl: 'https://bucket.example.com/' });
    if (payload.phase === 'complete') {
      if (url.endsWith('/upload')) post.photoHero = 'hero.jpg';
      else {
        const block = post.content.find(b => url.endsWith('/' + b._id))!;
        block.image = block._id + '.jpg';
      }
    }
    return Response.json({ post });
  });
  vi.stubGlobal('fetch', request);
  const input = { title: 'Post', postType: 'travel', searchBy: [] };
  const saved = await createPost({ ...input, heroImageFile: file,
    content: post.content.map(block => ({ ...block, imageFile: file }))
  }, 'token');
  expect(saved.post.heroImage).toContain('hero.jpg');
  const blocks = saved.post.editorSections!;
  expect(blocks.map(block => block.image)).toEqual(['a.jpg', 'b.jpg']);
  await updatePost('p', { ...input, content: blocks.map(block => ({
    header: block.header, content: block.body, image: block.image, imgDescription: block.imageCaption
  })) }, 'token');
  const body = JSON.parse(String(request.mock.calls.at(-1)![1].body));
  expect(body.content).toMatchObject([{ image: 'a.jpg', imgDescription: 'a' }, { image: 'b.jpg', imgDescription: 'b' }]);
});
