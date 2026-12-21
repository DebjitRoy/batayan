import type { ReactNode, RefObject } from 'react';
import { Box, Chip, Stack, Typography } from '@mui/material';
import { Post } from '../types';
import SectionRenderer from './SectionRenderer';

interface Props {
  post: Post;
  contentRef?: RefObject<HTMLDivElement | null>;
  children?: ReactNode;
}

export default function PostArticle({ post, contentRef, children }: Props) {
  return (
    <>
      <Box ref={contentRef} sx={{ display: 'grid', gap: 2, pt:1}}>
        <Typography variant="h4">
          {post.title}
        </Typography>
        {post.series && (
          <Typography variant="subtitle1" sx={{ color: 'var(--batayan-muted)' }}>
          {post.series.part ? `${post.series.title} — Part ${post.series.part}` : String(post.series.title)}
        </Typography>
        )}
        <Typography sx={{ color: 'var(--batayan-text)' }}>
          {post.status === 'draft' ? 'খসড়া' : 'প্রকাশিত'}: {post.postedDate} • আপডেট: {post.addedDate}
        </Typography>
        {children}
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
          <Chip label={post.section} sx={{ color: 'var(--batayan-muted)', borderColor: 'var(--batayan-muted)' }} />
          {post.tags.map((tag) => (
            <Chip key={tag} label={tag} variant="outlined"  sx={{ color: 'var(--batayan-muted)', borderColor: 'var(--batayan-muted)' }}/>
          ))}
        </Stack>
      </Box>

      {post.heroImage && <Box sx={{ borderRadius: 3, overflow: 'hidden', boxShadow: '0 22px 50px rgba(46,29,20,0.12)' }}>
        <img src={post.heroImage} alt={post.title} style={{ width: '100%', display: 'block' }} />
        {post.photographer && (
          <Typography sx={{ p: 1, fontSize: 13, color: 'var(--batayan-muted)' }}>{post.photographer}</Typography>
        )}
      </Box>}

      <Box>
        <SectionRenderer sections={post.sections} />
      </Box>
    </>
  );
}
