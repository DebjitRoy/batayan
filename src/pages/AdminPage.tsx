import DraftPreview from '../components/DraftPreview';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import { useEffect, useState } from 'react';
import { Alert, Skeleton, Box, Typography, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Paper, Button, IconButton, Tooltip, TextField, TableSortLabel, TablePagination, Select, MenuItem, Dialog, DialogTitle, DialogContent, DialogActions, Card, CardContent, CircularProgress, Stack } from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import Snackbar from '@mui/material/Snackbar';
import DeleteIcon from '@mui/icons-material/Delete';
import SectionBodyInput from '../components/SectionBodyInput';
import CommentIcon from '@mui/icons-material/Comment';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { CommentItem, Post } from '../types';
import { Link, useNavigate } from 'react-router-dom';
import { fetchAdminPage, fetchComments, replyToComment } from '../services/postsApi';

interface AdminPageProps {
  onShare: (post: Post) => void;

  onDelete: (id: string) => Promise<void> | void;
  onStatusChange: (id: string, status: string) => Promise<void> | void;
  userToken: string;
}

const statusOptions = ['draft', 'published', 'archived'] as const;
const postTypeOptions = [
  { value: 'travel', label: 'Travel' },
  { value: 'books', label: 'Essays' },
  { value: 'miscl', label: 'Miscellaneous' },
  { value: 'guest', label: 'Guest' },
  { value: 'gallery', label: 'Photo Gallery' }
];

export default function AdminPage({ onShare, onDelete, onStatusChange, userToken }: AdminPageProps) {
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);
  const [manualLink, setManualLink] = useState('');

  async function copyPostLink(id: string) {
    const link = new URL('/post/' + id, window.location.origin).href;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setManualLink(link);
    }
  }
  const [query, setQuery] = useState('');
  const [postTypeFilter, setPostTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [orderBy, setOrderBy] = useState<keyof Post | 'postedDate'>('postedDate');
  const [order, setOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Post | null>(null);
  const [paginated, setAdminPosts] = useState<Post[]>([]);
  const [total, setTotal] = useState(0);
  const [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [viewingPostComments, setViewingPostComments] = useState<Post | null>(null);
  const [postComments, setPostComments] = useState<CommentItem[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [submittingReply, setSubmittingReply] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    const timer = window.setTimeout(async () => {
      try {
        const result = await fetchAdminPage(
          userToken,
          page + 1,
          rowsPerPage,
          query.trim(),
          orderBy,
          order,
          postTypeFilter,
          statusFilter
        );
        if (!active) return;
        setTotal(result.total);
        setAdminPosts(result.posts);
        if (page && !result.posts.length) setPage(0);
      } catch {
        if (active) setFailed(true);
      } finally {
        if (active) setLoading(false);
      }
    }, query ? 300 : 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [userToken, page, rowsPerPage, query, orderBy, order, postTypeFilter, statusFilter, retry]);

  const handleRequestSort = (property: keyof Post | 'postedDate') => {
    const isAsc = orderBy === property && order === 'asc';
    setOrder(isAsc ? 'desc' : 'asc');
    setOrderBy(property);
    setPage(0);
  };

  const handleConfirmDelete = async () => {
    if (deleteTarget) {
      await onDelete(deleteTarget.id);
      setRetry(value => value + 1);
      setDeleteTarget(null);
    }
  };

  const handleStatusChange = async (postId: string, status: string) => {
    await onStatusChange(postId, status);
    setAdminPosts(current => current.map(post => post.id === postId ? { ...post, status } : post));
  };

  const openCommentsDialog = async (post: Post) => {
    setViewingPostComments(post);
    setLoadingComments(true);
    try {
      const comments = await fetchComments(post.id);
      setPostComments(comments);
    } catch {
      setPostComments([]);
    } finally {
      setLoadingComments(false);
    }
  };

  const closeCommentsDialog = () => {
    setViewingPostComments(null);
    setPostComments([]);
    setReplyingTo(null);
    setReplyText('');
  };

  const submitReply = async (commentId: string) => {
    if (!replyText.trim() || !userToken || !viewingPostComments) return;

    setSubmittingReply(true);
    try {
      const updatedComment = await replyToComment(viewingPostComments.id, commentId, replyText.trim(), userToken);
      setPostComments((current) =>
        current.map((comment) => (comment.id === commentId ? updatedComment : comment))
      );
      setReplyingTo(null);
      setReplyText('');
    } catch {
      // Error handled silently
    } finally {
      setSubmittingReply(false);
    }
  };

  return (
    <Box sx={{ display: 'grid', gap: 4 }}>
      {previewId && <DraftPreview id={previewId} token={userToken} onClose={() => setPreviewId(null)} />}
      <Box>
        <Typography variant="h4" gutterBottom>
          অ্যাডমিন প্যানেল
        </Typography>
        <Typography sx={{ color: 'var(--batayan-muted)' }}>
          এখানে পোস্ট এডিট এবং ডিলিট করা যাবে।
        </Typography>
      </Box>

      <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
        <Button component={Link} to="/create" variant="contained" sx={{ width: 'fit-content' }}>
          নতুন পোস্ট তৈরি করুন
        </Button>
        <Button component={Link} to="/admin/contacts" variant="outlined">আমার পরিচিতি</Button>
        <TextField size="small" placeholder="টাইটেল/ট্যাগ/বিবরণ খুঁজুন" value={query} onChange={(e) => { setQuery(e.target.value); setPage(0); }} sx={{ minWidth: 220 }} />
        <TextField
          select
          size="small"
          label="Post type"
          value={postTypeFilter}
          onChange={event => { setPostTypeFilter(event.target.value); setPage(0); }}
          sx={{ minWidth: 160 }}
        >
          <MenuItem value="all">All post types</MenuItem>
          {postTypeOptions.map(option => (
            <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>
          ))}
        </TextField>
        <TextField
          select
          size="small"
          label="Status"
          value={statusFilter}
          onChange={event => { setStatusFilter(event.target.value); setPage(0); }}
          sx={{ minWidth: 140 }}
        >
          <MenuItem value="all">All statuses</MenuItem>
          <MenuItem value="draft">Draft</MenuItem>
          <MenuItem value="published">Published</MenuItem>
        </TextField>
      </Box>

      <TableContainer component={Paper} elevation={2} sx={{ overflowX: 'auto' }}>
        <Table>
          <TableHead>
            <TableRow sx={{ background: 'linear-gradient(180deg, rgba(255,255,255,0.02), rgba(255,255,255,0))' }}>
              <TableCell sx={{ bgcolor: 'var(--batayan-card)', fontWeight: 700, color: 'var(--batayan-text)', borderBottom: '2px solid rgba(0,0,0,0.06)' }} sortDirection={orderBy === 'title' ? order : false}>
                <TableSortLabel active={orderBy === 'title'} direction={orderBy === 'title' ? order : 'asc'} onClick={() => handleRequestSort('title')}>
                  শিরোনাম
                </TableSortLabel>
              </TableCell>
              <TableCell sx={{ bgcolor: 'var(--batayan-card)', fontWeight: 700, color: 'var(--batayan-text)', borderBottom: '2px solid rgba(0,0,0,0.06)' }} sortDirection={orderBy === 'section' ? order : false}>
                <TableSortLabel active={orderBy === 'section'} direction={orderBy === 'section' ? order : 'asc'} onClick={() => handleRequestSort('section')}>
                  বিভাগ
                </TableSortLabel>
              </TableCell>
              <TableCell sx={{ bgcolor: 'var(--batayan-card)', fontWeight: 700, color: 'var(--batayan-text)', borderBottom: '2px solid rgba(0,0,0,0.06)' }}>
                সিরিজ
              </TableCell>
              <TableCell sx={{ bgcolor: 'var(--batayan-card)', fontWeight: 700, color: 'var(--batayan-text)', borderBottom: '2px solid rgba(0,0,0,0.06)' }}>
                Part
              </TableCell>
              <TableCell sx={{ bgcolor: 'var(--batayan-card)', fontWeight: 700, color: 'var(--batayan-text)', borderBottom: '2px solid rgba(0,0,0,0.06)' }}>
                Status
              </TableCell>
              <TableCell sx={{ bgcolor: 'var(--batayan-card)', fontWeight: 700, color: 'var(--batayan-text)', borderBottom: '2px solid rgba(0,0,0,0.06)' }} sortDirection={orderBy === 'postedDate' ? order : false}>
                <TableSortLabel active={orderBy === 'postedDate'} direction={orderBy === 'postedDate' ? order : 'desc'} onClick={() => handleRequestSort('postedDate')}>
                  প্রকাশ
                </TableSortLabel>
              </TableCell>
              <TableCell sx={{ bgcolor: 'var(--batayan-card)', borderBottom: '2px solid rgba(0,0,0,0.06)' }} />
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={6}><Skeleton height={60} /></TableCell></TableRow>
            ) : failed ? (
              <TableRow><TableCell colSpan={6}>
                <Alert severity="error" action={<Button onClick={() => setRetry(value => value + 1)}>আবার চেষ্টা করুন</Button>}>
                  পোস্টের তালিকা লোড করা যায়নি।
                </Alert>
              </TableCell></TableRow>
            ) : paginated.map((post) => (
              <TableRow key={post.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/create?edit=${post.id}`)}>
                <TableCell>{post.title}</TableCell>
                <TableCell>{post.section}</TableCell>
                <TableCell>{post.series?.title || '-'}</TableCell>
                <TableCell>{post.series?.part ?? '-'}</TableCell>
                <TableCell onClick={event => event.stopPropagation()} sx={{ cursor: 'default' }}>
                  <Select
                    size="small"
                    value={post.status ?? 'published'}
                    onChange={(event) => handleStatusChange(post.id, event.target.value as string)}
                    sx={{ minWidth: 140 }}
                  >
                    {statusOptions.map((status) => (
                      <MenuItem key={status} value={status}>
                        {status}
                      </MenuItem>
                    ))}
                  </Select>
                </TableCell>
                <TableCell>{post.postedDate}</TableCell>
                <TableCell onClick={event => event.stopPropagation()} sx={{ cursor: 'default' }}>
                  {post.status === 'draft' && (
                    <Tooltip title="খসড়ার প্রিভিউ">
                      <IconButton size="small" aria-label="Preview draft" onClick={() => setPreviewId(post.id)}>
                        <VisibilityOutlined />
                      </IconButton>
                    </Tooltip>
                  )}
                  <Tooltip title="সম্পাদনা">
                    <IconButton component={Link} to={`/create?edit=${post.id}`} size="small" aria-label="edit">
                      <EditIcon />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="মন্তব্য">
                    <IconButton size="small" aria-label="comments" onClick={() => openCommentsDialog(post)}>
                      <CommentIcon />
                    </IconButton>
                  </Tooltip>
                  {post.status === 'published' && <>
                    <Tooltip title="পোস্টের লিংক কপি করুন">
                      <IconButton size="small" aria-label="Copy post link" onClick={() => copyPostLink(post.id)}>
                        <ContentCopyIcon />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="WhatsApp-এ শেয়ার করুন">
                      <IconButton size="small" color="success" aria-label="Share on WhatsApp" onClick={() => onShare(post)}>
                        <WhatsAppIcon />
                      </IconButton>
                    </Tooltip>
                  </>}
                  <Tooltip title="মুছে ফেলুন">
                    <IconButton size="small" color="error" aria-label="delete" onClick={() => setDeleteTarget(post)}>
                      <DeleteIcon />
                    </IconButton>
                  </Tooltip>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <TablePagination
          component="div"
          count={total}
          page={page}
          onPageChange={(_, newPage) => setPage(newPage)}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={(e) => { setRowsPerPage(parseInt(e.target.value, 10)); setPage(0); }}
          rowsPerPageOptions={[5,10,25]}
        />
      </TableContainer>

      <Snackbar open={copied} autoHideDuration={2500} onClose={() => setCopied(false)} message="পোস্টের লিংক কপি হয়েছে।" />
      <Dialog open={!!manualLink} onClose={() => setManualLink('')} fullWidth maxWidth="sm">
        <DialogTitle>লিংকটি নিজে কপি করুন</DialogTitle>
        <DialogContent>
          <TextField fullWidth autoFocus value={manualLink} InputProps={{ readOnly: true }} onFocus={e => e.target.select()} />
        </DialogContent>
        <DialogActions><Button onClick={() => setManualLink('')}>বন্ধ করুন</Button></DialogActions>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)}>
        <DialogTitle>আপনি কি নিশ্চিত?</DialogTitle>
        <DialogContent>
          <Typography>
            {(deleteTarget?.title || 'এই পোস্ট')} মুছে ফেলতে চাইছেন? একাউন্ট থেকে এটি স্থায়ীভাবে মুছে যাবে।
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)} autoFocus>বাতিল</Button>
          <Button color="error" onClick={handleConfirmDelete}>
            মুছুন
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(viewingPostComments)} onClose={closeCommentsDialog} maxWidth="md" fullWidth>
        <DialogTitle>
          মন্তব্য: {viewingPostComments?.title}
        </DialogTitle>
        <DialogContent>
          {loadingComments ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}>
              <CircularProgress />
            </Box>
          ) : postComments.length === 0 ? (
            <Typography sx={{ py: 3, textAlign: 'center', color: 'var(--batayan-muted)' }}>
              কোনো মন্তব্য নেই
            </Typography>
          ) : (
            <Stack spacing={2} sx={{ mt: 2 }}>
              {postComments.map((comment) => (
                <Card key={comment.id} variant="outlined">
                  <CardContent>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, mb: 1, flexWrap: 'wrap' }}>
                      <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                        {comment.author}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {comment.date}
                      </Typography>
                    </Box>
                    <Typography sx={{ mb: 1 }}>{comment.text}</Typography>
                    {comment.reply && (
                      <Box sx={{ mt: 1, p: 1.5, bgcolor: '#F7E6D6', borderRadius: 1 }}>
                        <Typography variant="body2" color="text.secondary">
                          উত্তর: {comment.reply}
                        </Typography>
                      </Box>
                    )}
                    {!comment.reply && (
                      <Box>
                        {replyingTo === comment.id ? (
                          <Box sx={{ mt: 1.5 }}>
                            <SectionBodyInput label="উত্তর লিখুন" value={replyText} rows={2} maxLength={500} onChange={setReplyText} />
                            <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
                              <Button
                                size="small"
                                variant="contained"
                                onClick={() => submitReply(comment.id)}
                                disabled={!replyText.trim() || submittingReply}
                              >
                                {submittingReply ? <CircularProgress size={20} /> : 'উত্তর দিন'}
                              </Button>
                              <Button
                                size="small"
                                onClick={() => {
                                  setReplyingTo(null);
                                  setReplyText('');
                                }}
                              >
                                বাতিল
                              </Button>
                            </Box>
                          </Box>
                        ) : (
                          <Button
                            size="small"
                            sx={{ mt: 1 }}
                            onClick={() => setReplyingTo(comment.id)}
                          >
                            উত্তর দিন
                          </Button>
                        )}
                      </Box>
                    )}
                  </CardContent>
                </Card>
              ))}
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={closeCommentsDialog}>বন্ধ করুন</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
