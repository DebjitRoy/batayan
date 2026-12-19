import { Link as RouterLink } from 'react-router-dom';
import { Card, CardMedia, CardContent, Typography, Chip, Stack, Box, CardActionArea } from '@mui/material';
import { motion } from 'framer-motion';
import { Post } from '../types';

interface PostCardProps {
  post: Post;
}

const CARD_HEIGHT = 600;
const SUMMARY_PREVIEW_LINES = 8;
const SUMMARY_LINE_HEIGHT = 20;

export default function PostCard({ post }: PostCardProps) {
  return (
    <Card
      component={motion.div}
      initial="rest"
      whileHover="open"
      whileTap="open"
      elevation={2}
      sx={{ height: CARD_HEIGHT, borderRadius: 3, overflow: 'hidden' }}
    >
      <CardActionArea
        component={RouterLink}
        to={`/post/${post.id}`}
        sx={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'stretch' }}
      >
        <Box sx={{ position: 'relative', overflow: 'hidden', flexShrink: 0 }}>
          <CardMedia component="img" height="220" image={post.heroImage} alt={post.title} />
          <Box
            component={motion.div}
            variants={{ rest: { scaleX: 1, opacity: 0.16 }, open: { scaleX: 0.08, opacity: 0.04 } }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            sx={{
              position: 'absolute',
              inset: 0,
              right: '50%',
              transformOrigin: 'left',
              bgcolor: 'var(--batayan-pane)',
              borderRight: '1px solid rgba(255,255,255,0.38)',
              pointerEvents: 'none'
            }}
          />
          <Box
            component={motion.div}
            variants={{ rest: { scaleX: 1, opacity: 0.16 }, open: { scaleX: 0.08, opacity: 0.04 } }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            sx={{
              position: 'absolute',
              inset: 0,
              left: '50%',
              transformOrigin: 'right',
              bgcolor: 'var(--batayan-pane)',
              borderLeft: '1px solid rgba(255,255,255,0.38)',
              pointerEvents: 'none'
            }}
          />
        </Box>
        <CardContent sx={{ height: CARD_HEIGHT - 220, width: '100%', boxSizing: 'border-box', overflow: 'hidden' }}>
          <Stack spacing={1} sx={{ height: '100%' }}>
            <Typography variant="caption" sx={{ height: 20, flexShrink: 0, color: 'var(--batayan-accent)', fontWeight: 600 }}>
              {post.postedDate}
            </Typography>
            <Box sx={{ height: 32, flexShrink: 0, display: 'flex', gap: 1, alignItems: 'center', overflow: 'hidden' }}>
              {post.series && (
                <Chip label="ধারাবাহিক" size="small" color="warning" />
              )}
              {post.series && (
                <Chip
                  label={`${post.series.title} — Part ${post.series.part}`}
                  size="small"
                  variant="outlined"
                  sx={{ maxWidth: '75%' }}
                />
              )}
            </Box>
            <Typography
              variant="h6"
              component="div"
              sx={{
                height: 52,
                flexShrink: 0,
                lineHeight: '26px',
                display: '-webkit-box',
                WebkitBoxOrient: 'vertical',
                WebkitLineClamp: 2,
                overflow: 'hidden'
              }}
            >
              {post.title}
            </Typography>
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{
                height: SUMMARY_PREVIEW_LINES * SUMMARY_LINE_HEIGHT,
                flexShrink: 0,
                lineHeight: `${SUMMARY_LINE_HEIGHT}px`,
                display: '-webkit-box',
                WebkitBoxOrient: 'vertical',
                WebkitLineClamp: SUMMARY_PREVIEW_LINES,
                overflow: 'hidden'
              }}
            >
              {post.summary}
            </Typography>
            <Box sx={{ height: 32, flexShrink: 0, display: 'flex', gap: 1, flexWrap: 'nowrap', overflow: 'hidden' }}>
              {post.tags.slice(0, 2).map((tag) => (
                <Chip key={tag} label={tag} size="small" variant="outlined" sx={{ maxWidth: '50%' }} />
              ))}
            </Box>
          </Stack>
        </CardContent>
      </CardActionArea>
    </Card>
  );
}
