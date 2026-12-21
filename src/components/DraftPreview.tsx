import { useEffect, useState } from 'react';
import { Alert, Box, Button, CircularProgress, Container, Dialog, Stack, Typography } from '@mui/material';
import { fetchPost } from '../services/postsApi';
import { Post } from '../types';
import PostArticle from './PostArticle';

type Props = { onClose: () => void } & ({ post: Post } | { id: string; token: string });

export default function DraftPreview(props: Props) {
  const [saved, setSaved] = useState<Post>();
  const [failed, setFailed] = useState(false);
  const id = 'id' in props ? props.id : undefined;
  const token = 'token' in props ? props.token : undefined;
  const post = 'post' in props ? props.post : saved;

  useEffect(() => {
    if (!id || !token) return;
    let active = true;
    fetchPost(id, token)
      .then(data => { if (active) setSaved(data); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [id, token]);

  return (
    <Dialog open fullScreen onClose={props.onClose} aria-labelledby="preview-title">
      <Stack direction="row" justifyContent="space-between" alignItems="center"
        sx={{ position: 'sticky', top: 0, zIndex: 1, bgcolor: 'background.paper', borderBottom: 1, borderColor: 'divider', px: 2, py: 1 }}>
        <Typography id="preview-title" variant="subtitle1">খসড়ার প্রিভিউ</Typography>
        <Button onClick={props.onClose}>প্রিভিউ বন্ধ করুন</Button>
      </Stack>
      <Container maxWidth="lg" sx={{ py: 4 }}>
        {failed ? <Alert severity="error">খসড়া দেখা যাচ্ছে না। প্রিভিউ বন্ধ করে আবার চেষ্টা করুন।</Alert> :
          post ? <Box sx={{ display: 'grid', gap: 4, overflowWrap: 'anywhere' }}><PostArticle post={post} /></Box> :
          <CircularProgress />}
      </Container>
    </Dialog>
  );
}
