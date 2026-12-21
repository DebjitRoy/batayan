import { afterEach, expect, it, vi } from 'vitest';
import { createPost, updatePost, postByteSize, POST_BYTE_LIMIT } from './postsApi';
import { ApiError, postSaveMessage } from './postErrors';

afterEach(() => vi.unstubAllGlobals());

const input = {
  title: 'বন্য Badlands', postType: 'guest', gist: 'সারাংশ', searchBy: ['ভ্রমণ'],
  content: [{ header: 'শিরোনাম', content: 'বাংলা "লেখা"\nদ্বিতীয় লাইন', video: 'https://example.org/' }]
};

it('measures the actual UTF-8 create and edit JSON including escapes and new series IDs', async () => {
  const bodies: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, options: RequestInit) => {
    if (url.endsWith('/series')) return Response.json({ _id: 'a'.repeat(24) });
    bodies.push(String(options.body));
    return Response.json({ _id: 'post', ...JSON.parse(String(options.body)) });
  }));
  const post = { ...input, newSeries: { title: 'series', description: 'description', searchBy: [], postType: 'guest' } };
  await createPost(post, 'token');
  await updatePost('post', post, 'token');
  expect(bodies).toHaveLength(2);
  for (const body of bodies) {
    expect(postByteSize(post)).toBe(new Blob([body]).size);
    expect(postByteSize(post)).toBeGreaterThan(body.length);
  }
  expect(postByteSize({ ...post, heroImageFile: new File(['image'], 'test.jpg') })).toBe(postByteSize(post));
});

it('allows exactly 350 KiB but blocks even one extra byte before sending', async () => {
  const send = vi.fn(async () => Response.json({ _id: 'post' }));
  vi.stubGlobal('fetch', send);
  const post = { ...input, additionalInfo: '' };
  post.additionalInfo = 'a'.repeat(POST_BYTE_LIMIT - postByteSize(post));
  await updatePost('post', post, 'token');
  post.additionalInfo += 'a';
  await expect(createPost(post, 'token')).rejects.toMatchObject({ status: 413 });
  expect(send).toHaveBeenCalledTimes(1);
});

it.each([[401,'লগইন'], [403,'অনুমতি'], [404,'খুঁজে'], [409,'পর্ব'], [413,'আকারসীমা'], [429,'কিছুক্ষণ'], [500,'সার্ভার']] as const)(
  'explains HTTP %i with an action', async (status, phrase) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('Error', { status })));
    const error = await updatePost('post', input, 'token').catch(e => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(postSaveMessage(error)).toContain(phrase);
    expect(postSaveMessage(error)).toContain(String(status));
  });

it('identifies invalid fields and distinguishes partial image failures', async () => {
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(Response.json({ details: [{ path: ['content', 2, 'imgDescription'] }] }, { status: 400 }))
    .mockResolvedValueOnce(Response.json({ _id: 'post' }))
    .mockResolvedValueOnce(new Response(null, { status: 413 })));
  expect(await createPost(input, 'token').catch(postSaveMessage)).toContain('অংশ 3 — ছবির বিবরণ');
  const result = await createPost({ ...input, heroImageFile: new File(['x'], 'x.jpg') }, 'token').catch(postSaveMessage);
  expect(result).toContain('পোস্টের লেখা সংরক্ষিত হয়েছে');
  expect(result).toContain('413');
});
